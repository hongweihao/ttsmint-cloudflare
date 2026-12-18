import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bytesToBase64Url, randomToken } from "../src/auth/crypto";
import { synthesize } from "../src/communicate";
import { signDownloadCapability, signingConfigIsUsable, verifyDownloadCapability } from "../src/mcp-files/signing";
import type { Env } from "../src/env";
import worker from "../src/self-hosted";
import { createMemoryR2Bucket, createTestDatabase } from "./helpers/sqlite";

vi.mock("../src/communicate", () => ({ synthesize: vi.fn() }));

const ORIGIN = "https://self-hosted.example";
const PASSWORD = "correct horse battery staple";
let fixture: ReturnType<typeof createTestDatabase>;
let bucket: ReturnType<typeof createMemoryR2Bucket>;
let env: Env;

function web(path: string, body?: unknown, cookie?: string) {
  const headers = new Headers({
    Origin: ORIGIN,
    "X-TTSMint-Client": "web",
    "Content-Type": "application/json",
    "CF-Connecting-IP": "203.0.113.10",
  });
  if (cookie) headers.set("Cookie", cookie);
  return worker.fetch(new Request(`${ORIGIN}${path}`, {
    headers,
    ...(body === undefined ? {} : { method: "POST", body: JSON.stringify(body) }),
  }), env);
}

