import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomToken } from "../src/auth/crypto";
import { synthesize } from "../src/communicate";
import type { Env } from "../src/env";
import { signDownloadCapability, verifyDownloadCapability } from "../src/mcp-files/signing";
import { acquireFreeMcpSlot, cleanupFreeMcpAttempts, freeInputLimit, McpFreeError } from "../src/mcp/free-limits";
import { GenerationRepository } from "../src/mcp/generations";
import { reconcileMcpGenerations } from "../src/mcp/reconcile";
import worker from "../src/self-hosted";
import { createMemoryR2Bucket, createTestDatabase } from "./helpers/sqlite";

vi.mock("../src/communicate", () => ({ synthesize: vi.fn() }));

const ORIGIN = "https://self-hosted.example";
let fixture: ReturnType<typeof createTestDatabase>;
let bucket: ReturnType<typeof createMemoryR2Bucket>;
let env: Env;

function signingKeysJson() {
  return JSON.stringify({ activeKeyId: "v1", keys: { v1: randomToken() } });
}

beforeEach(() => {
  fixture = createTestDatabase();
  bucket = createMemoryR2Bucket();
  env = {
    AUTH_DB: fixture.db,
    MCP_OUTPUTS: bucket,
    MCP_DOWNLOAD_SIGNING_KEYS: signingKeysJson(),
    LOCAL_AUTH_PEPPER: randomToken(),
    LOCAL_AUTH_SETUP_TOKEN: randomToken(),
    PUBLIC_ORIGIN: ORIGIN,
    MCP_DOWNLOAD_ENABLED: "true",
    MCP_FREE_MAX_INPUT_CHARACTERS: "50",
    MCP_FREE_DAILY_REQUESTS_PER_USER: "3",
    MCP_FREE_DAILY_CHARACTERS_PER_USER: "100",
    MCP_FREE_DAILY_REQUESTS: "5",
    MCP_FREE_CONCURRENCY: "2",
    ASSETS: { fetch: async () => new Response("ok") } as unknown as Fetcher,
  };
  fixture.sqlite.exec("INSERT INTO users (id, email, email_verified, status, created_at, updated_at, last_login_at) VALUES ('user-1', 'u1@local', 0, 'active', 1, 1, 1)");
  fixture.sqlite.exec("INSERT INTO users (id, email, email_verified, status, created_at, updated_at, last_login_at) VALUES ('user-2', 'u2@local', 0, 'active', 1, 1, 1)");
  fixture.sqlite.exec("INSERT INTO mcp_api_keys (id, user_id, name, token_hash, prefix, created_at) VALUES ('key-1', 'user-1', 'Test Key', 'hash-1', 'tmcp_test1234', 1)");

  vi.mocked(synthesize).mockReset().mockImplementation(async function* () {
    yield { type: "audio", data: new Uint8Array([0xff, 0xfb, 0x90, 0x64, 0x00]) };
    yield { type: "WordBoundary", offset: 0, duration: 5_000_000, text: "Hello" };
  });
});

afterEach(() => {
  fixture.sqlite.close();
  vi.restoreAllMocks();
});

describe("free quota & concurrency control", () => {
  it("validates configured limits and rejects oversized inputs", async () => {
    expect(freeInputLimit(env)).toBe(50);
    await expect(acquireFreeMcpSlot(env, "user-1", "a".repeat(51))).rejects.toMatchObject({ code: "TEXT_TOO_LONG" });
    await expect(acquireFreeMcpSlot({ ...env, MCP_FREE_MAX_INPUT_CHARACTERS: "0" }, "user-1", "hi")).rejects.toMatchObject({ code: "QUOTA_UNAVAILABLE" });
  });

  it("enforces per-user concurrency and releases slots cleanly", async () => {
    const first = await acquireFreeMcpSlot(env, "user-1", "hello");
    await expect(acquireFreeMcpSlot(env, "user-1", "second")).rejects.toMatchObject({ code: "FREE_QUOTA_BUSY" });
    // Another user can still acquire up to instance concurrency (2)
    const secondUser = await acquireFreeMcpSlot(env, "user-2", "hello");
    await secondUser.release();
    await first.release();

    const afterRelease = await acquireFreeMcpSlot(env, "user-1", "again");
    await afterRelease.release();
  });

  it("enforces daily character and request budgets and cleans up old records", async () => {
    const slot1 = await acquireFreeMcpSlot(env, "user-1", "a".repeat(45));
    await slot1.release();
    const slot2 = await acquireFreeMcpSlot(env, "user-1", "b".repeat(45));
    await slot2.release();
    await expect(acquireFreeMcpSlot(env, "user-1", "c".repeat(20))).rejects.toBeInstanceOf(McpFreeError);

    const now = Math.floor(Date.now() / 1000);
    fixture.sqlite.prepare("UPDATE mcp_free_attempts SET started_at = ?").run(now - 90_000);
    await cleanupFreeMcpAttempts(fixture.db, now);
    const remaining = fixture.sqlite.prepare("SELECT COUNT(*) AS n FROM mcp_free_attempts").get() as { n: number };
    expect(remaining.n).toBe(0);
  });
});

