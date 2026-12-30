import { describe, expect, it } from "vitest";
import type { Env } from "../src/env";
import { SECURITY_HEADERS } from "../src/security";
import worker from "../src/self-hosted";

const ORIGIN = "https://self-hosted.example";

function makeEnv(overrides: Partial<Env> = {}): Env {
  return {
    PUBLIC_ORIGIN: ORIGIN,
    ASSETS: {
      fetch: async () => new Response("<html>ok</html>", { headers: { "content-type": "text/html; charset=utf-8" } }),
    } as unknown as Fetcher,
    ...overrides,
  };
}

describe("self-hosted security boundaries & health checks", () => {
  it("enforces strict self-hosted security headers without third-party analytics domains", () => {
    const csp = SECURITY_HEADERS["content-security-policy"];
    expect(csp).toContain("script-src 'self';");
    expect(csp).toContain("connect-src 'self';");
    expect(csp).toContain("img-src 'self' data:;");
    expect(csp).toContain("frame-ancestors 'none';");
    expect(csp).toContain("form-action 'self';");
    expect(SECURITY_HEADERS["x-frame-options"]).toBe("DENY");
    expect(SECURITY_HEADERS["x-content-type-options"]).toBe("nosniff");
    expect(SECURITY_HEADERS["cross-origin-opener-policy"]).toBe("same-origin");
  });

  it("exposes /health and /healthz for GET/HEAD without leaking internals", async () => {
    const env = makeEnv();
    for (const path of ["/health", "/healthz"]) {
      const getResp = await worker.fetch(new Request(`${ORIGIN}${path}`), env);
      expect(getResp.status).toBe(200);
      expect(await getResp.json()).toEqual({ status: "ok" });
      expect(getResp.headers.get("Cache-Control")).toBe("no-store");
      expect(getResp.headers.get("Strict-Transport-Security")).toBe("max-age=31536000; includeSubDomains");

      const headResp = await worker.fetch(new Request(`${ORIGIN}${path}`, { method: "HEAD" }), env);
      expect(headResp.status).toBe(200);
      expect(await headResp.text()).toBe("");

      const postResp = await worker.fetch(new Request(`${ORIGIN}${path}`, { method: "POST" }), env);
      expect(postResp.status).toBe(405);
    }
  });

  it("returns 404 for disabled commercial/official routes and 401 for unauthenticated speech calls", async () => {
    const env = makeEnv();
    for (const path of ["/pricing/", "/billing/checkout", "/webhooks/provider", "/account/billing/", "/v1/guest/usage", "/mcp/concatenations"]) {
      const resp = await worker.fetch(new Request(`${ORIGIN}${path}`), env);
      expect(resp.status, path).toBe(404);
    }

    const speech = await worker.fetch(new Request(`${ORIGIN}/v1/audio/speech`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input: "hello" }),
    }), env);
    expect(speech.status).toBe(401);
  });

  it("catches unexpected errors cleanly with standardized JSON 500", async () => {
    const throwingAssets = {
      fetch: async () => { throw new Error("boom secret internal detail"); },
    } as unknown as Fetcher;
    const resp = await worker.fetch(new Request(`${ORIGIN}/`), makeEnv({ ASSETS: throwingAssets }));
    expect(resp.status).toBe(500);
    expect(await resp.json()).toEqual({ error: { code: "INTERNAL_ERROR", message: "Internal server error." } });
  });

  it("applies security headers, HSTS, Link discovery headers, and Markdown negotiation to static web responses", async () => {
    const htmlEnv = makeEnv({
      ASSETS: {
        fetch: async () => new Response(
          '<!doctype html><html><head><title>TTSMint</title><meta name="description" content="Self-hosted TTS"></head><body><nav>Skip</nav><main><h1>Text to speech</h1><p>Sign in to generate MP3 audio.</p></main></body></html>',
          { headers: { "content-type": "text/html; charset=utf-8" } },
        ),
      } as unknown as Fetcher,
    });
    const resp = await worker.fetch(new Request(`${ORIGIN}/`), htmlEnv);
    expect(resp.status).toBe(200);
    expect(resp.headers.get("Strict-Transport-Security")).toBe("max-age=31536000; includeSubDomains");
    expect(resp.headers.get("X-Frame-Options")).toBe("DENY");
    expect(resp.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(resp.headers.get("Vary")).toContain("Accept");
    expect(resp.headers.get("Link")).toContain('</.well-known/api-catalog>; rel="api-catalog"');
    expect(resp.headers.get("Link")).toContain('</.well-known/ai-catalog.json>; rel="ai-catalog"; type="application/json"');
    expect(resp.headers.get("Link")).toContain('</.well-known/mcp/server-card.json>; rel="https://modelcontextprotocol.io/rel/server-card"');

    const mdResp = await worker.fetch(new Request(`${ORIGIN}/`, { headers: { Accept: "text/markdown" } }), htmlEnv);
    expect(mdResp.status).toBe(200);
    expect(mdResp.headers.get("Content-Type")).toBe("text/markdown; charset=utf-8");
    expect(mdResp.headers.get("Vary")).toContain("Accept");
    expect(Number(mdResp.headers.get("x-markdown-tokens"))).toBeGreaterThan(0);
    const mdText = await mdResp.text();
    expect(mdText).toContain("# Text to speech");
    expect(mdText).toContain("Sign in to generate MP3 audio.");
    expect(mdText).not.toContain("Skip");
  });

  it("exposes AgentReady discovery manifests and MCP server card for self-hosted deployments", async () => {
    const env = makeEnv({ MCP_OAUTH_ENABLED: "true" });

    const catalog = await worker.fetch(new Request(`${ORIGIN}/.well-known/api-catalog`), env);
    expect(catalog.status).toBe(200);
    expect(catalog.headers.get("Content-Type")).toContain("application/linkset+json");
    const catalogJson = await catalog.json() as { linkset: Array<{ anchor: string }> };
    expect(catalogJson.linkset.map((entry) => entry.anchor)).toContain(`${ORIGIN}/v1/audio/speech`);

    const openapi = await worker.fetch(new Request(`${ORIGIN}/openapi.json`), env);
    expect(openapi.status).toBe(200);
    const openapiJson = await openapi.json() as { openapi: string; paths: Record<string, unknown> };
    expect(openapiJson.openapi).toBe("3.1.0");
    expect(openapiJson.paths).toHaveProperty("/v1/audio/speech");
    expect(openapiJson.paths).toHaveProperty("/v1/voices");

    const serverCard = await worker.fetch(new Request(`${ORIGIN}/.well-known/mcp/server-card.json`), env);
    expect(serverCard.status).toBe(200);
    const cardJson = await serverCard.json() as {
      serverInfo: { name: string };
      transport: { type: string; endpoint: string };
      capabilities: string[];
      tools: Array<{ name: string }>;
    };
    expect(cardJson.serverInfo.name).toBe("ttsmint");
    expect(cardJson.transport).toEqual({ type: "streamable-http", endpoint: "/mcp" });
    expect(cardJson.capabilities).toContain("tools");
    expect(cardJson.tools.map((tool) => tool.name)).toEqual(["list_voices", "generate_speech", "list_recent_generations"]);

    const indexResp = await worker.fetch(new Request(`${ORIGIN}/.well-known/agent-skills/index.json`), env);
    const skillResp = await worker.fetch(new Request(`${ORIGIN}/.well-known/agent-skills/ttsmint/SKILL.md`), env);
    expect(indexResp.status).toBe(200);
    expect(skillResp.status).toBe(200);
    const indexJson = await indexResp.json() as { skills: Array<{ digest: string; url: string }> };
    const skillBytes = await skillResp.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest("SHA-256", skillBytes);
    const expectedDigest = `sha256:${Array.from(new Uint8Array(hashBuffer), (b) => b.toString(16).padStart(2, "0")).join("")}`;
    expect(indexJson.skills[0].digest).toBe(expectedDigest);

    const llmsResp = await worker.fetch(new Request(`${ORIGIN}/llms.txt`), env);
    expect(llmsResp.status).toBe(200);
    const llmsText = await llmsResp.text();
    expect(llmsText).toContain("# TTSMint (Self-Hosted)");
    expect(llmsText).toContain(`${ORIGIN}/.well-known/ai-catalog.json`);

    const aiCatalogResp = await worker.fetch(new Request(`${ORIGIN}/.well-known/ai-catalog.json`), env);
    expect(aiCatalogResp.status).toBe(200);
    expect(aiCatalogResp.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
    expect(aiCatalogResp.headers.get("Cache-Control")).toBe("public, max-age=300");
    expect(aiCatalogResp.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(aiCatalogResp.headers.get("Strict-Transport-Security")).toBe("max-age=31536000; includeSubDomains");

    const aiCatalogHead = await worker.fetch(new Request(`${ORIGIN}/.well-known/ai-catalog.json`, { method: "HEAD" }), env);
    expect(aiCatalogHead.status).toBe(200);
    expect(await aiCatalogHead.text()).toBe("");

    const aiCatalogJson = await aiCatalogResp.json() as {
      specVersion: string;
      host: { displayName: string; identifier: string; documentationUrl: string };
      entries: Array<{ identifier: string; type: string; url?: string; data?: unknown }>;
    };
    expect(aiCatalogJson.specVersion).toBe("1.0");
    expect(aiCatalogJson.host).toEqual({
      displayName: "TTSMint Self-Hosted",
      identifier: "did:web:self-hosted.example",
      documentationUrl: `${ORIGIN}/llms.txt`,
    });
    const mcpEntry = aiCatalogJson.entries.find((entry) => entry.type === "application/mcp-server-card+json");
    expect(mcpEntry).toBeDefined();
    expect(mcpEntry?.url).toBe(`${ORIGIN}/.well-known/mcp/server-card.json`);
    expect(mcpEntry?.data).toBeUndefined();
    for (const entry of aiCatalogJson.entries) {
      expect(typeof entry.url).toBe("string");
      const entryResp = await worker.fetch(new Request(entry.url as string), env);
      expect(entryResp.status, entry.url).toBe(200);
    }
  });
});