function mcpCall(payload: unknown, headers: Record<string, string> = {}) {
  return worker.fetch(new Request(`${ORIGIN}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...headers,
    },
    body: JSON.stringify(payload),
  }), env);
}

beforeEach(() => {
  fixture = createTestDatabase();
  bucket = createMemoryR2Bucket();
  env = {
    AUTH_DB: fixture.db,
    MCP_OUTPUTS: bucket,
    MCP_DOWNLOAD_SIGNING_KEYS: JSON.stringify({ activeKeyId: "v1", keys: { v1: randomToken() } }),
    LOCAL_AUTH_PEPPER: randomToken(),
    LOCAL_AUTH_SETUP_TOKEN: randomToken(),
    PUBLIC_ORIGIN: ORIGIN,
    MCP_OAUTH_ENABLED: "true",
    MCP_DOWNLOAD_ENABLED: "true",
    VOICE_CATALOG_V2_ENABLED: "true",
    ASSETS: { fetch: async () => new Response("ok") } as unknown as Fetcher,
  };
  vi.mocked(synthesize).mockReset().mockImplementation(async function* () {
    yield { type: "audio", data: new Uint8Array([1, 2, 3, 4]) };
    yield { type: "WordBoundary", offset: 0, duration: 5_000_000, text: "Test" };
  });
});

afterEach(() => {
  fixture.sqlite.close();
  vi.restoreAllMocks();
});

describe("MCP discovery, OAuth 2.1 PKCE, and Streamable HTTP tools", () => {
  it("exposes OAuth metadata and executes full PKCE + refresh rotation + MCP download flow", async () => {
    const authServerMeta = await worker.fetch(new Request(`${ORIGIN}/.well-known/oauth-authorization-server`), env);
    expect(authServerMeta.status).toBe(200);
    expect(await authServerMeta.json()).toMatchObject({
      issuer: ORIGIN,
      authorization_endpoint: `${ORIGIN}/oauth/authorize`,
      token_endpoint: `${ORIGIN}/oauth/token`,
      code_challenge_methods_supported: ["S256"],
    });

    const resourceMeta = await worker.fetch(new Request(`${ORIGIN}/.well-known/oauth-protected-resource/mcp`), env);
    expect(resourceMeta.status).toBe(200);
    expect(await resourceMeta.json()).toMatchObject({ resource: `${ORIGIN}/mcp` });

    // Anonymous MCP discovery (initialize & tools/list)
    const init = await mcpCall({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1.0" } },
    });
    expect(init.status).toBe(200);

    const toolsList = await mcpCall({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
    const toolsPayload = await toolsList.json() as { result: { tools: Array<{ name: string }> } };
    expect(toolsPayload.result.tools.map((t) => t.name)).toEqual([
      "list_voices",
      "generate_speech",
      "list_recent_generations",
    ]);

    // Setup owner & register ChatGPT OAuth client
    const setup = await web("/auth/local/setup", { username: "owner", password: PASSWORD, token: env.LOCAL_AUTH_SETUP_TOKEN });
    const ownerCookie = setup.headers.get("Set-Cookie")!.split(";")[0];
    const redirectUri = "https://chatgpt.com/connector/oauth/self-hosted-test";
    const reg = await web("/account/oauth-clients", { name: "ChatGPT", redirect_uri: redirectUri }, ownerCookie);
    expect(reg.status).toBe(201);
    const { client_id: clientId } = await reg.json() as { client_id: string };

    // Authorize + consent
    const verifier = randomToken();
    const challenge = bytesToBase64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
    const authUrl = `${ORIGIN}/oauth/authorize?${new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "voices:read speech:generate generations:read offline_access",
      state: "state-1",
      resource: `${ORIGIN}/mcp`,
      code_challenge: challenge,
      code_challenge_method: "S256",
    })}`;
    const authResp = await worker.fetch(new Request(authUrl), env);
    expect(authResp.status).toBe(302);
    const requestId = new URL(authResp.headers.get("Location")!).searchParams.get("request_id")!;
    const browserCookie = authResp.headers.get("Set-Cookie")!.split(";")[0];

    const consentResp = await web("/oauth/consent", { request_id: requestId, decision: "allow" }, `${browserCookie}; ${ownerCookie}`);
    expect(consentResp.status).toBe(200);
    const code = new URL((await consentResp.json() as { redirectUrl: string }).redirectUrl).searchParams.get("code")!;

    // Token exchange & refresh rotation
    const tokenResp = await worker.fetch(new Request(`${ORIGIN}/oauth/token`, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: clientId,
        resource: `${ORIGIN}/mcp`,
        redirect_uri: redirectUri,
        code_verifier: verifier,
        code,
      }),
    }), env);
    expect(tokenResp.status).toBe(200);
    const tokens = await tokenResp.json() as { access_token: string; refresh_token: string };
    expect(tokens.access_token).toMatch(/^tmoa_/);
    expect(tokens.refresh_token).toMatch(/^tmor_/);

    // Call generate_speech with delivery=download using OAuth Bearer token
    const downloadCall = await mcpCall({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "generate_speech", arguments: { input: "Hello MCP", delivery: "download", subtitle_format: "srt" } },
    }, { Authorization: `Bearer ${tokens.access_token}` });
    expect(downloadCall.status).toBe(200);
    const downloadJson = await downloadCall.json() as {
      result: { structuredContent: { status: string; audio: { url: string }; subtitle: { url: string } } };
    };
    expect(downloadJson.result.structuredContent.status).toBe("ready");

    // Fetch generated MP3 from signed private R2 endpoint
    const audioFile = await worker.fetch(new Request(downloadJson.result.structuredContent.audio.url), env);
    expect(audioFile.status).toBe(200);
    expect(new Uint8Array(await audioFile.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]));

    // Refresh rotation succeeds once; replaying old refresh token revokes the grant
    const rotated = await worker.fetch(new Request(`${ORIGIN}/oauth/token`, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: clientId,
        resource: `${ORIGIN}/mcp`,
        refresh_token: tokens.refresh_token,
      }),
    }), env);
    expect(rotated.status).toBe(200);
    const rotatedTokens = await rotated.json() as { access_token: string };

    const replay = await worker.fetch(new Request(`${ORIGIN}/oauth/token`, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: clientId,
        resource: `${ORIGIN}/mcp`,
        refresh_token: tokens.refresh_token,
      }),
    }), env);
    expect(replay.status).toBe(400);

    // Revoked grant rejects subsequent MCP calls
    const afterRevoke = await mcpCall({
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: { name: "list_voices", arguments: {} },
    }, { Authorization: `Bearer ${rotatedTokens.access_token}` });
    expect(afterRevoke.status).toBe(401);
  });

  it("blocks untrusted origins on /mcp and enforces OAuth scope checks", async () => {
    const forbidden = await mcpCall({ jsonrpc: "2.0", id: 1, method: "ping" }, { Origin: "https://evil.example" });
    expect(forbidden.status).toBe(403);

    const unauth = await mcpCall({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "list_voices", arguments: {} },
    });
    expect(unauth.status).toBe(401);
    expect(unauth.headers.get("WWW-Authenticate")).toContain("oauth-protected-resource/mcp");
  });

  it("supports plain-string MCP_DOWNLOAD_SIGNING_KEYS, rejects weak values, and keeps JSON rotation compatible", async () => {
    const plainSecret = "Kx9#mP2$vL8@qR5!wZ3&nB7*tY4^jF6%99";
    const plainEnv = { MCP_DOWNLOAD_SIGNING_KEYS: `  ${plainSecret}  ` };
    expect(signingConfigIsUsable(plainEnv)).toBe(true);
    const plainCap = await signDownloadCapability(
      { v: 1, generationId: "gen-plain", fileKind: "audio", credentialId: "cred-1", expiresAt: 9999999999 },
      plainEnv,
    );
    expect(await verifyDownloadCapability(
      plainCap,
      { generationId: "gen-plain", fileKind: "audio", credentialId: "cred-1" },
      plainEnv,
      1,
    )).toMatchObject({ valid: true, expired: false, capability: { keyId: "default" } });

    for (const invalid of ["", "   ", "too-short-secret", "a".repeat(20) + " " + "b".repeat(20), "{invalid-json"]) {
      expect(signingConfigIsUsable({ MCP_DOWNLOAD_SIGNING_KEYS: invalid })).toBe(false);
      await expect(signDownloadCapability(
        { v: 1, generationId: "gen-bad", fileKind: "audio", credentialId: "cred-1", expiresAt: 9999999999 },
        { MCP_DOWNLOAD_SIGNING_KEYS: invalid },
      )).rejects.toThrow();
    }

    const k1 = randomToken();
    const k2 = randomToken();
    const v1Only = { MCP_DOWNLOAD_SIGNING_KEYS: JSON.stringify({ activeKeyId: "v1", keys: { v1: k1 } }) };
    const rotated = { MCP_DOWNLOAD_SIGNING_KEYS: JSON.stringify({ activeKeyId: "v2", keys: { v1: k1, v2: k2 } }) };
    const v1Cap = await signDownloadCapability(
      { v: 1, generationId: "gen-rot", fileKind: "subtitle", credentialId: "cred-1", expiresAt: 9999999999 },
      v1Only,
    );
    expect(await verifyDownloadCapability(
      v1Cap,
      { generationId: "gen-rot", fileKind: "subtitle", credentialId: "cred-1" },
      rotated,
      1,
    )).toMatchObject({ valid: true, capability: { keyId: "v1" } });
    const v2Cap = await signDownloadCapability(
      { v: 1, generationId: "gen-rot", fileKind: "subtitle", credentialId: "cred-1", expiresAt: 9999999999 },
      rotated,
    );
    expect(await verifyDownloadCapability(
      v2Cap,
      { generationId: "gen-rot", fileKind: "subtitle", credentialId: "cred-1" },
      rotated,
      1,
    )).toMatchObject({ valid: true, capability: { keyId: "v2" } });

    env.MCP_DOWNLOAD_SIGNING_KEYS = plainSecret;
    const setup = await web("/auth/local/setup", { username: "owner", password: PASSWORD, token: env.LOCAL_AUTH_SETUP_TOKEN });
    const ownerCookie = setup.headers.get("Set-Cookie")!.split(";")[0];
    const keyResp = await web("/account/mcp-keys", { name: "CLI" }, ownerCookie);
    expect(keyResp.status).toBe(201);
    const { token: apiKey } = await keyResp.json() as { token: string };
    const downloadCall = await mcpCall({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "generate_speech", arguments: { input: "Hello plain key", delivery: "download" } },
    }, { Authorization: `Bearer ${apiKey}` });
    expect(downloadCall.status).toBe(200);
    const downloadJson = await downloadCall.json() as { result: { structuredContent: { audio: { url: string } } } };
    const audioFile = await worker.fetch(new Request(downloadJson.result.structuredContent.audio.url), env);
    expect(audioFile.status).toBe(200);
    expect(new Uint8Array(await audioFile.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]));
  });
});
