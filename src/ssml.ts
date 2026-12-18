// SSML construction and UTF-8 safe text splitting, ported from
// src/edge_tts/communicate.py (mkssml, split_text_by_byte_length and helpers).

import { CHUNK_BYTES, DEFAULT_VOICE } from "./constants";

/**
 * The service rejects some control characters (most importantly vertical tab,
 * common in OCR'd PDFs). Replace them with spaces.
 */
export function removeIncompatibleCharacters(input: string): string {
  let result = "";
  for (const ch of input) {
    const code = ch.codePointAt(0) as number;
    if (code <= 8 || (code >= 11 && code <= 12) || (code >= 14 && code <= 31)) {
      result += " ";
    } else {
      result += ch;
    }
  }
  return result;
}

/** XML-escape `&`, `<`, `>` (mirrors Python's `xml.sax.saxutils.escape`). */
export function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Strips ASCII whitespace from both ends of a byte chunk. */
function stripWhitespace(bytes: Uint8Array): Uint8Array {
  let start = 0;
  let end = bytes.length;
  const isWs = (b: number) =>
    b === 0x20 || b === 0x09 || b === 0x0a || b === 0x0d || b === 0x0b || b === 0x0c;
  while (start < end && isWs(bytes[start])) start++;
  while (end > start && isWs(bytes[end - 1])) end--;
  return bytes.subarray(start, end);
}

function findLastNewlineOrSpaceWithinLimit(
  text: Uint8Array,
  limit: number,
): number {
  let splitAt = -1;
  for (let i = limit - 1; i >= 0; i--) {
    if (text[i] === 0x0a) {
      splitAt = i;
      break;
    }
  }
  if (splitAt < 0) {
    for (let i = limit - 1; i >= 0; i--) {
      if (text[i] === 0x20) {
        splitAt = i;
        break;
      }
    }
  }
  return splitAt;
}

/**
 * Finds the largest byte index `i <= limit` such that `text[:i]` is valid
 * UTF-8 (never cuts a multi-byte character). Mirrors edge-tts' fallback used
 * when no newline/space boundary exists within the byte limit.
 */
function findSafeUtf8SplitPoint(text: Uint8Array, limit: number): number {
  let splitAt = Math.min(limit, text.length);
  const dec = new TextDecoder("utf-8", { fatal: true });
  while (splitAt > 0) {
    try {
      dec.decode(text.subarray(0, splitAt));
      return splitAt;
    } catch {
      splitAt -= 1;
    }
  }
  return splitAt;
}

/**
 * Moves a proposed split point backward so we never cut inside an XML entity
 * such as `&amp;`.
 */
function adjustSplitPointForXmlEntity(
  text: Uint8Array,
  splitAt: number,
): number {
  while (splitAt > 0) {
    // Is there an '&' before the proposed split point?
    let amp = -1;
    for (let i = splitAt - 1; i >= 0; i--) {
      if (text[i] === 0x26) {
        amp = i;
        break;
      }
    }
    if (amp < 0) break;
    // Is the '&' terminated by ';' before the split point?
    let semi = -1;
    for (let i = amp + 1; i < splitAt; i++) {
      if (text[i] === 0x3b) {
        semi = i;
        break;
      }
    }
    if (semi !== -1) break; // terminated entity, safe to split here
    splitAt = amp; // move back to before the '&'
  }
  return splitAt;
}

/**
 * Splits text into byte-bounded chunks (mirrors Python's generator). Each
 * yielded chunk is a stripped UTF-8 byte slice that does not exceed
 * `byteLength`, never cuts a multi-byte character, and never cuts an XML
 * entity. Prefers newline/space boundaries.
 */
export function* splitTextByByteLength(
  text: string,
  byteLength: number = CHUNK_BYTES,
): Generator<Uint8Array> {
  if (byteLength <= 0) throw new Error("byte_length must be greater than 0");
  let bytes = new TextEncoder().encode(text);
  while (bytes.length > byteLength) {
    let splitAt = findLastNewlineOrSpaceWithinLimit(bytes, byteLength);
    if (splitAt < 0) splitAt = findSafeUtf8SplitPoint(bytes, byteLength);
    splitAt = adjustSplitPointForXmlEntity(bytes, splitAt);
    if (splitAt < 0) {
      throw new Error(
        "Maximum byte length is too small or invalid text structure near '&'",
      );
    }
    const chunk = stripWhitespace(bytes.subarray(0, splitAt));
    if (chunk.length > 0) yield chunk;
    bytes = bytes.subarray(splitAt > 0 ? splitAt : 1);
  }
  const remaining = stripWhitespace(bytes);
  if (remaining.length > 0) yield remaining;
}

export interface SsmlVoiceParams {
  voice: string;
  rate: string;
  volume: string;
  pitch: string;
}

/**
 * Builds the SSML document (mirrors Python's mkssml). `escapedText` is already
 * XML-escaped bytes.
 */
export function mkssml(
  params: SsmlVoiceParams,
  escapedText: Uint8Array | string,
): string {
  const text =
    typeof escapedText === "string"
      ? escapedText
      : new TextDecoder().decode(escapedText);
  return (
    "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' " +
    "xml:lang='en-US'>" +
    `<voice name='${params.voice}'>` +
    `<prosody pitch='${params.pitch}' rate='${params.rate}' ` +
    `volume='${params.volume}'>${text}</prosody></voice></speak>`
  );
}

/**
 * Normalizes a voice identifier into the form Microsoft expects, mirroring
 * TTSConfig.__post_init__ in src/edge_tts/data_classes.py.
 */
export function normalizeVoice(voice: string): string {
  const match = /^([a-z]{2,})-([A-Z]{2,})-(.+Neural)$/.exec(voice);
  if (match) {
    let lang = match[1];
    let region = match[2];
    let name = match[3];
    if (name.indexOf("-") !== -1) {
      region = `${region}-${name.slice(0, name.indexOf("-"))}`;
      name = name.slice(name.indexOf("-") + 1);
    }
    return `Microsoft Server Speech Text to Speech Voice (${lang}-${region}, ${name})`;
  }
  return voice;
}

export { DEFAULT_VOICE };
