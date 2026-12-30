import { getPublicOrigin, jsonError } from "../auth/http";
import type { Env } from "../env";
import { OAUTH_SCOPES } from "../oauth/types";

export type AgentReadyMode = "official" | "self-hosted";

export const SELF_HOSTED_REPO_URL = "https://github.com/hongweihao/ttsmint-cloudflare";
export const MCP_SERVER_VERSION = "1.2.0";
export const MCP_REGISTRY_SERVER_NAME = "io.github.hongweihao/ttsmint";
export const MCP_SERVER_CARD_SCHEMA_URL = "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json";
export const AI_CATALOG_SPEC_VERSION = "1.0";
export const AGENT_SKILLS_SCHEMA_URL = "https://schemas.agentskills.io/discovery/0.2.0/schema.json";
export const SKILL_MD_PATH = "/.well-known/agent-skills/ttsmint/SKILL.md";
export const API_CATALOG_CONTENT_TYPE =
  'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"';

const MCP_PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"] as const;

export function agentReadyModeFor(env: Pick<Env, "DEPLOYMENT_PROFILE">): AgentReadyMode {
  return env.DEPLOYMENT_PROFILE === "self-hosted" ? "self-hosted" : "official";
}

export function agentReadyLinkHeader(mode: AgentReadyMode): string {
  const links = [
    '</.well-known/api-catalog>; rel="api-catalog"',
    '</.well-known/ai-catalog.json>; rel="ai-catalog"; type="application/json"',
    '</llms.txt>; rel="describedby"; type="text/plain"',
  ];
  if (mode === "official") {
    links.push('</sitemap.xml>; rel="sitemap"; type="application/xml"');
  }
  links.push(
    '</.well-known/agent-skills/index.json>; rel="https://agentskills.io/rel/index"; type="application/json"',
  );
  if (mode === "self-hosted") {
    links.push(
      '</.well-known/mcp/server-card.json>; rel="https://modelcontextprotocol.io/rel/server-card"; type="application/json"',
    );
  }
  return links.join(", ");
}

function methodNotAllowed(): Response {
  return jsonError("METHOD_NOT_ALLOWED", "Method not allowed.", 405, { Allow: "GET, HEAD" });
}

function staticResponse(
  request: Request,
  body: string,
  contentType: string,
  cacheControl = "public, max-age=300",
): Response {
  return new Response(request.method === "HEAD" ? null : body, {
    status: 200,
    headers: {
      "content-type": contentType,
      "cache-control": cacheControl,
      "referrer-policy": "strict-origin-when-cross-origin",
      "x-content-type-options": "nosniff",
    },
  });
}

export function handleHealthCheck(
  request: Request,
  pathname: string,
  payload: Record<string, unknown> = { status: "ok", service: "ttsmint" },
): Response | null {
  if (pathname !== "/health" && pathname !== "/healthz") return null;
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
  return staticResponse(request, JSON.stringify(payload), "application/json; charset=utf-8", "no-store");
}

function buildApiCatalog(origin: string, mode: AgentReadyMode) {
  if (mode === "self-hosted") {
    return {
      linkset: [
        {
          anchor: `${origin}/v1/audio/speech`,
          "service-desc": [{ href: `${origin}/openapi.json`, type: "application/openapi+json" }],
          "service-doc": [
            { href: `${origin}/account/settings/`, type: "text/html" },
            { href: `${origin}/llms.txt`, type: "text/plain" },
          ],
          status: [{ href: `${origin}/health`, type: "application/json" }],
        },
        {
          anchor: `${origin}/v1/voices`,
          "service-desc": [{ href: `${origin}/openapi.json`, type: "application/openapi+json" }],
          "service-doc": [{ href: `${origin}/account/settings/`, type: "text/html" }],
          status: [{ href: `${origin}/health`, type: "application/json" }],
        },
      ],
    };
  }

  return {
    linkset: [
      {
        anchor: `${origin}/v1/voices`,
        "service-desc": [{ href: `${origin}/openapi.json`, type: "application/openapi+json" }],
        "service-doc": [
          { href: `${origin}/guide/`, type: "text/html" },
          { href: `${origin}/llms.txt`, type: "text/plain" },
        ],
        status: [{ href: `${origin}/health`, type: "application/json" }],
      },
    ],
  };
}

