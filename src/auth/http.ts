import type { Env } from "../env";
import { clearSessionCookie } from "./cookies";
import { AuthError, type AuthUser } from "./types";

export const WEB_CLIENT_HEADER = "X-TTSMint-Client";
export const WEB_CLIENT_VALUE = "web";
export const MAX_AUTH_BODY_BYTES = 32 * 1024;

export function jsonResponse(body: unknown, status = 200, headers?: HeadersInit): Response {
  const output = new Headers(headers);
  output.set("content-type", "application/json; charset=utf-8");
  output.set("cache-control", "no-store");
  output.set("x-content-type-options", "nosniff");
  return new Response(JSON.stringify(body), { status, headers: output });
}

export function jsonError(code: string, message: string, status: number, headers?: HeadersInit): Response {
  return jsonResponse({ error: { code, message } }, status, headers);
}

export function appendCookie(response: Response, value: string): Response {
  const headers = new Headers(response.headers);
  headers.append("Set-Cookie", value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export function appendAuthCookies(response: Response, cookies: string[]): Response {
  let result = response;
  for (const cookie of cookies) result = appendCookie(result, cookie);
  return result;
}

export function clearAuthCookies(response: Response, options: { session?: boolean } = {}): Response {
  const cookies: string[] = [];
  if (options.session) cookies.push(clearSessionCookie());
  return appendAuthCookies(response, cookies);
}

export function publicUser(user: AuthUser): Record<string, unknown> {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
  };
}

export function getPublicOrigin(request: Request, env: Env): string {
  const configured = env.PUBLIC_ORIGIN?.trim();
  return configured ? configured.replace(/\/$/, "") : new URL(request.url).origin;
}

export function hasWebClientHeader(request: Request): boolean {
  return request.headers.get(WEB_CLIENT_HEADER) === WEB_CLIENT_VALUE;
}

export function originMatches(request: Request, env: Env): boolean {
  return request.headers.get("Origin") === getPublicOrigin(request, env);
}

export function requireWebRequest(request: Request, env: Env, requireOrigin = false): Response | null {
  if (!hasWebClientHeader(request)) return jsonError("AUTH_REQUEST_INVALID", "Web client header is required", 403);
  if (requireOrigin && !originMatches(request, env)) {
    return jsonError("AUTH_REQUEST_INVALID", "Request origin is not allowed", 403);
  }
  return null;
}

export async function readJsonBody(
  request: Request,
  invalid: { code: string; message: string } = { code: "INVALID_PARAM", message: "Request body must be a JSON object" },
): Promise<Record<string, unknown>> {
  const contentLength = request.headers.get("Content-Length");
  if (contentLength && (!/^\d+$/.test(contentLength) || Number(contentLength) > MAX_AUTH_BODY_BYTES)) {
    throw new AuthError("PAYLOAD_TOO_LARGE", "Request body is too large", 413);
  }
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_AUTH_BODY_BYTES) throw new AuthError("PAYLOAD_TOO_LARGE", "Request body is too large", 413);
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder().decode(body));
  } catch {
    throw new AuthError(invalid.code, invalid.message, 400);
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AuthError(invalid.code, invalid.message, 400);
  }
  return value as Record<string, unknown>;
}

export function responseForError(error: unknown): Response {
  if (error instanceof AuthError) return jsonError(error.code, error.message, error.status);
  return jsonError("AUTH_UNAVAILABLE", "Authentication is temporarily unavailable", 503);
}
