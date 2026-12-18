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

  it("applies security headers and HSTS to static web responses", async () => {
    const resp = await worker.fetch(new Request(`${ORIGIN}/`), makeEnv());
    expect(resp.status).toBe(200);
    expect(resp.headers.get("Strict-Transport-Security")).toBe("max-age=31536000; includeSubDomains");
    expect(resp.headers.get("X-Frame-Options")).toBe("DENY");
    expect(resp.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });
});