describe("signed R2 download capability & reconciliation", () => {
  it("signs, verifies, and rejects tampered or expired capabilities", async () => {
    const now = 1_800_000_000;
    const token = await signDownloadCapability({
      v: 1,
      generationId: "gen-1",
      fileKind: "audio",
      expiresAt: now + 3600,
      credentialId: "key-1",
    }, env);

    const valid = await verifyDownloadCapability(token, { generationId: "gen-1", fileKind: "audio", credentialId: "key-1" }, env, now);
    expect(valid).toMatchObject({ valid: true, expired: false });

    const expired = await verifyDownloadCapability(token, { generationId: "gen-1", fileKind: "audio", credentialId: "key-1" }, env, now + 3601);
    expect(expired).toMatchObject({ valid: false, expired: true });

    expect(await verifyDownloadCapability(token, { generationId: "gen-other", fileKind: "audio" }, env, now)).toBeNull();
    expect(await verifyDownloadCapability(`${token}tamper`, { generationId: "gen-1", fileKind: "audio" }, env, now)).toBeNull();
  });

  it("serves R2 downloads with Range support and expires/deletes old artifacts on reconcile", async () => {
    const now = Math.floor(Date.now() / 1000);
    const repo = new GenerationRepository(fixture.db);
    await repo.createFreePending({ kind: "api_key", userId: "user-1", credentialId: "key-1" }, {
      id: "gen-ready",
      credentialKind: "api_key",
      credentialId: "key-1",
      leaseExpiresAt: now + 300,
      leaseToken: "lease-1",
      expiresAt: now + 3600,
    }, now);
    const audioBytes = new Uint8Array([10, 20, 30, 40, 50, 60]);
    await bucket.put("mcp-generations/gen-ready/audio.mp3", audioBytes);
    await repo.markReady({
      id: "gen-ready",
      audioKey: "mcp-generations/gen-ready/audio.mp3",
      subtitleKey: null,
      mime: "audio/mpeg",
      size: audioBytes.byteLength,
      now,
      expiresAt: now + 3600,
      leaseToken: "lease-1",
    });

    const cap = await signDownloadCapability({
      v: 1,
      generationId: "gen-ready",
      fileKind: "audio",
      expiresAt: now + 3600,
      credentialId: "key-1",
    }, env);

    const partial = await worker.fetch(new Request(`${ORIGIN}/mcp/files/gen-ready/audio?cap=${encodeURIComponent(cap)}`, {
      headers: { Range: "bytes=1-3" },
    }), env);
    expect(partial.status).toBe(206);
    expect(partial.headers.get("Content-Range")).toBe("bytes 1-3/6");
    expect(new Uint8Array(await partial.arrayBuffer())).toEqual(new Uint8Array([20, 30, 40]));

    // Revoke key -> fail closed with 404
    fixture.sqlite.prepare("UPDATE mcp_api_keys SET revoked_at = ? WHERE id = 'key-1'").run(now);
    const revokedResp = await worker.fetch(new Request(`${ORIGIN}/mcp/files/gen-ready/audio?cap=${encodeURIComponent(cap)}`), env);
    expect(revokedResp.status).toBe(404);

    // Expire record and run reconciler -> R2 object and D1 row removed
    fixture.sqlite.prepare("UPDATE mcp_generations SET expires_at = ? WHERE id = 'gen-ready'").run(now - 10);
    await reconcileMcpGenerations(env);
    expect(bucket.files.has("mcp-generations/gen-ready/audio.mp3")).toBe(false);
    const row = fixture.sqlite.prepare("SELECT id FROM mcp_generations WHERE id = 'gen-ready'").get();
    expect(row).toBeUndefined();
  });
});
