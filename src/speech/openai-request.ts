import { assertAllowedSpeechInput, mapSpeedToRate } from "../validate";
import { resolveCatalogVoice, resolveVoice } from "../voice-catalog/resolver";
import type { PrivateVoiceRecord } from "../voice-catalog/types";

export const READER_TTS_MAX_BODY_BYTES = 64 * 1024;
export const READER_TTS_MAX_INPUT_CODEPOINTS = 5_000;
export const READER_TTS_COMPAT_VERSION = "reader-tts-v1";
export const READER_TTS_DEFAULT_MODEL = "ttsmint-tts-1";

const MODEL_ALIASES = new Set([
  READER_TTS_DEFAULT_MODEL,
  "tts-1",
  "tts-1-hd",
  "gpt-4o-mini-tts",
]);

const COMPAT_VOICE_IDS: Readonly<Record<string, string>> = {
  alloy: "v_a7140b65",
  nova: "v_a7140b65",
  shimmer: "v_a7140b65",
  ash: "v_d54c0a7e",
  echo: "v_d54c0a7e",
  coral: "v_859f229e",
  sage: "v_859f229e",
  fable: "v_e1656de1",
  onyx: "v_e1656de1",
};

const ALLOWED_FIELDS = new Set([
  "input",
  "model",
  "voice",
  "response_format",
  "speed",
  "instructions",
]);

export type ReaderTtsFingerprintParameters = readonly [
  compatibilityVersion: string,
  input: string,
  model: string,
  voiceId: string,
  voiceRevision: number,
  rate: string,
  pitch: string,
  responseFormat: "mp3",
];

export interface OpenAiSpeechParameters {
  input: string;
  model: typeof READER_TTS_DEFAULT_MODEL;
  voiceId: string;
  voiceRevision: number;
  voiceRecord: PrivateVoiceRecord;
  providerVoice: string;
  rate: string;
  volume: "+0%";
  pitch: "+0Hz";
  responseFormat: "mp3";
}

export class ReaderTtsProtocolError extends Error {
  readonly status: number;
  readonly code: string;
  readonly param?: string;

  constructor(code: string, message: string, status = 400, param?: string) {
    super(message);
    this.name = "ReaderTtsProtocolError";
    this.status = status;
    this.code = code;
    this.param = param;
  }
}

function invalidParameter(param: string, message: string, code = "INVALID_PARAM", status = 400): never {
  throw new ReaderTtsProtocolError(code, message, status, param);
}

function normalizeModel(value: unknown): typeof READER_TTS_DEFAULT_MODEL {
  if (value === undefined) return READER_TTS_DEFAULT_MODEL;
  if (typeof value !== "string") {
    return invalidParameter("model", "model must be a supported string", "INVALID_MODEL");
  }
  const normalized = value.trim().toLowerCase();
  if (!MODEL_ALIASES.has(normalized)) {
    return invalidParameter("model", `unsupported model: ${value}`, "INVALID_MODEL");
  }
  return READER_TTS_DEFAULT_MODEL;
}

function normalizeVoice(value: unknown): string {
  if (value === undefined) return "v_a7140b65";
  if (typeof value !== "string" || value.trim().length === 0) {
    return invalidParameter("voice", "voice must be a supported string", "INVALID_VOICE");
  }
  const normalized = value.trim();
  return COMPAT_VOICE_IDS[normalized.toLowerCase()] ?? normalized;
}

