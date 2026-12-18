const BASE64URL_RE = /^[A-Za-z0-9_-]*$/;

export function randomBytes(size = 32): Uint8Array {
  if (!Number.isInteger(size) || size <= 0 || size > 4096) {
    throw new RangeError("random byte length out of range");
  }
  const bytes = new Uint8Array(size);
  crypto.getRandomValues(bytes);
  return bytes;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function base64UrlToBytes(value: string): Uint8Array {
  if (!BASE64URL_RE.test(value) || value.length % 4 === 1) {
    throw new Error("invalid base64url");
  }
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function randomToken(size = 32): string {
  return bytesToBase64Url(randomBytes(size));
}

export async function sha256Hex(value: string | Uint8Array): Promise<string> {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  const digest = await crypto.subtle.digest("SHA-256", bytes.slice().buffer);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Constant-time comparison for equal-length byte strings. */
export function timingSafeEqual(left: string, right: string): boolean {
  let difference = left.length ^ right.length;
  const max = Math.max(left.length, right.length);
  for (let i = 0; i < max; i += 1) {
    difference |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0);
  }
  return difference === 0;
}

export function validBase64UrlToken(value: string, byteLength = 32): boolean {
  return BASE64URL_RE.test(value) && value.length === Math.ceil((byteLength * 8) / 6) && value.length % 4 !== 1;
}

/** Accepts password-manager or random strings of at least 32 characters with no whitespace or control characters. */
export function validSecretString(value: string, minLength = 32, maxLength = 4096): boolean {
  if (typeof value !== "string" || value.length > maxLength || [...value].length < minLength) return false;
  return !/[\s\u0000-\u001f\u007f-\u009f]/u.test(value);
}

export function utf8Bytes(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}
