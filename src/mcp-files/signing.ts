import type { Env } from "../env";
import { validSecretString } from "../auth/crypto";

export type DownloadFileKind = "audio" | "subtitle";

export interface DownloadCapability {
  v: 1;
  generationId: string;
  fileKind: DownloadFileKind;
  expiresAt: number;
  credentialId: string;
  keyId: string;
}

export interface SigningConfig {
  activeKeyId: string;
  keys: Record<string, Uint8Array>;
}

export interface VerifiedDownloadCapability {
  capability: DownloadCapability;
  valid: boolean;
  expired: boolean;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlDecode(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(value)) throw new Error("INVALID_BASE64URL");
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function parseSigningConfig(source: string | undefined): SigningConfig {
  if (!source) throw new Error("DOWNLOAD_SIGNING_KEYS_MISSING");
  const trimmed = source.trim();
  if (!trimmed) throw new Error("DOWNLOAD_SIGNING_KEYS_MISSING");
  if (!trimmed.startsWith("{")) {
    if (!validSecretString(trimmed)) throw new Error("DOWNLOAD_SIGNING_KEYS_INVALID");
    const keys = Object.create(null) as Record<string, Uint8Array>;
    keys.default = new TextEncoder().encode(trimmed);
    return { activeKeyId: "default", keys };
  }
  let value: unknown;
  try { value = JSON.parse(trimmed); } catch { throw new Error("DOWNLOAD_SIGNING_KEYS_INVALID"); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("DOWNLOAD_SIGNING_KEYS_INVALID");
  const raw = value as Record<string, unknown>;
  const activeKeyId = raw.activeKeyId;
  const keysRaw = raw.keys;
  if (typeof activeKeyId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(activeKeyId)
    || !keysRaw || typeof keysRaw !== "object" || Array.isArray(keysRaw)) throw new Error("DOWNLOAD_SIGNING_KEYS_INVALID");
  const keys = Object.create(null) as Record<string, Uint8Array>;
  for (const [id, secret] of Object.entries(keysRaw as Record<string, unknown>)) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || typeof secret !== "string" || !isStrongBase64UrlSecret(secret)) {
      throw new Error("DOWNLOAD_SIGNING_KEYS_INVALID");
    }
    keys[id] = base64UrlDecode(secret);
  }
  if (!Object.prototype.hasOwnProperty.call(keys, activeKeyId)) throw new Error("DOWNLOAD_SIGNING_KEYS_INVALID");
  return { activeKeyId, keys };
}

function configSource(envOrSource: Pick<Env, "MCP_DOWNLOAD_SIGNING_KEYS"> | string): string | undefined {
  return typeof envOrSource === "string" ? envOrSource : envOrSource.MCP_DOWNLOAD_SIGNING_KEYS;
}

function isStrongBase64UrlSecret(secret: string): boolean {
  if (secret.length < 43 || secret.length > 4096 || !/^[A-Za-z0-9_-]+$/.test(secret)) return false;
  try { return base64UrlDecode(secret).length >= 32; } catch { return false; }
}

async function signHmac(raw: Uint8Array, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", raw.slice().buffer, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const encoded = new TextEncoder().encode(data);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoded.buffer as ArrayBuffer));
}

