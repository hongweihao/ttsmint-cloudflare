import type { Env } from "../env";
import { verifyDownloadCapability, type DownloadFileKind } from "./signing";
import { AUDIO_MIME, SUBTITLE_MIME } from "./storage";

const NOT_FOUND = new Response(null, { status: 404, headers: { "cache-control": "no-store" } });

interface GenerationDownloadRow {
  id: string;
  user_id: string;
  credential_kind: "api_key" | "oauth";
  credential_id: string;
  status: string;
  audio_key: string | null;
  subtitle_key: string | null;
  mime: string;
  size: number | null;
  expires_at: number;
}

function methodError(): Response {
  return new Response(null, { status: 405, headers: { Allow: "GET, HEAD", "cache-control": "no-store" } });
}

function rangeFor(value: string | null, size: number): { start: number; end: number } | null | "invalid" {
  if (!value) return null;
  if (!/^bytes=\d*-\d*$/.test(value.trim())) return "invalid";
  const expression = value.trim().slice("bytes=".length);
  const [startText, endText] = expression.split("-");
  if (size <= 0) return "invalid";
  let start: number;
  let end: number;
  if (!startText) {
    const suffix = Number(endText);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return "invalid";
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(startText);
    end = endText ? Number(endText) : size - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start || start >= size) return "invalid";
    end = Math.min(end, size - 1);
  }
  return { start, end };
}

function commonHeaders(contentType: string, filename: string, size: number, inline = false): Headers {
  return new Headers({
    "content-type": contentType,
    "content-disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
    "content-length": String(size),
    "cache-control": "private, no-store",
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
    "accept-ranges": "bytes",
  });
}

async function activeCredential(env: Env, row: GenerationDownloadRow): Promise<boolean> {
  if (!env.AUTH_DB) return false;
  try {
    if (row.credential_kind === "api_key") {
      const key = await env.AUTH_DB.prepare(
        `SELECT k.id FROM mcp_api_keys k JOIN users u ON u.id = k.user_id
         WHERE k.id = ? AND k.user_id = ? AND k.revoked_at IS NULL AND u.status = 'active'`,
      ).bind(row.credential_id, row.user_id).first<{ id: string }>();
      return Boolean(key);
    }
    const grant = await env.AUTH_DB.prepare(
      `SELECT g.id FROM oauth_grants g
       JOIN oauth_clients c ON c.id = g.client_id
       JOIN users u ON u.id = g.user_id
       WHERE g.id = ? AND g.user_id = ? AND g.revoked_at IS NULL
         AND c.revoked_at IS NULL AND u.status = 'active'`,
    ).bind(row.credential_id, row.user_id).first<{ id: string }>();
    return Boolean(grant);
  } catch {
    return false;
  }
}

function decodePath(pathname: string): { generationId: string; fileKind: DownloadFileKind } | null {
  const match = /^\/mcp\/files\/([^/]+)\/(audio|subtitle)$/.exec(pathname);
  if (!match) return null;
  let generationId: string;
  try { generationId = decodeURIComponent(match[1]); } catch { return null; }
  if (!/^[A-Za-z0-9_-]{1,160}$/.test(generationId)) return null;
  return { generationId, fileKind: match[2] as DownloadFileKind };
}

/** Private R2 download endpoint; invalid or revoked capabilities return 404, expired return 410. */
export async function handleMcpFilesRequest(request: Request, env: Env): Promise<Response | null> {
  const target = decodePath(new URL(request.url).pathname);
  if (!target) return new URL(request.url).pathname.startsWith("/mcp/files/") ? NOT_FOUND : null;
  if (request.method !== "GET" && request.method !== "HEAD") return methodError();
  if (!env.AUTH_DB || !env.MCP_OUTPUTS || !env.MCP_DOWNLOAD_SIGNING_KEYS) return NOT_FOUND;
  const url = new URL(request.url);
  const playback = url.searchParams.getAll("play");
  if (playback.length > 1 || playback.length === 1 && (playback[0] !== "1" || target.fileKind !== "audio")) return NOT_FOUND;
  const inline = playback.length === 1;
  const caps = url.searchParams.getAll("cap");
  if (caps.length !== 1) return NOT_FOUND;
  let verified;
  try {
    verified = await verifyDownloadCapability(caps[0], target, env);
  } catch {
    verified = null;
  }
  if (!verified) return NOT_FOUND;
  if (verified.expired) return new Response(null, { status: 410, headers: { "cache-control": "no-store" } });

  let row: GenerationDownloadRow | null;
  try {
    row = await env.AUTH_DB.prepare(
      `SELECT id, user_id, credential_kind, credential_id, status,
         audio_key, subtitle_key, mime, size, expires_at
       FROM mcp_generations WHERE id = ? AND reservation_id IS NULL`,
    ).bind(target.generationId).first<GenerationDownloadRow>();
    if (!row || row.status !== "ready" || verified.capability.credentialId !== row.credential_id) return NOT_FOUND;
  } catch {
    return new Response(null, { status: 503, headers: { "cache-control": "no-store" } });
  }
  if (row.expires_at <= Math.floor(Date.now() / 1000)) return new Response(null, { status: 410, headers: { "cache-control": "no-store" } });
  if (!await activeCredential(env, row)) return NOT_FOUND;

  const key = target.fileKind === "audio" ? row.audio_key : row.subtitle_key;
  if (!key || (target.fileKind === "audio" && !key.endsWith("/audio.mp3")) || (target.fileKind === "subtitle" && !key.match(/\/subtitle\.(?:srt|vtt)$/))) return NOT_FOUND;
  let object: R2Object | null;
  try { object = await env.MCP_OUTPUTS.head(key); } catch { return new Response(null, { status: 503, headers: { "cache-control": "no-store" } }); }
  if (!object) return NOT_FOUND;
  const size = Number(object.size);
  if (!Number.isSafeInteger(size) || size < 0) return new Response(null, { status: 503, headers: { "cache-control": "no-store" } });
  const filename = target.fileKind === "audio" ? `ttsmint-${row.id}.mp3` : `ttsmint-${row.id}.${key.endsWith(".vtt") ? "vtt" : "srt"}`;
  const contentType = target.fileKind === "audio" ? row.mime || AUDIO_MIME : key.endsWith(".vtt") ? SUBTITLE_MIME.vtt : SUBTITLE_MIME.srt;
  const requestedRange = rangeFor(request.headers.get("Range"), size);
  if (requestedRange === "invalid") {
    const headers = commonHeaders(contentType, filename, 0, inline);
    headers.set("content-range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  const headers = commonHeaders(contentType, filename, requestedRange ? requestedRange.end - requestedRange.start + 1 : size, inline);
  let status = 200;
  if (requestedRange) {
    status = 206;
    headers.set("content-range", `bytes ${requestedRange.start}-${requestedRange.end}/${size}`);
  }
  if (object.etag) headers.set("etag", object.etag);
  if (request.method === "HEAD") return new Response(null, { status, headers });
  try {
    const body = await env.MCP_OUTPUTS.get(key, requestedRange ? { range: { offset: requestedRange.start, length: requestedRange.end - requestedRange.start + 1 } } : undefined);
    if (!body) return NOT_FOUND;
    return new Response(body.body, { status, headers });
  } catch {
    return new Response(null, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