function parseInstructions(value: unknown): { speed?: number } {
  if (value === undefined) return {};
  if (typeof value !== "string") {
    return invalidParameter("instructions", "instructions must be a string", "INVALID_INSTRUCTIONS");
  }

  let instructionSpeed: number | undefined;
  let sawPitch = false;
  for (const rawLine of value.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (line.length === 0) continue;

    const speedMatch = /^Please speak at a speed of ([0-9]+(?:\.[0-9]+)?)x\.$/u.exec(line);
    if (speedMatch) {
      if (instructionSpeed !== undefined) {
        return invalidParameter("instructions", "instructions may contain only one speed template", "INVALID_INSTRUCTIONS");
      }
      instructionSpeed = Number(speedMatch[1]);
      if (!Number.isFinite(instructionSpeed) || instructionSpeed < 0.25 || instructionSpeed > 4) {
        return invalidParameter("instructions", "instruction speed must be between 0.25 and 4.0", "INVALID_INSTRUCTIONS");
      }
      continue;
    }

    const pitchMatch = /^Please use a pitch of ([0-9]+(?:\.[0-9]+)?)x\.$/u.exec(line);
    if (pitchMatch) {
      if (sawPitch || Number(pitchMatch[1]) !== 1) {
        return invalidParameter("instructions", "only the default 1.00x pitch is supported", "INVALID_INSTRUCTIONS");
      }
      sawPitch = true;
      continue;
    }

    return invalidParameter("instructions", "unsupported instructions", "INVALID_INSTRUCTIONS");
  }
  return { speed: instructionSpeed };
}

function parseInput(value: unknown): string {
  if (typeof value !== "string" || value.length === 0) {
    return invalidParameter("input", "input is required and must be a non-empty string");
  }
  if (Array.from(value).length > READER_TTS_MAX_INPUT_CODEPOINTS) {
    return invalidParameter(
      "input",
      `input exceeds ${READER_TTS_MAX_INPUT_CODEPOINTS} Unicode code points`,
      "TEXT_TOO_LONG",
      413,
    );
  }
  try {
    assertAllowedSpeechInput(value);
  } catch (error) {
    const policyError = error as { code?: string; message?: string; status?: number };
    throw new ReaderTtsProtocolError(
      policyError.code ?? "CONTENT_POLICY_VIOLATION",
      policyError.message ?? "This request cannot be processed under the TTSMint Acceptable Use Policy",
      policyError.status ?? 422,
      "input",
    );
  }
  return value;
}

function assertAllowedFields(body: Record<string, unknown>): void {
  const unsupported = Object.keys(body).find((key) => !ALLOWED_FIELDS.has(key));
  if (unsupported) {
    invalidParameter(unsupported, `unsupported parameter: ${unsupported}`, "UNSUPPORTED_PARAMETER");
  }
}

/** Parses and normalizes OpenAI-compatible speech request parameters. */
export function parseReaderTtsParameters(body: unknown): OpenAiSpeechParameters {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new ReaderTtsProtocolError("INVALID_REQUEST", "request body must be a JSON object");
  }
  const request = body as Record<string, unknown>;
  assertAllowedFields(request);

  const input = parseInput(request.input);
  const model = normalizeModel(request.model);
  const instructions = parseInstructions(request.instructions);

  let speed: number | undefined;
  if (request.speed !== undefined || Object.prototype.hasOwnProperty.call(request, "speed")) {
    if (typeof request.speed !== "number" || !Number.isFinite(request.speed) || request.speed < 0.25 || request.speed > 4) {
      invalidParameter("speed", "speed must be a finite number between 0.25 and 4.0");
    }
    speed = request.speed;
  }
  speed ??= instructions.speed;
  const rate = mapSpeedToRate(speed ?? 1);

  if (request.response_format !== undefined && request.response_format !== "mp3") {
    invalidParameter("response_format", "only mp3 response_format is supported", "INVALID_RESPONSE_FORMAT");
  }

  const requestedVoiceId = normalizeVoice(request.voice);
  let voiceRecord: PrivateVoiceRecord;
  try {
    voiceRecord = resolveCatalogVoice(requestedVoiceId);
  } catch {
    invalidParameter("voice", "unknown or inactive voice", "INVALID_VOICE");
  }

  const voiceId = voiceRecord.id;
  const voiceRevision = voiceRecord.revision;
  const pitch = "+0Hz" as const;
  const responseFormat = "mp3" as const;
  return { input, model, voiceId, voiceRevision, voiceRecord, providerVoice: resolveVoice(voiceId), rate, volume: "+0%", pitch, responseFormat };
}
