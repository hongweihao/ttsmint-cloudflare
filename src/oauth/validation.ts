import { bytesToBase64Url, timingSafeEqual } from "../auth/crypto";
import { OAUTH_SCOPES, type OAuthScope, OAuthError } from "./types";

const OAUTH_SCOPE_SET = new Set<string>(OAUTH_SCOPES);
const UNRESERVED = /^[A-Za-z0-9\-._~]+$/;

/** 验证 scope，拒绝重复或未知权限。 */
export function parseScopes(value: string): string[] {
  if (typeof value !== "string" || value.length === 0 || value.length > 512 || /[^\x21-\x7e ]/.test(value)) {
    throw new OAuthError("invalid_scope", "Invalid requested scope.");
  }
  const scopes = value.split(" ");
  if (scopes.length === 0 || scopes.some((scope) => !scope || !OAUTH_SCOPE_SET.has(scope))) {
    throw new OAuthError("invalid_scope", "Invalid requested scope.");
  }
  const unique = new Set(scopes);
  if (unique.size !== scopes.length) throw new OAuthError("invalid_scope", "Requested scopes must not repeat.");
  return scopes;
}

export function scopesToString(scopes: readonly string[]): string {
  return scopes.join(" ");
}

/** 登记仅接受 ChatGPT 回调格式，保留原字符串用于后续逐字节比较。 */
export function authorizeRedirectUri(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048 || /[\u0000-\u0020\u007f\\?#]/.test(value) || !/^https:\/\/chatgpt\.com(?::443)?\//i.test(value)) {
    return false;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (
    url.protocol !== "https:" ||
    url.hostname !== "chatgpt.com" ||
    (url.port !== "" && url.port !== "443") ||
    url.username !== "" ||
    url.password !== "" ||
    url.search !== "" ||
    url.hash !== "" ||
    url.pathname.includes("%")
  ) {
    return false;
  }
  return url.pathname === "/connector_platform_oauth_redirect" || /^\/connector\/oauth\/[^/]+$/.test(url.pathname);
}

export function validateCodeVerifier(value: unknown): value is string {
  return typeof value === "string" && value.length >= 43 && value.length <= 128 && UNRESERVED.test(value);
}

export function validateCodeChallenge(value: unknown): value is string {
  return typeof value === "string" && value.length === 43 && /^[A-Za-z0-9_-]+$/.test(value);
}

export async function verifyPkce(verifier: string, challenge: string): Promise<boolean> {
  if (!validateCodeVerifier(verifier) || !validateCodeChallenge(challenge)) return false;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return timingSafeEqual(bytesToBase64Url(new Uint8Array(digest)), challenge);
}

export function expectedResource(origin: string): string {
  return `${origin.replace(/\/$/, "")}/mcp`;
}

export function validateResource(value: unknown, expected: string): value is string {
  return typeof value === "string" && value === expected && value.length <= 2048;
}

export function validateState(value: unknown): value is string {
  return typeof value === "string" && value.length >= 1 && value.length <= 2048 && !/[\u0000-\u001f\u007f]/.test(value);
}

export function validateOpaqueId(value: unknown, max = 128): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= max && /^[A-Za-z0-9_-]+$/.test(value);
}

export function hasScope(scopes: readonly string[], required: OAuthScope): boolean {
  return scopes.includes(required);
}
