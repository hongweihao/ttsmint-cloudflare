import { speechChunks } from "../speech/synthesis";
import type { Env } from "../env";
import { resolveVoice } from "../voice-catalog/resolver";
import type { PrivateVoiceRecord } from "../voice-catalog/types";
import { sampleForLanguage } from "../voice-catalog/samples";

const MAX_BYTES = 2 * 1024 * 1024;
const SYNTHESIS_TIMEOUT_MS = 8_000;
const inflight = new Map<string, Promise<Uint8Array>>();

export function sanitizePreviewAudio(bytes: Uint8Array): Uint8Array {
  let clean = bytes;
  if (bytes.length >= 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    const size = ((bytes[6] & 0x7f) << 21) | ((bytes[7] & 0x7f) << 14) | ((bytes[8] & 0x7f) << 7) | (bytes[9] & 0x7f);
    const payloadStart = 10 + size;
    if (payloadStart > bytes.length) throw new Error("Preview ID3 metadata exceeds response size");
    clean = bytes.slice(payloadStart);
  }
  if (!validMpeg(clean)) throw new Error("Preview synthesis did not return MPEG audio");
  return clean;
}
function validMpeg(bytes: Uint8Array): boolean { return bytes.length > 4 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0; }

export async function collectPreviewBytes(stream: AsyncIterable<{ type: string; data?: Uint8Array }>, timeoutMs = SYNTHESIS_TIMEOUT_MS): Promise<Uint8Array> {
  const chunks: Uint8Array[] = []; let length = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Preview synthesis timed out")), timeoutMs); });
  const collect = (async () => { for await (const chunk of stream) {
    if (chunk.type !== "audio") continue;
    if (!chunk.data) continue;
    length += chunk.data.length;
    if (length > MAX_BYTES) throw new Error("Preview response exceeded size limit");
    chunks.push(chunk.data);
  } const combined = new Uint8Array(length); let offset = 0; for (const chunk of chunks) { combined.set(chunk, offset); offset += chunk.length; } return combined; })();
  try { return await Promise.race([collect, timeout]); } finally { if (timer) clearTimeout(timer); }
}

export async function createFixedPreview(voice: PrivateVoiceRecord): Promise<Uint8Array> {
  const sample = sampleForLanguage(voice.languages[0]);
  if (!sample) throw new Error("Preview sample is unavailable");
  const stream = speechChunks({ input: sample, voice: resolveVoice(voice.id), rate: "+0%", pitch: "+0Hz", volume: "+0%" });
  return sanitizePreviewAudio(await collectPreviewBytes(stream));
}

export async function getOrCreatePreview(env: Env, voice: PrivateVoiceRecord): Promise<{ bytes: Uint8Array; hit: boolean }> {
  if (!env.VOICE_PREVIEWS) throw new Error("Preview storage is unavailable");
  const key = `voice-previews/${voice.id}/r${voice.revision}.mp3`;
  const existing = await env.VOICE_PREVIEWS.get(key);
  if (existing) return { bytes: new Uint8Array(await existing.arrayBuffer()), hit: true };
  const pending = inflight.get(key) || createFixedPreview(voice);
  inflight.set(key, pending);
  try {
    const bytes = await pending;
    // Another isolate may have won the race. Both writes are identical fixed samples.
    await env.VOICE_PREVIEWS.put(key, bytes, { httpMetadata: { contentType: "audio/mpeg", cacheControl: "public, max-age=31536000, immutable" }, customMetadata: { revision: String(voice.revision), voiceId: voice.id } });
    return { bytes, hit: false };
  } finally { inflight.delete(key); }
}
