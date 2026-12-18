import { validBase64UrlToken } from "./crypto";

export const SESSION_COOKIE = "__Host-ttsmint_session";
export const OAUTH_NONCE_COOKIE = "__Host-ttsmint_oauth_nonce";
export const OAUTH_STATE_COOKIE = "__Host-ttsmint_oauth_state";
export const OAUTH_RETURN_COOKIE = "__Host-ttsmint_oauth_return";
export const SESSION_MAX_AGE = 30 * 24 * 60 * 60;
export const NONCE_MAX_AGE = 5 * 60;

const COOKIE_NAME_RE = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

export function parseCookies(header: string | null): ReadonlyMap<string, string> {
  const values = new Map<string, string>();
  if (!header || header.length > 8192) return values;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator <= 0) continue;
    const name = part.slice(0, separator).trim();
    if (!COOKIE_NAME_RE.test(name)) continue;
    const raw = part.slice(separator + 1).trim();
    if (!raw || raw.length > 4096) continue;
    let value = raw;
    try {
      value = decodeURIComponent(raw);
    } catch {
      continue;
    }
    values.set(name, value);
  }
  return values;
}

export function getCookie(request: Request, name: string): string | null {
  return parseCookies(request.headers.get("Cookie")).get(name) ?? null;
}

export function getSessionCookie(request: Request): string | null {
  const value = getCookie(request, SESSION_COOKIE);
  return value && validBase64UrlToken(value) ? value : value;
}

export function getNonceCookie(request: Request): string | null {
  return getCookie(request, OAUTH_NONCE_COOKIE);
}

export function getOAuthStateCookie(request: Request): string | null {
  return getCookie(request, OAUTH_STATE_COOKIE);
}

export function getOAuthReturnCookie(request: Request): string | null {
  return getCookie(request, OAUTH_RETURN_COOKIE);
}

export function serializeCookie(name: string, value: string, maxAge: number): string {
  if (!COOKIE_NAME_RE.test(name) || /[\r\n;]/.test(value)) throw new Error("invalid cookie");
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.max(0, Math.floor(maxAge))}`;
}

export function sessionCookie(value: string): string {
  if (!validBase64UrlToken(value)) throw new Error("invalid session token");
  return serializeCookie(SESSION_COOKIE, value, SESSION_MAX_AGE);
}

export function nonceCookie(value: string): string {
  if (!validBase64UrlToken(value)) throw new Error("invalid nonce");
  return serializeCookie(OAUTH_NONCE_COOKIE, value, NONCE_MAX_AGE);
}

export function oauthStateCookie(value: string): string {
  if (!validBase64UrlToken(value)) throw new Error("invalid OAuth state");
  return serializeCookie(OAUTH_STATE_COOKIE, value, NONCE_MAX_AGE);
}

export function oauthReturnCookie(value: string): string {
  if (!value.startsWith("/") || value.startsWith("//") || value.length > 2_048) {
    throw new Error("invalid OAuth return path");
  }
  return serializeCookie(OAUTH_RETURN_COOKIE, value, NONCE_MAX_AGE);
}

export function clearCookie(name: string): string {
  return `${name}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}

export function clearSessionCookie(): string {
  return clearCookie(SESSION_COOKIE);
}

export function clearNonceCookie(): string {
  return clearCookie(OAUTH_NONCE_COOKIE);
}

export function clearOAuthStateCookie(): string {
  return clearCookie(OAUTH_STATE_COOKIE);
}

export function clearOAuthReturnCookie(): string {
  return clearCookie(OAUTH_RETURN_COOKIE);
}
