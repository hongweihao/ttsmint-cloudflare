import type { AuthCheck } from "../auth/middleware";
import type { AuthContext } from "../auth/types";
import type { Env } from "../env";
import { recordGenerationMetric } from "../observability";
import { bytesToBase64, resolveSpeechRequest } from "../speech/synthesis";
import { ValidationError, validateSpeechRequest } from "../validate";
import { getVoices, UnknownVoiceError } from "../voices";
import { acquireFreeMcpSlot, collectFreeMcpSpeech, McpFreeError } from "./free-limits";
import type { GenerationCredential } from "./generations";
import { speechOutputSchema, recentOutputSchema, playerToolMetadata } from "./player";
import { rpcError, rpcResult } from "./protocol";

export type SpeechHandler = (args: unknown, env: Env, auth: AuthContext) => Promise<
  { ok: true; audio: Uint8Array; subtitle: string } | { ok: false; code: string; message: string }
>;

export interface McpExtensions {
  authenticateOAuth: (request: Request, env: Env) => Promise<AuthCheck>;
  generateDownload: (args: unknown, env: Env, credential: GenerationCredential) => Promise<unknown>;
  listRecentGenerations: (args: unknown, env: Env, credential: GenerationCredential) => Promise<unknown>;
}

const tools = [
  {
    name: "list_voices",
    description: "List the voices available for speech generation.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
  },
  {
    name: "generate_speech",
    description: "Generate MP3 audio, optionally with SRT or VTT subtitles. Uses the instance's free quota, shared by this account's API keys and OAuth connections.",
    inputSchema: {
      type: "object",
      required: ["input"],
      additionalProperties: false,
      properties: {
        input: { type: "string", minLength: 1, maxLength: 5000, description: "The text to read aloud, up to 5000 characters." },
        voice: { type: "string", minLength: 1, description: "Voice ID returned by list_voices. Defaults to the system voice." },
        speed: { type: "number", minimum: 0.25, maximum: 4 },
        subtitle_format: { type: "string", enum: ["srt", "vtt"], description: "When set, attaches subtitles in the chosen format." },
        delivery: { type: "string", enum: ["inline", "download"], default: "inline", description: "ChatGPT should use download for the in-chat audio player and 24-hour MP3/subtitle links. inline (default) returns the audio directly." },
      },
    },
    outputSchema: speechOutputSchema,
    _meta: playerToolMetadata(),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  {
    name: "list_recent_generations",
    description: "Retrieve the caller's most recent unexpired download tasks. Query before regenerating if a response was lost.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        limit: { type: "integer", minimum: 1, maximum: 10, default: 5 },
        generation_id: { type: "string", minLength: 1, maxLength: 100 },
      },
    },
    outputSchema: recentOutputSchema,
    _meta: playerToolMetadata(),
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];

export const toolScopes: Record<string, readonly string[]> = {
  list_voices: ["voices:read"],
  generate_speech: ["speech:generate"],
  list_recent_generations: ["generations:read"],
};

export const authorizationScopesForTool = (name: string) => [...toolScopes[name], "offline_access"];

export function toolsFor() {
  return tools;
}

async function generateFreeInline(args: Record<string, unknown>, env: Env, credential: GenerationCredential) {
  const parsed = validateSpeechRequest(args);
  const params = resolveSpeechRequest(parsed, env.LEGACY_VOICE_SUNSET_AT);
  const slot = await acquireFreeMcpSlot(env, credential.userId, params.input);
  const startedAt = Date.now();
  const subtitles = args.subtitle_format !== undefined;
  const authKind = credential.kind === "oauth" ? "oauth" : "user_api_key";
  try {
    const media = await collectFreeMcpSpeech(params, subtitles ? params.subtitle_format : undefined);
    recordGenerationMetric({ success: true, startedAt, subtitles, authKind });
    return { ok: true as const, ...media };
  } catch {
    recordGenerationMetric({ success: false, startedAt, subtitles, authKind, errorCode: "UPSTREAM_ERROR" });
    throw new McpFreeError("UPSTREAM_ERROR", "Speech generation failed. Try again later.");
  } finally {
    await slot.release();
  }
}

