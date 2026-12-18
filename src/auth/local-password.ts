import { base64UrlToBytes, bytesToBase64Url, randomToken, timingSafeEqual, validBase64UrlToken } from "./crypto";

const ITERATIONS = 600_000;
const encoder = new TextEncoder();
const DUMMY_SALT = "AAAAAAAAAAAAAAAAAAAAAA";
const DUMMY_HASH = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

export function normalizeUsername(value: unknown): string | null {
  const username = typeof value === "string" ? value.trim().toLowerCase() : "";
  return /^[a-z0-9][a-z0-9_.-]{2,31}$/u.test(username) ? username : null;
}

export function validPassword(value: unknown): value is string {
  return typeof value === "string" && value.length <= 512
    && [...value].length >= 12 && encoder.encode(value).byteLength <= 512;
}

function pepperBytes(pepper: string): Uint8Array {
  return validBase64UrlToken(pepper) ? base64UrlToBytes(pepper) : encoder.encode(pepper);
}

async function derive(password: string, salt: string, pepper: string): Promise<string> {
  const secret = await crypto.subtle.importKey("raw", pepperBytes(pepper).slice().buffer,
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const input = await crypto.subtle.sign("HMAC", secret, encoder.encode(`local-password\0${password}`));
  const key = await crypto.subtle.importKey("raw", input, "PBKDF2", false, ["deriveBits"]);
  const hash = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256",
    iterations: ITERATIONS, salt: base64UrlToBytes(salt).slice().buffer }, key, 256);
  return bytesToBase64Url(new Uint8Array(hash));
}

export async function hashLocalPassword(password: string, pepper: string): Promise<string> {
  const salt = randomToken(16);
  return `pbkdf2-sha256:${ITERATIONS}:${salt}:${await derive(password, salt, pepper)}`;
}

export async function verifyLocalPassword(password: string, stored: string | undefined, pepper: string): Promise<boolean> {
  const match = /^pbkdf2-sha256:600000:([a-zA-Z0-9_-]{22}):([a-zA-Z0-9_-]{43})$/u.exec(stored ?? "");
  const matches = timingSafeEqual(await derive(password, match?.[1] ?? DUMMY_SALT, pepper), match?.[2] ?? DUMMY_HASH);
  return Boolean(match) && matches;
}
