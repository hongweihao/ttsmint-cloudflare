import type { Env } from "../env";
import { jsonResponse } from "../auth/http";
import { MAX_OAUTH_BODY_BYTES, OAuthError } from "./types";
import { oauthOrigin } from "./origin";

export function oauthErrorResponse(code: string, description: string, status = 400): Response {
  return jsonResponse({ error: code, error_description: description }, status, {
    "cache-control": "no-store",
    pragma: "no-cache",
    "referrer-policy": "no-referrer",
  });
}

export function oauthSuccessResponse(body: unknown, status = 200): Response {
  return jsonResponse(body, status, {
    "cache-control": "no-store",
    pragma: "no-cache",
    "referrer-policy": "no-referrer",
  });
}

export async function readFormBody(request: Request): Promise<URLSearchParams> {
  const type = request.headers.get("Content-Type")?.toLowerCase() || "";
  if (!type.startsWith("application/x-www-form-urlencoded")) {
    throw new OAuthError("invalid_request", "Request must use application/x-www-form-urlencoded.", 400);
  }
  const length = request.headers.get("Content-Length");
  if (length && (!/^\d+$/.test(length) || Number(length) > MAX_OAUTH_BODY_BYTES)) {
    throw new OAuthError("invalid_request", "Request body too large.", 413);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new OAuthError("invalid_request", "Request body is empty.", 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > MAX_OAUTH_BODY_BYTES) {
        await reader.cancel();
        throw new OAuthError("invalid_request", "Request body too large.", 413);
      }
      chunks.push(part.value);
    }
  } catch (error) {
    if (error instanceof OAuthError) throw error;
    throw new OAuthError("invalid_request", "Failed to read request body.", 400);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return new URLSearchParams(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new OAuthError("invalid_request", "Invalid request body format.", 400);
  }
}

/** 拒绝重复参数，避免静默选取不同值。 */
export function formParam(form: URLSearchParams, name: string, required = true): string | null {
  const values = form.getAll(name);
  if (values.length > 1 || (required && values.length !== 1)) {
    throw new OAuthError("invalid_request", "Duplicate or missing OAuth parameter.", 400);
  }
  return values[0] ?? null;
}

export function enabledOrigin(env: Env): string {
/** 所有端点复用固定 issuer，禁止从请求 Host 推断。 */
  return oauthOrigin(env);
}

export function requestOriginAllowed(request: Request, env: Env): boolean {
  const supplied = request.headers.get("Origin");
  if (!supplied) return true;
  try {
    return supplied === oauthOrigin(env);
  } catch {
    return false;
  }
}
