import type { Env } from "../env";
import { resolveCatalogVoice, UnknownVoiceError } from "../voice-catalog/resolver";
import { allowLazyPreview, recordPreviewFailure } from "./limits";
import { getOrCreatePreview } from "./service";

const routePattern = /^\/v1\/voice-previews\/(v_[a-z0-9]{8})\/r(\d+)\.mp3$/;
function error(code: string, message: string, status: number): Response { return new Response(JSON.stringify({ error: { code, message } }), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } }); }

export async function handleVoicePreview(request: Request, env: Env): Promise<Response | null> {
  const pathname = new URL(request.url).pathname;
  const match = routePattern.exec(pathname);
  if (!match) return pathname.startsWith("/v1/voice-previews/") ? error("PREVIEW_NOT_FOUND", "Preview is unavailable", 404) : null;
  if (request.method !== "GET" && request.method !== "HEAD") return error("METHOD_NOT_ALLOWED", "GET or HEAD is required", 405);
  try {
    const voice = resolveCatalogVoice(match[1], { legacySunsetAt: env.LEGACY_VOICE_SUNSET_AT });
    if (!voice.previewEligible || voice.revision !== Number(match[2])) return error("PREVIEW_NOT_FOUND", "Preview is unavailable", 404);
    // Read R2 first. Lazy generation remains independently controllable.
    if (!env.VOICE_PREVIEWS) return error("PREVIEW_UNAVAILABLE", "Preview storage is not configured", 503);
    const objectKey = `voice-previews/${voice.id}/r${voice.revision}.mp3`;
    const stored = await env.VOICE_PREVIEWS.get(objectKey);
    let audio: Uint8Array | null = stored ? new Uint8Array(await stored.arrayBuffer()) : null;
    if (!audio) {
      if (env.VOICE_PREVIEW_LAZY_ENABLED !== "true") return error("PREVIEW_NOT_READY", "Preview is being prepared", 503);
      const address = request.headers.get("CF-Connecting-IP") || "";
      if (!await allowLazyPreview(env, voice.id, address)) return error("PREVIEW_RATE_LIMITED", "Please try again shortly", 429);
      try { audio = (await getOrCreatePreview(env, voice)).bytes; }
      catch (cause) { await recordPreviewFailure(env, voice.id, address).catch(() => undefined); throw cause; }
    }
    const etag = `\"preview-${voice.id}-r${voice.revision}\"`;
    const headers = new Headers({ "content-type": "audio/mpeg", "cache-control": "public, max-age=31536000, immutable", etag, "x-content-type-options": "nosniff", "accept-ranges": "bytes" });
    if (request.headers.get("If-None-Match") === etag) return new Response(null, { status: 304, headers });
    return new Response(request.method === "HEAD" ? null : audio.slice().buffer, { headers });
  } catch (cause) {
    if (cause instanceof UnknownVoiceError) return error("PREVIEW_NOT_FOUND", "Preview is unavailable", 404);
    return error("PREVIEW_UNAVAILABLE", "Preview is temporarily unavailable", 503);
  }
}
