// Sec-MS-GEC v2 兼容算法移植自 rany2/edge-tts 7.3.x：
// https://github.com/rany2/edge-tts/commit/ba61d94442c18893f0c4d3c5ad253718b21ab93e
// Copyright (c) 2025- rany <rany@riseup.net>；按 LGPL-3.0-only 授权，完整文本见仓库根目录 LICENSE。
//
// The only operation is generating the `Sec-MS-GEC` token required by every
// request to Microsoft's endpoint, plus a random `muid` cookie and 403 clock
// skew correction.

import { TRUSTED_CLIENT_TOKEN } from "./constants";

// Seconds between 1601-01-01 (Windows epoch) and 1970-01-01 (Unix epoch).
const WIN_EPOCH = 11_644_473_600;
const SHA256_INITIAL = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
const SHA256_STATE = [0xfd9fbea2, 0x91243ce7, 0xbe499094, 0xcd2e1e0a, 0x6c006f49, 0x04bd35ab, 0xfeb0a7e4, 0x03effbd2];
const SHA256_SCHEDULE = [0xeb24bf9e, 0x1558691f, 0xa0c09ee2, 0x0cfa32ba, 0xa622ee8c, 0xd1dd9491, 0xc0dd25a0, 0xf9e70ab6, 0xf0c31573, 0x7058ce4e, 0x7188e606, 0x00e5ab33, 0xd258b060, 0x72766564];
const SHA256_ROUND_CONSTANTS = [
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2,
];
const SHA256_ADJUSTMENT = 0xc9dc06a7;
const SHA256_SIGMA0_ADJUSTMENT = 0x059c0b80;
const SHA256_SIGMA1_ADJUSTMENT = 0x000b92c0;
const CS64_COEFFICIENTS = [
  [0xe82e91b1,0xb32700d0],[0x44de24c6,0x88dff51d],[0x3beb65bc,0x29514038],[0xc89c5933,0xb328cbdf],
  [0x8d1ec211,0xd405b4d5],[0x314ef5d5,0x26e55f3c],[0xe92491b1,0x607801c6],[0xf0a5b9d5,0x82b2c1fb],
  [0x06064cf3,0xfa51a3da],[0xda79fa60,0x207cc464],[0xbed20560,0x3c3c74f3],[0x89f9c9f8,0xd2d14b61],
  [0x35fa38c6,0xbb04a2c1],[0xcb49e3c6,0xc5626167],
];
const CS64_FACTOR = 0x82893933;
const CS64_ADJUSTMENT0 = 0xf2f90b1a;
const CS64_ADJUSTMENT1 = 0x0b1a0000;

const u32 = (value: number): number => value >>> 0;
const imul = (a: number, b: number): number => Math.imul(a, b) >>> 0;
const rotateRight = (value: number, bits: number): number => (value >>> bits) | (value << (32 - bits));
const sigma0 = (value: number): number => rotateRight(value, 7) ^ rotateRight(value, 18) ^ (value >>> 3);
const sigma1 = (value: number): number => rotateRight(value, 17) ^ rotateRight(value, 19) ^ (value >>> 10);

function expandSchedule(words: number[], from: number): void {
  for (let i = from; i < 64; i++) words[i] = u32(sigma1(words[i - 2]) + words[i - 7] + sigma0(words[i - 15]) + words[i - 16]);
}

function sha256Rounds(state: number[], words: number[], firstRound = 0, firstRoundConstant?: number): number[] {
  let [a,b,c,d,e,f,g,h] = state;
  for (let i = firstRound; i < 64; i++) {
    const roundConstant = i === 14 && firstRoundConstant !== undefined ? firstRoundConstant : SHA256_ROUND_CONSTANTS[i];
    const choose = (e & f) ^ (~e & g);
    const majority = (a & b) ^ (a & c) ^ (b & c);
    const t1 = u32(h + (rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25)) + choose + roundConstant + words[i]);
    const t2 = u32((rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22)) + majority);
    [a,b,c,d,e,f,g,h] = [u32(t1 + t2),a,b,c,u32(d + t1),e,f,g];
  }
  return [a,b,c,d,e,f,g,h];
}

