import type { Env } from "../env";

const DAILY_LIMIT = 12;
const FAILURE_TTL = 5 * 60;
async function digest(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
async function networkKey(env: Env, address: string): Promise<string> {
  // Never write a raw network identifier to KV. The configured pepper is mandatory for misses.
  if (!env.ANON_USAGE_PEPPER) throw new Error("Preview rate limiting is not configured");
  return digest(`${env.ANON_USAGE_PEPPER}:${address || "unknown"}`);
}
export async function allowLazyPreview(env: Env, voiceId: string, address: string, now = new Date()): Promise<boolean> {
  if (!env.TTS_KV) return false;
  const network = await networkKey(env, address); const day = now.toISOString().slice(0, 10);
  const base = `voice-preview:v2:${day}:${network}`;
  // A failure is per voice, but synthesis budget is per network/day across the catalog.
  if (await env.TTS_KV.get(`${base}:voice:${voiceId}:failure`)) return false;
  const used = Number(await env.TTS_KV.get(`${base}:count`) || "0");
  if (!Number.isSafeInteger(used) || used >= DAILY_LIMIT) return false;
  await env.TTS_KV.put(`${base}:count`, String(used + 1), { expirationTtl: 26 * 60 * 60 });
  return true;
}
export async function recordPreviewFailure(env: Env, voiceId: string, address: string, now = new Date()): Promise<void> {
  if (!env.TTS_KV) return;
  const network = await networkKey(env, address); const day = now.toISOString().slice(0, 10);
  await env.TTS_KV.put(`voice-preview:v2:${day}:${network}:voice:${voiceId}:failure`, "1", { expirationTtl: FAILURE_TTL });
}
