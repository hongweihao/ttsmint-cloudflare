import { synthesize } from "../communicate";
import { toSrt, toVtt, type Boundary } from "../subtitles";
import type { SpeechRequest, SubtitleFormat } from "../validate";
import { resolveVoiceSettings } from "../voices";

type SpeechInput = Pick<SpeechRequest, "input" | "voice" | "rate" | "volume" | "pitch">;

interface SynthesisOptions {
  subtitleFormat?: SubtitleFormat;
  signal?: AbortSignal;
  requireTurnEnd?: boolean;
  stopOnAccessDenial?: boolean;
}

interface CollectionOptions extends SynthesisOptions {
  maxAudioBytes?: number;
  maxBoundaries?: number;
  maxBoundaryTextLength?: number;
}

export function resolveSpeechRequest(params: SpeechRequest, legacySunsetAt?: string): SpeechRequest {
  return { ...params, ...resolveVoiceSettings(params.voice, params.rate, params.pitch, { legacySunsetAt }) };
}

export function speechChunks(
  { input, voice, rate, volume, pitch }: SpeechInput,
  { subtitleFormat, ...options }: SynthesisOptions = {},
) {
  return synthesize(input, {
    voice, rate, volume, pitch,
    boundary: subtitleFormat ? "WordBoundary" : "SentenceBoundary",
    ...options,
  });
}

/** 汇集 MP3 和字幕。调用方可按入口限制缓冲大小。 */
export async function collectSpeech(
  input: SpeechInput,
  { maxAudioBytes = Infinity, maxBoundaries = Infinity, maxBoundaryTextLength = Infinity, ...options }: CollectionOptions = {},
): Promise<{ audio: Uint8Array<ArrayBuffer>; subtitle: string }> {
  const parts: Uint8Array[] = [];
  const boundaries: Boundary[] = [];
  let size = 0;
  for await (const chunk of speechChunks(input, options)) {
    options.signal?.throwIfAborted();
    if (chunk.type === "audio") {
      size += chunk.data.byteLength;
      if (size > maxAudioBytes) throw new Error("Audio exceeds size limit");
      parts.push(chunk.data);
    } else if (options.subtitleFormat) {
      if (boundaries.length >= maxBoundaries || chunk.text.length > maxBoundaryTextLength) {
        throw new Error("Subtitle metadata exceeds limit");
      }
      boundaries.push(chunk);
    }
  }
  options.signal?.throwIfAborted();
  const audio = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    audio.set(part, offset);
    offset += part.byteLength;
  }
  const subtitle = options.subtitleFormat === "vtt" ? toVtt(boundaries)
    : options.subtitleFormat === "srt" ? toSrt(boundaries) : "";
  return { audio, subtitle };
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.byteLength; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}