function sha256V2(data: Uint8Array): Uint8Array {
  if (data.length < 7) throw new Error("Sec-MS-GEC v2 input is too short");
  const words = new Array<number>(64).fill(0);
  words[14] = Number.parseInt(Array.from(data.subarray(0, 3), b => b.toString(16).padStart(2, "0")).join(""), 16);
  words[15] = Number.parseInt(Array.from(data.subarray(3, 7), b => b.toString(16).padStart(2, "0")).join(""), 16);
  for (let i = 16; i < 30; i++) {
    let value = SHA256_SCHEDULE[i - 16];
    if (i - 2 >= 14) value += i === 16 ? sigma1(words[i - 2]) ^ SHA256_SIGMA1_ADJUSTMENT : sigma1(words[i - 2]);
    if (i - 7 >= 14) value += words[i - 7];
    if (i - 15 >= 14) value += i === 29 ? sigma0(words[i - 15]) ^ SHA256_SIGMA0_ADJUSTMENT : sigma0(words[i - 15]);
    words[i] = u32(value);
  }
  words[30] = u32(sigma1(words[28]) + words[23] + sigma0(words[15]) + words[14] + SHA256_ADJUSTMENT - SHA256_ROUND_CONSTANTS[14]);
  expandSchedule(words, 31);
  const initialWorking = sha256Rounds(SHA256_STATE, words, 14, SHA256_ADJUSTMENT);
  let state = SHA256_INITIAL.map((value, index) => u32(value + initialWorking[index]));

  const length = 57 + data.length;
  const remainder = Array.from(data.subarray(7));
  remainder.push(0x80);
  while ((remainder.length + 8) % 64 !== 0) remainder.push(0);
  const bitLength = length * 8;
  for (let shift = 56; shift >= 0; shift -= 8) remainder.push(Math.floor(bitLength / (2 ** shift)) & 0xff);
  for (let offset = 0; offset < remainder.length; offset += 64) {
    const block = new Array<number>(64).fill(0);
    for (let i = 0; i < 16; i++) block[i] = ((remainder[offset + i * 4] << 24) | (remainder[offset + i * 4 + 1] << 16) | (remainder[offset + i * 4 + 2] << 8) | remainder[offset + i * 4 + 3]) >>> 0;
    expandSchedule(block, 16);
    const working = sha256Rounds(state, block);
    state = state.map((value, index) => u32(value + working[index]));
  }
  const output = new Uint8Array(32);
  const view = new DataView(output.buffer);
  state.forEach((word, index) => view.setUint32(index * 4, word, false));
  return output;
}

function rotateLeft16(value: number): number {
  return u32((value << 16) | (value >>> 16));
}

function littleEndianWords(bytes: Uint8Array): number[] {
  const padded = Array.from(bytes);
  while (padded.length % 4 !== 0) padded.push(0);
  const words: number[] = [];
  for (let i = 0; i < padded.length; i += 4) words.push((padded[i] | (padded[i + 1] << 8) | (padded[i + 2] << 16) | (padded[i + 3] << 24)) >>> 0);
  if (words.length % 2 !== 0) words.push(0);
  return words;
}

