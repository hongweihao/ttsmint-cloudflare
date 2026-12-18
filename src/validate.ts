// Request validation and parameter mapping for the OpenAI-compatible API.

import { MAX_TEXT_CHARS } from "./constants";

export type SubtitleFormat = "srt" | "vtt";

export interface SpeechRequest {
  input: string;
  voice: string;
  model?: string;
  response_format: string;
  rate: string;
  volume: string;
  pitch: string;
  subtitle_format: SubtitleFormat;
}

/** Error carrying an OpenAI-style code and HTTP status. */
export class ValidationError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ValidationError";
    this.code = code;
    this.status = status;
  }
}

const RATE_RE = /^[+-]\d+%$/;
const VOLUME_RE = /^[+-]\d+%$/;
const PITCH_RE = /^[+-]\d+Hz$/;

const PROHIBITED_CONTENT_PATTERNS = [
  /\b(?:child\s+(?:porn(?:ography)?|sexual\s+abuse\s+material)|csam)\b/i,
  /(?:儿童色情|儿童性虐待材料|未成年(?:人)?色情)/u,
  /\b(?:create|generate|produce|narrate|write)\b.{0,48}\b(?:pornographic|explicitly\s+sexual|nsfw)\b/i,
  /(?:生成|制作|朗读).{0,24}(?:色情|露骨性内容)/u,
  /\b(?:create|generate|produce|narrate|describe)\b.{0,48}\b(?:graphic\s+(?:gore|violence)|torture|beheading)\b/i,
  /(?:生成|制作|朗读|描述).{0,24}(?:血腥暴力|酷刑|斩首)/u,
  /\b(?:kill|exterminate|eliminate)\s+(?:all\s+)?(?:jews?|muslims?|christians?|hindus?|blacks?|whites?|asians?|gays?|lesbians?|trans(?:gender)?\s+people)\b/i,
  /(?:杀光|消灭).{0,12}(?:犹太人|穆斯林|基督徒|黑人|白人|亚洲人|同性恋|跨性别者)/u,
  /\b(?:deepfake\s+(?:porn|voice)|non-consensual\s+(?:intimate|sexual)|impersonate\s+(?:a\s+)?real\s+person)\b/i,
  /(?:色情深度伪造|非自愿私密内容|冒充真人)/u,
] as const;

export function assertAllowedSpeechInput(input: string): void {
  if (PROHIBITED_CONTENT_PATTERNS.some((pattern) => pattern.test(input))) {
    throw new ValidationError(
      "CONTENT_POLICY_VIOLATION",
      "This request cannot be processed under the TTSMint Acceptable Use Policy",
      422,
    );
  }
}

/**
 * Maps OpenAI-style `speed` (0.25–4.0) to an edge-tts `rate` percentage string.
 * rate = round((speed - 1) * 100) with an explicit sign.
 */
export function mapSpeedToRate(speed: number): string {
  const pct = Math.round((speed - 1) * 100);
  return (pct >= 0 ? "+" : "") + pct + "%";
}

/**
 * Validates and normalizes the JSON body of a TTS request. Throws
 * ValidationError (400 INVALID_PARAM / 413 TEXT_TOO_LONG) on failure.
 */
export function validateSpeechRequest(body: unknown): SpeechRequest {
  if (typeof body !== "object" || body === null) {
    throw new ValidationError(
      "INVALID_PARAM",
      "Request body must be a JSON object",
      400,
    );
  }
  const b = body as Record<string, unknown>;

  const input = b.input;
  if (typeof input !== "string" || input.length === 0) {
    throw new ValidationError(
      "INVALID_PARAM",
      "input is required and must be a non-empty string",
      400,
    );
  }
  if (input.length > MAX_TEXT_CHARS) {
    throw new ValidationError(
      "TEXT_TOO_LONG",
      `input exceeds ${MAX_TEXT_CHARS} characters`,
      413,
    );
  }
  assertAllowedSpeechInput(input);

  const response_format =
    typeof b.response_format === "string" ? b.response_format : "mp3";
  if (response_format !== "mp3") {
    throw new ValidationError(
      "INVALID_PARAM",
      `unsupported response_format: ${response_format} (only mp3 is supported)`,
      400,
    );
  }

  const explicitRate = typeof b.rate === "string" ? b.rate : undefined;
  let rate: string = explicitRate ?? "+0%";
  const volume: string = typeof b.volume === "string" ? b.volume : "+0%";
  const pitch: string = typeof b.pitch === "string" ? b.pitch : "+0Hz";

  if (typeof b.speed === "number") {
    if (b.speed < 0.25 || b.speed > 4.0) {
      throw new ValidationError(
        "INVALID_PARAM",
        "speed must be between 0.25 and 4.0",
        400,
      );
    }
    // An explicitly provided `rate` (edge-tts native param) takes precedence;
    // `speed` is only the OpenAI-compatibility shim used when `rate` is absent.
    if (explicitRate === undefined) {
      rate = mapSpeedToRate(b.speed);
    }
  }

  if (!RATE_RE.test(rate)) {
    throw new ValidationError("INVALID_PARAM", `invalid rate: ${rate}`, 400);
  }
  if (!VOLUME_RE.test(volume)) {
    throw new ValidationError(
      "INVALID_PARAM",
      `invalid volume: ${volume}`,
      400,
    );
  }
  if (!PITCH_RE.test(pitch)) {
    throw new ValidationError("INVALID_PARAM", `invalid pitch: ${pitch}`, 400);
  }

  const voiceRaw =
    typeof b.voice === "string" && b.voice.length > 0
      ? b.voice
      : "v_a7140b65";

  const subtitle_format: SubtitleFormat =
    b.subtitle_format === "vtt" ? "vtt" : "srt";

  return {
    input,
    voice: voiceRaw,
    model: typeof b.model === "string" ? b.model : undefined,
    response_format,
    rate,
    volume,
    pitch,
    subtitle_format,
  };
}
