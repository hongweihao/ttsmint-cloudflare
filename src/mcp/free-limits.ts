import type { Env } from "../env";
import { collectSpeech } from "../speech/synthesis";
import type { SubtitleFormat } from "../validate";

export const MCP_MAX_INPUT_CHARACTERS = 5_000;
const DAY = 86_400;
const LEASE_SECONDS = 60;
const SYNTHESIS_TIMEOUT_MS = 30_000;
const MAX_AUDIO_BYTES = 2 * 1024 * 1024;

export class McpFreeError extends Error {
  constructor(readonly code: string, message: string, readonly retryAfterSeconds?: number) {
    super(message);
  }

  toolResult() {
    return { isError: true, content: [{ type: "text" as const, text: JSON.stringify({
      code: this.code, message: this.message,
      ...(this.retryAfterSeconds === undefined ? {} : { retry_after_seconds: this.retryAfterSeconds }),
    }) }] };
  }
}

function configuredLimit(value: string | undefined, fallback: number, maximum: number): number {
  if (value === undefined) return fallback;
  if (!/^[1-9][0-9]*$/u.test(value) || Number(value) > maximum) {
    throw new McpFreeError("QUOTA_UNAVAILABLE", "The instance's free quota is not configured correctly.");
  }
  return Number(value);
}

export function freeInputLimit(env: Env): number {
  return configuredLimit(env.MCP_FREE_MAX_INPUT_CHARACTERS, 2_000, MCP_MAX_INPUT_CHARACTERS);
}

export interface FreeMcpSlot {
  release(): Promise<void>;
}

/** 内联与下载共用同一组账号、实例配额和并发租约。 */
export async function acquireFreeMcpSlot(env: Env, userId: string, input: string): Promise<FreeMcpSlot> {
  const characters = Array.from(input).length;
  const inputLimit = freeInputLimit(env);
  if (characters < 1 || characters > inputLimit) {
    throw new McpFreeError("TEXT_TOO_LONG", `Input must contain 1 to ${inputLimit} Unicode characters.`);
  }
  const userRequests = configuredLimit(env.MCP_FREE_DAILY_REQUESTS_PER_USER, 20, 1000);
  const userCharacters = configuredLimit(env.MCP_FREE_DAILY_CHARACTERS_PER_USER, 10_000, 1_000_000);
  const totalRequests = configuredLimit(env.MCP_FREE_DAILY_REQUESTS, 100, 1000);
  const concurrency = configuredLimit(env.MCP_FREE_CONCURRENCY, 2, 10);
  if (characters > userCharacters) {
    throw new McpFreeError("TEXT_TOO_LONG", `Input exceeds the account's daily budget of ${userCharacters} Unicode characters.`);
  }
  const db = env.AUTH_DB;
  if (!db) throw new McpFreeError("QUOTA_UNAVAILABLE", "The instance's free quota is temporarily unavailable.");

  const id = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1000);
  const dayStart = now - now % DAY;
  try {
    // 在同一条写语句中判断和占用额度，避免不同 Worker 同时通过检查。
    const inserted = await db.prepare(`INSERT INTO mcp_free_attempts
      (id, user_id, started_at, characters, lease_expires_at)
      SELECT ?, ?, ?, ?, ?
      WHERE (SELECT COUNT(*) FROM mcp_free_attempts WHERE user_id = ? AND started_at >= ?) < ?
        AND (SELECT COALESCE(SUM(characters), 0) FROM mcp_free_attempts WHERE user_id = ? AND started_at >= ?) + ? <= ?
        AND (SELECT COUNT(*) FROM mcp_free_attempts WHERE started_at >= ?) < ?
        AND NOT EXISTS (SELECT 1 FROM mcp_free_attempts WHERE user_id = ? AND released_at IS NULL AND lease_expires_at > ?)
        AND (SELECT COUNT(*) FROM mcp_free_attempts WHERE released_at IS NULL AND lease_expires_at > ?) < ?`)
      .bind(id, userId, now, characters, now + LEASE_SECONDS, userId, dayStart, userRequests,
        userId, dayStart, characters, userCharacters, dayStart, totalRequests, userId, now, now, concurrency).run();
    if (inserted.meta.changes > 0) return { async release() {
      try {
        await db.prepare("UPDATE mcp_free_attempts SET released_at = ? WHERE id = ? AND released_at IS NULL")
          .bind(Math.floor(Date.now() / 1000), id).run();
      } catch { console.error(JSON.stringify({ event: "mcp_quota_release_failed" })); }
    } };

    const usage = await db.prepare(`SELECT COUNT(*) AS requests,
      COUNT(CASE WHEN user_id = ? THEN 1 END) AS user_requests,
      COALESCE(SUM(CASE WHEN user_id = ? THEN characters ELSE 0 END), 0) AS user_characters
      FROM mcp_free_attempts WHERE started_at >= ?`).bind(userId, userId, dayStart)
      .first<{ requests: number; user_requests: number; user_characters: number }>();
    if (usage && (usage.requests >= totalRequests || usage.user_requests >= userRequests || usage.user_characters + characters > userCharacters)) {
      const remaining = Math.max(0, userCharacters - usage.user_characters);
      const message = usage.requests < totalRequests && usage.user_requests < userRequests && remaining > 0
        ? `This request exceeds the remaining daily character budget (${remaining}). Shorten the input or wait until 00:00 UTC.`
        : "Daily free quota reached. Try again after 00:00 UTC.";
      throw new McpFreeError("FREE_QUOTA_EXHAUSTED", message, dayStart + DAY - now);
    }
    throw new McpFreeError("FREE_QUOTA_BUSY", "The instance or account is already generating speech. Try again shortly.", 5);
  } catch (error) {
    if (error instanceof McpFreeError) throw error;
    throw new McpFreeError("QUOTA_UNAVAILABLE", "The instance's free quota is temporarily unavailable.");
  }
}

export async function collectFreeMcpSpeech(speech: Parameters<typeof collectSpeech>[0], subtitleFormat?: SubtitleFormat) {
  const signal = AbortSignal.timeout(SYNTHESIS_TIMEOUT_MS);
  const media = await collectSpeech(speech, {
    subtitleFormat, signal, requireTurnEnd: true, stopOnAccessDenial: true,
    maxAudioBytes: MAX_AUDIO_BYTES, maxBoundaries: 5_000, maxBoundaryTextLength: MCP_MAX_INPUT_CHARACTERS,
  });
  if (!media.audio.byteLength) throw new Error("NO_AUDIO");
  return media;
}

export async function cleanupFreeMcpAttempts(db: D1Database, now: number): Promise<void> {
  await db.prepare("DELETE FROM mcp_free_attempts WHERE started_at < ?").bind(now - DAY).run();
}