async function verifyHmac(raw: Uint8Array, data: string, signature: Uint8Array): Promise<boolean> {
  const key = await crypto.subtle.importKey("raw", raw.slice().buffer, { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("HMAC", key, signature.buffer as ArrayBuffer, new TextEncoder().encode(data).buffer as ArrayBuffer);
}

function validateCapability(capability: Omit<DownloadCapability, "keyId"> & Partial<Pick<DownloadCapability, "keyId">>): void {
  if (capability.v !== 1 || typeof capability.generationId !== "string" || !/^[A-Za-z0-9_-]{1,160}$/.test(capability.generationId)
    || (capability.fileKind !== "audio" && capability.fileKind !== "subtitle")
    || !Number.isSafeInteger(capability.expiresAt) || capability.expiresAt <= 0
    || typeof capability.credentialId !== "string" || !/^[A-Za-z0-9_-]{1,200}$/.test(capability.credentialId)
    || (capability.keyId !== undefined && (typeof capability.keyId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(capability.keyId)))) {
    throw new Error("DOWNLOAD_CAPABILITY_INVALID");
  }
}

function payloadFor(capability: DownloadCapability): string {
  return base64UrlEncode(new TextEncoder().encode(JSON.stringify({
    v: capability.v,
    generationId: capability.generationId,
    fileKind: capability.fileKind,
    expiresAt: capability.expiresAt,
    credentialId: capability.credentialId,
    keyId: capability.keyId,
  })));
}

/** 创建持有即用的限时下载凭证；凭证不等同于 OAuth access token。 */
export async function signDownloadCapability(
  input: Omit<DownloadCapability, "keyId"> & Partial<Pick<DownloadCapability, "keyId">>,
  envOrSource: Pick<Env, "MCP_DOWNLOAD_SIGNING_KEYS"> | string,
): Promise<string> {
  validateCapability(input);
  const config = parseSigningConfig(configSource(envOrSource));
  const capability = { ...input, keyId: input.keyId || config.activeKeyId } as DownloadCapability;
  if (!Object.prototype.hasOwnProperty.call(config.keys, capability.keyId)) throw new Error("DOWNLOAD_SIGNING_KEY_UNKNOWN");
  const payload = payloadFor(capability);
  const signature = await signHmac(config.keys[capability.keyId], payload);
  return `${payload}.${base64UrlEncode(signature)}`;
}

function parseToken(token: string): { capability: DownloadCapability; payload: string; signature: Uint8Array } {
  if (typeof token !== "string" || token.length < 20 || token.length > 4096) throw new Error("DOWNLOAD_CAPABILITY_INVALID");
  const parts = token.split(".");
  if (parts.length !== 2) throw new Error("DOWNLOAD_CAPABILITY_INVALID");
  let capability: DownloadCapability;
  try { capability = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[0]))) as DownloadCapability; } catch { throw new Error("DOWNLOAD_CAPABILITY_INVALID"); }
  validateCapability(capability);
  let signature: Uint8Array;
  try { signature = base64UrlDecode(parts[1]); } catch { throw new Error("DOWNLOAD_CAPABILITY_INVALID"); }
  if (signature.length !== 32) throw new Error("DOWNLOAD_CAPABILITY_INVALID");
  return { capability, payload: parts[0], signature };
}

/** 验证签名和指定路径绑定；过期由返回值显式区分，便于端点返回 410。 */
export async function verifyDownloadCapability(
  token: string,
  expected: { generationId: string; fileKind: DownloadFileKind; credentialId?: string },
  envOrSource: Pick<Env, "MCP_DOWNLOAD_SIGNING_KEYS"> | string,
  now = Math.floor(Date.now() / 1000),
): Promise<VerifiedDownloadCapability | null> {
  let parsed: { capability: DownloadCapability; payload: string; signature: Uint8Array };
  try { parsed = parseToken(token); } catch { return null; }
  const { capability, payload, signature } = parsed;
  if (capability.generationId !== expected.generationId || capability.fileKind !== expected.fileKind
    || (expected.credentialId !== undefined && capability.credentialId !== expected.credentialId)) return null;
  const config = parseSigningConfig(configSource(envOrSource));
  const secret = Object.prototype.hasOwnProperty.call(config.keys, capability.keyId) ? config.keys[capability.keyId] : undefined;
  if (!secret || !await verifyHmac(secret, payload, signature)) return null;
  return { capability, valid: capability.expiresAt > now, expired: capability.expiresAt <= now };
}

export function downloadUrl(env: Pick<Env, "PUBLIC_ORIGIN">, generationId: string, fileKind: DownloadFileKind, capability: string): string {
  const origin = (env.PUBLIC_ORIGIN || "https://ttsmint.com").replace(/\/$/g, "");
  const path = `/mcp/files/${encodeURIComponent(generationId)}/${fileKind}`;
  return `${origin}${path}?cap=${encodeURIComponent(capability)}`;
}

export function signingConfigIsUsable(env: Pick<Env, "MCP_DOWNLOAD_SIGNING_KEYS">): boolean {
  try { parseSigningConfig(env.MCP_DOWNLOAD_SIGNING_KEYS); return true; } catch { return false; }
}