function cs64Digest(data: Uint8Array, digest: Uint8Array): [number, number] {
  const digestView = new DataView(digest.buffer, digest.byteOffset, digest.byteLength);
  const keyA = (digestView.getUint32(0, true) | 1) >>> 0;
  const keyB = (digestView.getUint32(4, true) | 1) >>> 0;
  const factors = [imul(keyA, CS64_FACTOR), imul(keyB, CS64_FACTOR)];
  const terms = CS64_COEFFICIENTS.map(([coefficient], index) => imul(coefficient, factors[index % 2]));
  const offsets = CS64_COEFFICIENTS.map(([, offset]) => offset);
  const prefixed = new Uint8Array(data.length + 1);
  prefixed.set(data, 1);
  for (const [index, word] of littleEndianWords(prefixed).entries()) {
    let term = imul(word, index % 2 === 0 ? keyA : keyB);
    let offset = imul(rotateLeft16(word), index % 2 === 0 ? 0xef0569fb : 0xc31713db);
    if (index === 0) {
      term = u32(term + imul(CS64_ADJUSTMENT0, factors[0]));
      offset = u32(offset + CS64_ADJUSTMENT1);
    }
    terms.push(term);
    offsets.push(offset);
  }
  let swapAcc = 0, swapLast = 0, state = 0, acc = 0;
  for (let i = 0; i < terms.length; i += 2) {
    let t = rotateLeft16(u32(offsets[i] + terms[i]));
    let q = imul(t, 0x76f50f34);
    swapAcc = u32(swapAcc + u32(imul(rotateLeft16(q), 0xc3efea97) + q));
    t = rotateLeft16(u32(offsets[i + 1] + terms[i + 1]));
    q = imul(t, 0x1881ce3c);
    swapLast = u32(imul(rotateLeft16(q), 0x35bd1ec9) + q);
    swapAcc = u32(swapAcc + swapLast);
    state = u32(imul(state, keyA) + terms[i]);
    for (const factor of [0xcf98b111,0x87085b9f,0x12ceb96d,0x257e1d83]) state = imul(rotateLeft16(state), factor);
    acc = u32(acc + state);
    t = u32(imul(state, keyB) + terms[i + 1]);
    t = imul(rotateLeft16(t), 0xa27416f5);
    t = imul(rotateLeft16(t), 0xd38396ff);
    state = imul(rotateLeft16(imul(rotateLeft16(t), 0x7c932b89)), 0xbfa49f69);
    acc = u32(acc + state);
  }
  return [u32(swapLast ^ state), u32(swapAcc ^ acc)];
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
}

function secMsGecV2(timestamp: number): string {
  let ticks = timestamp + WIN_EPOCH;
  ticks -= ticks % 300;
  ticks *= 1e9 / 100;
  const data = new TextEncoder().encode(`${ticks.toFixed(0)}${TRUSTED_CLIENT_TOKEN}`);
  const sha256 = sha256V2(data);
  const [first, second] = cs64Digest(data, sha256);
  const cs64 = new Uint8Array(8);
  const view = new DataView(cs64.buffer);
  view.setUint32(0, first, true);
  view.setUint32(4, second, true);
  return `${bytesToHex(cs64)}-${bytesToHex(sha256)}`;
}

// Module-level clock skew (seconds), adjusted on 403 responses.
let clockSkewSeconds = 0;

function nowWithSkew(): number {
  return Date.now() / 1000 + clockSkewSeconds;
}

/**
 * Parses an RFC 2616 date header (e.g. "Mon, 17 Aug 2026 09:23:00 GMT") into a
 * Unix timestamp (seconds). Returns null if unparseable.
 */
export function parseRfc2616Date(date: string): number | null {
  const t = Date.parse(date);
  return Number.isNaN(t) ? null : t / 1000;
}

/**
 * Adjusts the module-level clock skew based on the server's `Date` header from
 * a 403 response, so the next GEC token is computed in the server's clock frame.
 */
export function adjustClockSkewFromServerDate(
  serverDate: string | null | undefined,
): void {
  if (!serverDate) return;
  const parsed = parseRfc2616Date(serverDate);
  if (parsed == null) return;
  const client = nowWithSkew();
  clockSkewSeconds += parsed - client;
}

/** Generates the v2 Sec-MS-GEC token required by the current Edge TTS protocol. */
export async function generateSecMsGec(): Promise<string> {
  return secMsGecV2(nowWithSkew());
}

/**
 * Generates a random MUID, matching Python's `secrets.token_hex(16).upper()`
 * (32 hex chars, uppercase, no dashes).
 */
export function generateMuid(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

/**
 * Returns a copy of `headers` with the `muid` cookie added (matching
 * DRM.headers_with_muid in the Python source).
 */
export function headersWithMuid(
  headers: Record<string, string>,
): Record<string, string> {
  return { ...headers, Cookie: `muid=${generateMuid()};` };
}
