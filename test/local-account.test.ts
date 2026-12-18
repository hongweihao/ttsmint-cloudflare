import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { randomToken } from "../src/auth/crypto";
import { hashLocalPassword, normalizeUsername, validPassword, verifyLocalPassword } from "../src/auth/local-password";
import type { Env } from "../src/env";
import worker from "../src/self-hosted";
import { createTestDatabase } from "./helpers/sqlite";

const ORIGIN = "https://self-hosted.example";
const PASSWORD = "correct horse battery staple";
const NEW_PASSWORD = "separate battery housing";

let fixture: ReturnType<typeof createTestDatabase>;
let env: Env;

function webRequest(path: string, body?: unknown, cookie?: string, ip = "203.0.113.10") {
  const headers = new Headers({
    Origin: ORIGIN,
    "X-TTSMint-Client": "web",
    "Content-Type": "application/json",
    "CF-Connecting-IP": ip,
  });
  if (cookie) headers.set("Cookie", cookie);
  return worker.fetch(new Request(`${ORIGIN}${path}`, {
    headers,
    ...(body === undefined ? {} : { method: "POST", body: JSON.stringify(body) }),
  }), env);
}

function cookieFor(response: Response): string {
  const header = response.headers.get("Set-Cookie");
  expect(header).toContain("__Host-ttsmint_session=");
  expect(header).toContain("HttpOnly; Secure; SameSite=Lax");
  return header!.split(";")[0];
}

async function setupAdmin() {
  const response = await webRequest("/auth/local/setup", {
    username: "Owner",
    password: PASSWORD,
    token: env.LOCAL_AUTH_SETUP_TOKEN,
  });
  expect(response.status).toBe(200);
  return cookieFor(response);
}

beforeEach(() => {
  fixture = createTestDatabase();
  env = {
    AUTH_DB: fixture.db,
    LOCAL_AUTH_PEPPER: randomToken(),
    LOCAL_AUTH_SETUP_TOKEN: randomToken(),
    PUBLIC_ORIGIN: ORIGIN,
    MCP_OAUTH_ENABLED: "true",
    ASSETS: { fetch: async () => new Response("ok") } as unknown as Fetcher,
  };
});

afterEach(() => {
  fixture.sqlite.close();
});

describe("local password helpers", () => {
  it("normalizes usernames and enforces password length bounds", () => {
    expect(normalizeUsername(" Admin.User_1 ")).toBe("admin.user_1");
    expect(normalizeUsername("-invalid")).toBeNull();
    expect(normalizeUsername("ab")).toBeNull();
    expect(validPassword("short")).toBe(false);
    expect(validPassword("twelve chars!")).toBe(true);
    expect(validPassword("a".repeat(513))).toBe(false);
  });

  it("hashes with PBKDF2-SHA256 (600k iterations) and verifies in constant time", async () => {
    const pepper = randomToken();
    const stored = await hashLocalPassword(PASSWORD, pepper);
    expect(stored).toMatch(/^pbkdf2-sha256:600000:[\w-]{22}:[\w-]{43}$/u);
    expect(await verifyLocalPassword(PASSWORD, stored, pepper)).toBe(true);
    expect(await verifyLocalPassword("wrong password value", stored, pepper)).toBe(false);
    expect(await verifyLocalPassword(PASSWORD, stored, randomToken())).toBe(false);
    expect(await verifyLocalPassword(PASSWORD, undefined, pepper)).toBe(false);
  });
});