export async function callMcpTool(
  id: unknown, name: string, args: Record<string, unknown>, env: Env, auth: AuthContext,
  _speech: SpeechHandler | undefined, extensions?: McpExtensions,
): Promise<Response> {
  const result = (value: unknown) => rpcResult(id, value);
  const credential: GenerationCredential | null = auth.kind === "oauth"
    ? { kind: "oauth", userId: auth.userId, credentialId: auth.grantId }
    : auth.kind === "user_api_key" && auth.keyId
      ? { kind: "api_key", userId: auth.userId, credentialId: auth.keyId } : null;

  if (name === "list_recent_generations") {
    const { limit, generation_id: generationId } = args;
    if (Object.keys(args).some(key => !["limit", "generation_id"].includes(key))
      || (limit !== undefined && (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > 10))
      || (generationId !== undefined && (typeof generationId !== "string" || !generationId || generationId.length > 100))) {
      return rpcError(id, -32602, "Invalid query parameters.");
    }
    if (!extensions || !credential) return result({ isError: true, content: [{ type: "text", text: "Download result lookup is temporarily unavailable." }] });
    try { return result(await extensions.listRecentGenerations(args, env, credential)); }
    catch { return result({ isError: true, content: [{ type: "text", text: "Download result lookup is temporarily unavailable. Try again later." }] }); }
  }

  if (name === "list_voices") {
    if (Object.keys(args).length) return rpcError(id, -32602, "This tool accepts no parameters.");
    const previewsEnabled = Boolean(env.VOICE_PREVIEWS);
    const voices = getVoices(env.VOICE_CATALOG_V2_ENABLED === "true", previewsEnabled, true);
    return result({ content: [{ type: "text", text: JSON.stringify(voices) }] });
  }

  const { input, voice, speed, delivery, subtitle_format: subtitleFormat } = args;
  if (Object.keys(args).some(key => !["input", "voice", "speed", "subtitle_format", "delivery"].includes(key))
    || typeof input !== "string" || !input.trim()
    || (voice !== undefined && (typeof voice !== "string" || !voice))
    || (speed !== undefined && (typeof speed !== "number" || !Number.isFinite(speed) || speed < 0.25 || speed > 4))
    || (delivery !== undefined && delivery !== "inline" && delivery !== "download")
    || (subtitleFormat !== undefined && subtitleFormat !== "srt" && subtitleFormat !== "vtt")) {
    return rpcError(id, -32602, "Check the text (1-5000 characters), voice, speed, delivery, and subtitle format.");
  }

  try {
    if (delivery === "download") {
      if (env.MCP_DOWNLOAD_ENABLED !== "true" || !extensions || !credential) {
        return result({ isError: true, content: [{ type: "text", text: "Download delivery is temporarily unavailable. Use inline or try again later." }] });
      }
      return result(await extensions.generateDownload(args, env, credential));
    }
    if (!credential) throw new McpFreeError("UNAUTHORIZED", "Provide a valid MCP credential.");
    const output = await generateFreeInline(args, env, credential);
    return result({ structuredContent: { delivery: "inline" }, content: [
      { type: "audio", data: bytesToBase64(output.audio), mimeType: "audio/mpeg" },
      ...(subtitleFormat ? [{ type: "text", text: output.subtitle }] : []),
    ] });
  } catch (error) {
    if (error instanceof McpFreeError) return result(error.toolResult());
    if (error instanceof ValidationError) return result(new McpFreeError(error.code, error.message).toolResult());
    if (error instanceof UnknownVoiceError) return result(new McpFreeError("UNKNOWN_VOICE", error.message).toolResult());
    return result({ isError: true, content: [{ type: "text", text: "Speech generation is temporarily unavailable. Try again later." }] });
  }
}