function buildOpenApiSpec(origin: string, mode: AgentReadyMode) {
  const voiceSchema = {
    type: "object",
    required: ["ShortName", "FriendlyName", "Locale", "Languages", "Gender", "Audience", "Traits", "Tier", "CreditRate", "PreviewEligible", "Revision"],
    properties: {
      ShortName: { type: "string", description: "Stable TTSMint voice identifier (e.g. v_a7140b65)." },
      FriendlyName: { type: "string", description: "Display voice name or upstream Edge neural voice name in self-hosted mode." },
      Locale: { type: "string", description: "BCP-47 locale tag (e.g. en-US, zh-CN, ja-JP)." },
      Languages: { type: "array", items: { type: "string" }, description: "ISO 639-1 language codes supported by this voice." },
      Gender: { type: "string", enum: ["Female", "Male", "Neutral"] },
      Audience: { type: "string" },
      Traits: { type: "array", items: { type: "string" } },
      Tier: { type: "string" },
      CreditRate: { type: "number" },
      PreviewEligible: { type: "boolean" },
      Revision: { type: "integer" },
      Role: { type: "string" },
      RecommendedRank: { type: "integer" },
      PreviewUrl: { type: "string", description: "Relative URL to a fixed MP3 voice sample when available." },
    },
  };

  const errorSchema = {
    type: "object",
    required: ["error"],
    properties: {
      error: {
        type: "object",
        required: ["code", "message"],
        properties: {
          code: { type: "string" },
          message: { type: "string" },
        },
      },
    },
  };

  const commonPaths: Record<string, unknown> = {
    "/health": {
      get: {
        operationId: "getHealth",
        summary: "Service health check",
        description: "Lightweight liveness probe returning HTTP 200 when the Worker is healthy.",
        responses: {
          "200": {
            description: "Service is healthy.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["status"],
                  properties: {
                    status: { type: "string", enum: ["ok"] },
                    ...(mode === "official" ? { service: { type: "string", example: "ttsmint" } } : {}),
                  },
                },
              },
            },
          },
        },
      },
    },
    "/v1/voices": {
      get: {
        operationId: "listVoices",
        summary: "List available neural voices",
        description: "Returns the public catalog of 322 neural voices across 75 languages and 142 locales.",
        responses: {
          "200": {
            description: "Array of available voice entries.",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: { $ref: "#/components/schemas/Voice" },
                },
              },
            },
          },
          "304": { description: "Not Modified when If-None-Match matches the current ETag." },
          "503": {
            description: "Voice catalog is temporarily unavailable.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
        },
      },
    },
  };

  if (mode === "official") {
    return {
      openapi: "3.1.0",
      info: {
        title: "TTSMint Public API",
        version: MCP_SERVER_VERSION,
        description:
          "Public discovery endpoints for ttsmint.com (free browser text-to-speech tool for MP3 audio and SRT/WebVTT subtitles). "
          + "Programmatic speech synthesis (/v1/audio/speech), MCP (/mcp), and authentication (/auth/*) are intentionally disabled on ttsmint.com. "
          + `Deploy the open-source self-hosted Cloudflare Worker (${SELF_HOSTED_REPO_URL}) for OpenAI-compatible TTS API and MCP Streamable HTTP access. `
          + "Built on the public Edge online TTS protocol with no enterprise SLA.",
      },
      servers: [{ url: origin }],
      paths: commonPaths,
      components: {
        schemas: {
          Voice: voiceSchema,
          ErrorResponse: errorSchema,
        },
      },
    };
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "TTSMint Self-Hosted API",
      version: MCP_SERVER_VERSION,
      description:
        "OpenAI-compatible Text-to-Speech HTTP API and voice catalog for a self-hosted TTSMint Cloudflare Worker. "
        + `MCP Streamable HTTP is also exposed at ${origin}/mcp (see /.well-known/mcp/server-card.json). `
        + "Built on the public Edge online TTS protocol with no enterprise SLA.",
    },
    servers: [{ url: origin }],
    paths: {
      ...commonPaths,
      "/v1/audio/speech": {
        post: {
          operationId: "createSpeech",
          summary: "Synthesize speech to MP3 audio (OpenAI-compatible)",
          description: "Converts input text into an MP3 audio stream using a personal API key (Bearer token) or signed-in browser session.",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["input"],
                  properties: {
                    input: { type: "string", minLength: 1, maxLength: 5000, description: "Text to convert to speech." },
                    model: { type: "string", enum: ["ttsmint-tts-1", "tts-1", "tts-1-hd", "gpt-4o-mini-tts"], default: "ttsmint-tts-1" },
                    voice: { type: "string", default: "v_a7140b65", description: "Voice ShortName from GET /v1/voices or OpenAI alias (alloy, nova, shimmer, ash, echo, coral, sage, fable, onyx)." },
                    speed: { type: "number", minimum: 0.25, maximum: 4.0, default: 1.0 },
                    response_format: { type: "string", enum: ["mp3"], default: "mp3" },
                    instructions: { type: "string", description: "Optional supported speed/pitch template lines." },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Synthesized MP3 audio bytes.",
              content: { "audio/mpeg": { schema: { type: "string", format: "binary" } } },
            },
            "400": { description: "Invalid request parameters.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
            "401": { description: "Authentication required.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
            "413": { description: "Input text exceeds configured limit.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
            "422": { description: "Content policy violation.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
            "429": { description: "Daily quota or concurrency limit reached.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
            "502": { description: "Upstream TTS synthesis error.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          },
        },
      },
      "/v1/audio/speech_subtitles": {
        post: {
          operationId: "createSpeechWithSubtitles",
          summary: "Synthesize MP3 audio together with synchronized SRT or WebVTT subtitles",
          description: "Returns base64-encoded MP3 audio alongside synchronized SRT or WebVTT subtitles.",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["input"],
                  properties: {
                    input: { type: "string", minLength: 1, maxLength: 5000 },
                    voice: { type: "string", default: "v_a7140b65" },
                    speed: { type: "number", minimum: 0.25, maximum: 4.0 },
                    rate: { type: "string", pattern: "^[+-]\\d+%$", default: "+0%" },
                    volume: { type: "string", pattern: "^[+-]\\d+%$", default: "+0%" },
                    pitch: { type: "string", pattern: "^[+-]\\d+Hz$", default: "+0Hz" },
                    subtitle_format: { type: "string", enum: ["srt", "vtt"], default: "srt" },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Base64 MP3 audio and synchronized subtitle text.",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["audio_content_base64", "subtitle_format", "subtitle_content"],
                    properties: {
                      audio_content_base64: { type: "string" },
                      subtitle_format: { type: "string", enum: ["srt", "vtt"] },
                      subtitle_content: { type: "string" },
                    },
                  },
                },
              },
            },
            "400": { description: "Invalid request parameters.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
            "401": { description: "Authentication required.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
            "429": { description: "Daily quota or concurrency limit reached.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          description: "Personal MCP/API key created in /account/settings/.",
        },
      },
      schemas: {
        Voice: voiceSchema,
        ErrorResponse: errorSchema,
      },
    },
  };
}

export function renderSkillMarkdown(origin: string, mode: AgentReadyMode): string {
  if (mode === "self-hosted") {
    return [
      "---",
      "name: ttsmint",
      'description: "Use a self-hosted TTSMint Cloudflare Worker for neural voice discovery, OpenAI-compatible MP3 speech synthesis, SRT/WebVTT subtitles, and MCP Streamable HTTP tools."',
      `version: "${MCP_SERVER_VERSION}"`,
      "---",
      "",
      "# TTSMint (Self-Hosted) Agent Skill",
      "",
      `This instance at \`${origin}\` runs the open-source self-hosted TTSMint Cloudflare Worker (${SELF_HOSTED_REPO_URL}).`,
      "",
      "## 1. Discover Voices (No Auth Required)",
      "",
      `Fetch all 322 neural voices across 75 languages and 142 locales:`,
      "",
      "```bash",
      `curl -s ${origin}/v1/voices`,
      "```",
      "",
      "Each entry includes `ShortName` (voice ID), `FriendlyName`, `Locale`, `Languages`, `Gender`, and `Traits`.",
      "",
      "## 2. Generate MP3 Audio (OpenAI-Compatible API)",
      "",
      `Create a personal API key in \`${origin}/account/settings/\`, then call \`POST /v1/audio/speech\`:`,
      "",
      "```bash",
      `curl -X POST ${origin}/v1/audio/speech \\`,
      '  -H "Authorization: Bearer <YOUR_API_KEY>" \\',
      '  -H "Content-Type: application/json" \\',
      '  -d \'{"model":"tts-1","voice":"v_a7140b65","input":"Hello from TTSMint.","speed":1.0}\' \\',
      "  --output speech.mp3",
      "```",
      "",
      `For synchronized SRT or WebVTT captions alongside base64 MP3 audio, call \`POST ${origin}/v1/audio/speech_subtitles\`.`,
      "",
      "## 3. Connect via MCP Streamable HTTP",
      "",
      `- Endpoint: \`${origin}/mcp\``,
      `- Server Card: \`${origin}/.well-known/mcp/server-card.json\``,
      `- Authentication: Bearer API key or OAuth 2.0 (\`${origin}/.well-known/oauth-protected-resource/mcp\`)`,
      "- Tools: `list_voices`, `generate_speech`, `list_recent_generations`",
      "",
      "## Notes",
      "",
      "- Machine-readable specs: `/openapi.json`, `/.well-known/api-catalog`, `/.well-known/ai-catalog.json`, `/llms.txt`, and `/health`.",
      "- Powered by the public Edge online TTS protocol; provided as-is without an enterprise SLA.",
      "",
    ].join("\n");
  }

  return [
    "---",
    "name: ttsmint",
    'description: "Discover 322 neural voices on ttsmint.com, understand the free browser TTS boundaries, and deploy the open-source ttsmint-cloudflare Worker for OpenAI-compatible TTS API and MCP access."',
    `version: "${MCP_SERVER_VERSION}"`,
    "---",
    "",
    "# TTSMint Agent Skill",
    "",
    `TTSMint (\`${origin}\`) is a free, no-sign-in browser Text-to-Speech tool for generating MP3 audio and synchronized SRT/WebVTT subtitles, paired with an open-source self-hosted Cloudflare Worker edition.`,
    "",
    "## 1. Public Voice Catalog (322 Neural Voices)",
    "",
    "Agents can query the public voice catalog directly without credentials:",
    "",
    "```bash",
    `curl -s ${origin}/v1/voices`,
    "```",
    "",
    "Each item returns `ShortName` (stable voice ID), `FriendlyName`, `Locale` (142 locales across 75 languages), `Languages`, `Gender`, `Traits`, and `PreviewUrl` (when a fixed sample is available).",
    "",
    "## 2. Official Website Boundaries",
    "",
    `- \`${origin}\` offers free browser trial generation (up to 500 Unicode characters per try, 2 attempts/day per shared network, 30-second cooldown, resetting at 00:00 UTC) plus unlimited fixed voice sample playback.`,
    "- Programmatic synthesis (`/v1/audio/speech`), MCP (`/mcp`), and user accounts (`/auth/*`) are intentionally disabled on the official website.",
    "- Public health endpoint: `GET /health`.",
    "- Machine-readable discovery: `/.well-known/api-catalog`, `/.well-known/ai-catalog.json`, `/openapi.json`, `/llms.txt`, and `/sitemap.xml`.",
    "",
    "## 3. Need OpenAI-Compatible TTS API or MCP?",
    "",
    `Deploy the open-source self-hosted edition on your own Cloudflare account: ${SELF_HOSTED_REPO_URL}`,
    "",
    "The self-hosted edition unlocks:",
    "- OpenAI-compatible `POST /v1/audio/speech` (MP3) and `POST /v1/audio/speech_subtitles` (MP3 + SRT/WebVTT)",
    "- MCP Streamable HTTP at `/mcp` (`/.well-known/mcp/server-card.json`) with `list_voices`, `generate_speech`, and `list_recent_generations`",
    "- Personal API keys and ChatGPT OAuth connections with configurable daily quotas",
    "",
    "## Disclaimer",
    "",
    "TTSMint uses the public Edge online TTS protocol and is provided as-is without enterprise SLA guarantees.",
    "",
  ].join("\n");
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function buildMcpServerCard(origin: string, env: Pick<Env, "MCP_OAUTH_ENABLED">) {
  const authMethods: Array<Record<string, unknown>> = [
    {
      type: "bearer",
      description: "Personal MCP API key created in /account/settings/.",
    },
  ];
  if (env.MCP_OAUTH_ENABLED !== "false") {
    authMethods.push({
      type: "oauth2",
      resourceMetadata: `${origin}/.well-known/oauth-protected-resource/mcp`,
      authorizationServerMetadata: `${origin}/.well-known/oauth-authorization-server`,
      scopes: [...OAUTH_SCOPES],
    });
  }

  return {
    serverInfo: {
      name: "ttsmint",
      version: MCP_SERVER_VERSION,
    },
    protocolVersions: [...MCP_PROTOCOL_VERSIONS],
    transport: {
      type: "streamable-http",
      endpoint: "/mcp",
    },
    authentication: {
      methods: authMethods,
    },
    capabilities: ["tools"],
    tools: [
      {
        name: "list_voices",
        description: "List the voices available for speech generation.",
      },
      {
        name: "generate_speech",
        description: "Generate MP3 audio, optionally with SRT or VTT subtitles using the instance's shared free quota.",
      },
      {
        name: "list_recent_generations",
        description: "Retrieve the caller's most recent unexpired download tasks.",
      },
    ],
  };
}

function buildAiCatalog(origin: string, mode: AgentReadyMode) {
  const parsedOrigin = new URL(origin);
  const hostname = parsedOrigin.hostname;
  const didIdentifier = `did:web:${parsedOrigin.host.replace(/:/gu, "%3A")}`;

  if (mode === "self-hosted") {
    const publisher = {
      identifier: didIdentifier,
      displayName: "TTSMint Self-Hosted",
    };

    return {
      specVersion: AI_CATALOG_SPEC_VERSION,
      host: {
        displayName: "TTSMint Self-Hosted",
        identifier: didIdentifier,
        documentationUrl: `${origin}/llms.txt`,
      },
      entries: [
        {
          identifier: `urn:air:${hostname}:ttsmint:mcp`,
          displayName: "TTSMint MCP Server",
          type: "application/mcp-server-card+json",
          version: MCP_SERVER_VERSION,
          description:
            "Self-hosted Cloudflare Workers MCP server for neural text-to-speech (322 voices across 75 languages), synchronized SRT/WebVTT subtitles, and signed R2 audio downloads.",
          tags: ["tts", "text-to-speech", "audio", "subtitles", "mcp", "cloudflare-workers"],
          publisher,
          url: `${origin}/.well-known/mcp/server-card.json`,
        },
        {
          identifier: `urn:air:${hostname}:ttsmint:skill`,
          displayName: "TTSMint Agent Skill",
          type: "application/agent-skills+md",
          version: MCP_SERVER_VERSION,
          description:
            "Instructions for AI agents to discover neural voices, synthesize MP3 audio and SRT/WebVTT subtitles, and connect via MCP Streamable HTTP.",
          tags: ["tts", "text-to-speech", "skill", "mcp"],
          publisher,
          url: `${origin}${SKILL_MD_PATH}`,
        },
        {
          identifier: `urn:air:${hostname}:ttsmint:openapi`,
          displayName: "TTSMint Self-Hosted OpenAPI",
          type: "application/openapi+json",
          version: MCP_SERVER_VERSION,
          description:
            "OpenAPI 3.1.0 specification for OpenAI-compatible speech synthesis, subtitle generation, and voice catalog endpoints.",
          tags: ["tts", "text-to-speech", "openai-compatible", "openapi"],
          publisher,
          url: `${origin}/openapi.json`,
        },
      ],
    };
  }

  const publisher = {
    identifier: didIdentifier,
    displayName: "TTSMint",
  };

  return {
    specVersion: AI_CATALOG_SPEC_VERSION,
    host: {
      displayName: "TTSMint",
      identifier: didIdentifier,
      documentationUrl: `${origin}/llms.txt`,
    },
    entries: [
      {
        identifier: `urn:air:${hostname}:ttsmint:mcp`,
        displayName: "TTSMint MCP Server (Self-Hosted)",
        type: "application/mcp-server-card+json",
        version: MCP_SERVER_VERSION,
        description:
          `Open-source self-hosted Cloudflare Workers MCP server for neural text-to-speech (322 voices across 75 languages) and synchronized SRT/WebVTT subtitles. Deploy your own Worker from ${SELF_HOSTED_REPO_URL} (direct /mcp is disabled on ttsmint.com).`,
        tags: ["tts", "text-to-speech", "audio", "subtitles", "mcp", "cloudflare-workers", "self-hosted"],
        publisher,
        data: {
          $schema: MCP_SERVER_CARD_SCHEMA_URL,
          name: MCP_REGISTRY_SERVER_NAME,
          title: "TTSMint",
          version: MCP_SERVER_VERSION,
          description:
            "Self-hosted Cloudflare Workers TTS MCP server: 322 neural voices, MP3 audio, and SRT/VTT captions.",
          websiteUrl: `${origin}/`,
          repository: {
            source: "github",
            url: SELF_HOSTED_REPO_URL,
          },
          _meta: {
            "com.ttsmint/deployment": {
              mode: "self-hosted",
              hostedMcpEnabled: false,
              note:
                `Direct /mcp is intentionally disabled on ttsmint.com. Deploy the open-source Cloudflare Worker from ${SELF_HOSTED_REPO_URL} to connect via Streamable HTTP (/mcp) with Bearer API keys or OAuth 2.1.`,
            },
          },
        },
      },
      {
        identifier: `urn:air:${hostname}:ttsmint:skill`,
        displayName: "TTSMint Agent Skill",
        type: "application/agent-skills+md",
        version: MCP_SERVER_VERSION,
        description:
          "Discover 322 neural voices via GET /v1/voices, review ttsmint.com trial limits, and deploy ttsmint-cloudflare for OpenAI-compatible TTS API and MCP access.",
        tags: ["tts", "text-to-speech", "skill", "voices"],
        publisher,
        url: `${origin}${SKILL_MD_PATH}`,
      },
      {
        identifier: `urn:air:${hostname}:ttsmint:openapi`,
        displayName: "TTSMint Public OpenAPI",
        type: "application/openapi+json",
        version: MCP_SERVER_VERSION,
        description:
          "OpenAPI 3.1.0 specification for public voice catalog and health endpoints on ttsmint.com.",
        tags: ["tts", "text-to-speech", "voices", "openapi"],
        publisher,
        url: `${origin}/openapi.json`,
      },
    ],
  };
}

function buildSelfHostedLlmsTxt(origin: string): string {
  return [
    "# TTSMint (Self-Hosted)",
    "",
    "> Self-hosted Cloudflare Worker providing neural text-to-speech (MP3 + SRT/WebVTT subtitles), an OpenAI-compatible HTTP API, and an MCP Streamable HTTP server.",
    "",
    "## Web Pages",
    "",
    `- [Home / TTS Composer](${origin}/): Browser text-to-speech composer for signed-in users.`,
    `- [API Keys, MCP & OAuth Settings](${origin}/account/settings/): Manage personal API keys and connected OAuth clients.`,
    "",
    "## API & MCP Endpoints",
    "",
    `- [Voice Catalog (GET /v1/voices)](${origin}/v1/voices): Public JSON list of 322 neural voices across 75 languages and 142 locales.`,
    `- [OpenAI-Compatible Speech (POST /v1/audio/speech)](${origin}/v1/audio/speech): Synthesize MP3 audio using a Bearer API key or session.`,
    `- [Speech + Subtitles (POST /v1/audio/speech_subtitles)](${origin}/v1/audio/speech_subtitles): Synthesize base64 MP3 audio with synchronized SRT or WebVTT captions.`,
    `- [MCP Streamable HTTP (/mcp)](${origin}/mcp): Model Context Protocol endpoint exposing list_voices, generate_speech, and list_recent_generations.`,
    `- [MCP Server Card](${origin}/.well-known/mcp/server-card.json): Machine-readable MCP discovery metadata.`,
    `- [AI Catalog](${origin}/.well-known/ai-catalog.json): AI Catalog v1.0 manifest indexing the MCP Server Card, Agent Skills, and OpenAPI.`,
    `- [API Catalog (RFC 9727)](${origin}/.well-known/api-catalog): Linkset index of API endpoints and documentation.`,
    `- [OpenAPI 3.1 Specification](${origin}/openapi.json): Machine-readable OpenAPI 3.1.0 schema.`,
    `- [Agent Skills Index](${origin}/.well-known/agent-skills/index.json): Agent Skills v0.2.0 discovery manifest.`,
    `- [TTSMint Agent Skill](${origin}${SKILL_MD_PATH}): Usage instructions for AI agents.`,
    `- [Health Check](${origin}/health): Liveness endpoint.`,
    "",
    "## Source & Disclaimer",
    "",
    `- [ttsmint-cloudflare Repository](${SELF_HOSTED_REPO_URL}): Open-source Cloudflare Workers distribution.`,
    "- Built on the public Edge online TTS protocol; provided as-is without enterprise SLA guarantees.",
    "",
  ].join("\n");
}

export async function handleAgentReadyRequest(
  request: Request,
  env: Env,
  pathname: string,
): Promise<Response | null> {
  const mode = agentReadyModeFor(env);
  const origin = getPublicOrigin(request, env);

  if (pathname === "/.well-known/api-catalog") {
    if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
    return staticResponse(request, JSON.stringify(buildApiCatalog(origin, mode)), API_CATALOG_CONTENT_TYPE);
  }

  if (pathname === "/.well-known/ai-catalog.json") {
    if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
    return staticResponse(
      request,
      JSON.stringify(buildAiCatalog(origin, mode)),
      "application/json; charset=utf-8",
    );
  }

  if (pathname === "/openapi.json") {
    if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
    return staticResponse(
      request,
      JSON.stringify(buildOpenApiSpec(origin, mode)),
      "application/openapi+json; charset=utf-8",
    );
  }

  if (pathname === SKILL_MD_PATH) {
    if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
    return staticResponse(request, renderSkillMarkdown(origin, mode), "text/markdown; charset=utf-8");
  }

  if (pathname === "/.well-known/agent-skills/index.json") {
    if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
    const skillMarkdown = renderSkillMarkdown(origin, mode);
    const digest = `sha256:${await sha256Hex(skillMarkdown)}`;
    const description = mode === "self-hosted"
      ? "Discover 322 neural voices, synthesize MP3 audio and SRT/WebVTT subtitles via OpenAI-compatible HTTP endpoints, and connect to TTSMint over MCP Streamable HTTP."
      : "Discover 322 neural voices via GET /v1/voices, check free browser TTS boundaries on ttsmint.com, and deploy ttsmint-cloudflare for OpenAI-compatible TTS API and MCP access.";
    const indexPayload = {
      $schema: AGENT_SKILLS_SCHEMA_URL,
      skills: [
        {
          name: "ttsmint",
          type: "skill-md",
          description,
          url: SKILL_MD_PATH,
          digest,
        },
      ],
    };
    return staticResponse(request, JSON.stringify(indexPayload), "application/json; charset=utf-8");
  }

  if (pathname === "/.well-known/mcp/server-card.json") {
    if (mode !== "self-hosted") return jsonError("NOT_FOUND", "Endpoint not found", 404);
    if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
    return staticResponse(
      request,
      JSON.stringify(buildMcpServerCard(origin, env)),
      "application/json; charset=utf-8",
    );
  }

  if (pathname === "/llms.txt" && mode === "self-hosted") {
    if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
    return staticResponse(request, buildSelfHostedLlmsTxt(origin), "text/plain; charset=utf-8");
  }

  return null;
}