describe("local account lifecycle", () => {
  it("initializes admin once, enforces CSRF origin checks, and rejects duplicate setup", async () => {
    expect(await (await webRequest("/auth/session")).json()).toEqual({
      user: null,
      passwordLogin: true,
      deploymentProfile: "self-hosted",
      freeMaxCharacters: 2000,
    });

    const crossOrigin = new Request(`${ORIGIN}/auth/local/setup`, {
      method: "POST",
      headers: { Origin: "https://evil.example", "X-TTSMint-Client": "web", "Content-Type": "application/json" },
      body: JSON.stringify({ username: "owner", password: PASSWORD, token: env.LOCAL_AUTH_SETUP_TOKEN }),
    });
    expect((await worker.fetch(crossOrigin, env)).status).toBe(403);

    const ownerCookie = await setupAdmin();
    expect(await (await webRequest("/auth/local/status", undefined, ownerCookie)).json()).toEqual({
      initialized: true,
      account: { username: "owner", role: "admin" },
    });

    const duplicate = await webRequest("/auth/local/setup", {
      username: "other",
      password: PASSWORD,
      token: env.LOCAL_AUTH_SETUP_TOKEN,
    });
    expect(duplicate.status).toBe(409);
  });

  it("consumes invite tokens atomically and invalidates prior sessions on password reset/change", async () => {
    const ownerCookie = await setupAdmin();
    const { token: invite } = await (await webRequest("/auth/local/invite", {}, ownerCookie)).json() as { token: string };

    const registrations = await Promise.all(["alice", "bob"].map((username) =>
      webRequest("/auth/local/register", { username, password: PASSWORD, token: invite }),
    ));
    expect(registrations.map((r) => r.status).sort()).toEqual([200, 400]);

    const aliceResp = registrations.find((r) => r.ok)!;
    const { username } = await aliceResp.json() as { username: string };
    const aliceCookie = cookieFor(aliceResp);

    // Non-admin cannot issue invite codes
    expect((await webRequest("/auth/local/invite", {}, aliceCookie)).status).toBe(403);

    const { token: resetToken } = await (await webRequest("/auth/local/reset-token", { username }, ownerCookie)).json() as { token: string };
    expect((await webRequest("/auth/local/reset", { username, password: NEW_PASSWORD, token: resetToken })).status).toBe(200);
    // Reset token is single-use
    expect((await webRequest("/auth/local/reset", { username, password: NEW_PASSWORD, token: resetToken })).status).toBe(400);

    // Old session was revoked by DB trigger
    expect((await (await webRequest("/auth/session", undefined, aliceCookie)).json())).toMatchObject({ user: null });

    // Login with new password succeeds and change-password revokes the new session
    expect((await webRequest("/auth/local/login", { username, password: PASSWORD }, undefined, "203.0.113.11")).status).toBe(401);
    const nextCookie = cookieFor(await webRequest("/auth/local/login", { username, password: NEW_PASSWORD }, undefined, "203.0.113.11"));
    expect((await webRequest("/auth/local/change-password", { current_password: NEW_PASSWORD, password: PASSWORD }, nextCookie, "203.0.113.11")).status).toBe(200);
    expect((await (await webRequest("/auth/session", undefined, nextCookie)).json())).toMatchObject({ user: null });
  });

  it("rate-limits repeated login attempts per network and username", async () => {
    const responses = await Promise.all(
      Array.from({ length: 6 }, () => webRequest("/auth/local/login", { username: "unknown", password: PASSWORD })),
    );
    expect(responses.filter((r) => r.status === 401)).toHaveLength(5);
    const limited = responses.find((r) => r.status === 429);
    expect(limited).toBeDefined();
    expect(limited!.headers.get("Retry-After")).toBe("900");
  });

  it("accepts password-manager plain strings for LOCAL_AUTH_PEPPER and LOCAL_AUTH_SETUP_TOKEN and rejects weak secrets", async () => {
    const plainPepper = "Kx9#mP2$vL8@qR5!wZ3&nB7*tY4^jF6%ExtraCharsFor50Plus";
    const plainSetup = "Pq7!mN4@zX9#kL2$vR8&wB5*tY3^cF6%SetupTokenLongerThan43";
    const hashed = await hashLocalPassword(PASSWORD, plainPepper);
    expect(await verifyLocalPassword(PASSWORD, hashed, plainPepper)).toBe(true);

    env.LOCAL_AUTH_PEPPER = plainPepper;
    env.LOCAL_AUTH_SETUP_TOKEN = plainSetup;
    const ownerCookie = await setupAdmin();
    expect(await (await webRequest("/auth/local/status", undefined, ownerCookie)).json()).toEqual({
      initialized: true,
      account: { username: "owner", role: "admin" },
    });
    expect((await webRequest("/auth/local/login", { username: "owner", password: PASSWORD }, undefined, "203.0.113.12")).status).toBe(200);

    env.LOCAL_AUTH_PEPPER = "short";
    expect((await webRequest("/auth/local/status")).status).toBe(503);
    env.LOCAL_AUTH_PEPPER = `${"a".repeat(20)} ${"b".repeat(20)}`;
    expect((await webRequest("/auth/local/status")).status).toBe(503);

    const freshFixture = createTestDatabase();
    env.AUTH_DB = freshFixture.db;
    env.LOCAL_AUTH_PEPPER = plainPepper;
    env.LOCAL_AUTH_SETUP_TOKEN = "short";
    expect((await webRequest("/auth/local/setup", { username: "owner", password: PASSWORD, token: "short" })).status).toBe(400);
    freshFixture.sqlite.close();
  });
});
