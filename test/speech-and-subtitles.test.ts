import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomToken, sha256Hex } from "../src/auth/crypto";
import { synthesize } from "../src/communicate";
import { generateSecMsGec } from "../src/drm";
import type { Env } from "../src/env";
import worker from "../src/self-hosted";
import { parseReaderTtsParameters, ReaderTtsProtocolError } from "../src/speech/openai-request";
import { mkssml, splitTextByByteLength } from "../src/ssml";
import { toSrt, toVtt } from "../src/subtitles";
import { mapSpeedToRate, validateSpeechRequest, ValidationError } from "../src/validate";
import { createTestDatabase } from "./helpers/sqlite";

vi.mock("../src/communicate", () => ({ synthesize: vi.fn() }));

const ORIGIN = "https://self-hosted.example";
let fixture: ReturnType<typeof createTestDatabase>;
let env: Env;
let apiKey: string;

beforeEach(async () => {
  fixture = createTestDatabase();
  env = {
    AUTH_DB: fixture.db,
    LOCAL_AUTH_PEPPER: randomToken(),
    LOCAL_AUTH_SETUP_TOKEN: randomToken(),
    PUBLIC_ORIGIN: ORIGIN,
    ASSETS: { fetch: async () => new Response("ok") } as unknown as Fetcher,
  };
  apiKey = `tmcp_${randomToken()}`;
  fixture.sqlite.exec("INSERT INTO users (id, email, email_verified, status, created_at, updated_at, last_login_at) VALUES ('user-1', 'u1@local', 0, 'active', 1, 1, 1)");
  fixture.sqlite.prepare("INSERT INTO mcp_api_keys (id, user_id, name, token_hash, prefix, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run("key-1", "user-1", "CLI", await sha256Hex(apiKey), apiKey.slice(0, 13), 1);

  vi.mocked(synthesize).mockReset().mockImplementation(async function* () {
    yield { type: "audio", data: new Uint8Array([0xff, 0xfb, 0x90, 0x64]) };
    yield { type: "WordBoundary", offset: 0, duration: 10_000_000, text: "Hello" };
    yield { type: "WordBoundary", offset: 12_500_000, duration: 5_000_000, text: "world" };
  });
});

afterEach(() => {
  fixture.sqlite.close();
  vi.restoreAllMocks();
});

describe("speech validation, SSML, DRM, and subtitles", () => {
  it("validates web speech parameters and maps speed to rate", () => {
    expect(mapSpeedToRate(1)).toBe("+0%");
    expect(mapSpeedToRate(1.5)).toBe("+50%");
    expect(mapSpeedToRate(0.75)).toBe("-25%");

    const parsed = validateSpeechRequest({ input: "Hello", speed: 1.2, subtitle_format: "vtt" });
    expect(parsed).toMatchObject({ input: "Hello", rate: "+20%", subtitle_format: "vtt", response_format: "mp3" });

    expect(() => validateSpeechRequest({ input: "" })).toThrow(ValidationError);
    expect(() => validateSpeechRequest({ input: "Hello", response_format: "wav" })).toThrow(ValidationError);
  });

  it("parses OpenAI TTS compatible parameters and rejects unsupported fields", () => {
    const parsed = parseReaderTtsParameters({
      model: "tts-1",
      voice: "alloy",
      input: "Test speech",
      instructions: "Please speak at a speed of 1.25x.",
    });
    expect(parsed.rate).toBe("+25%");
    expect(parsed.voiceId).toBe("v_a7140b65");

    expect(() => parseReaderTtsParameters({ input: "Hi", stream: true })).toThrow(ReaderTtsProtocolError);
    expect(() => parseReaderTtsParameters({ input: "Hi", model: "unknown-model" })).toThrow(ReaderTtsProtocolError);
    expect(() => parseReaderTtsParameters({ input: "Hi", voice: "en-US-JennyNeural" })).toThrow(ReaderTtsProtocolError);
  });

  it("formats SRT and VTT subtitles and constructs valid SSML chunks", async () => {
    const boundaries = [
      { type: "WordBoundary" as const, offset: 0, duration: 10_000_000, text: "Hello" },
      { type: "WordBoundary" as const, offset: 12_500_000, duration: 5_000_000, text: "world" },
    ];
    expect(toSrt(boundaries)).toContain("00:00:00,000 --> 00:00:01,000\nHello");
    expect(toVtt(boundaries)).toContain("WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nHello");

    const chunks = [...splitTextByByteLength("Hello &amp; world", 10)];
    expect(chunks.length).toBeGreaterThan(0);
    const ssml = mkssml({ voice: "en-US-AvaMultilingualNeural", rate: "+0%", volume: "+0%", pitch: "+0Hz" }, chunks[0]);
    expect(ssml).toContain("<speak version='1.0'");

    const gec = await generateSecMsGec();
    expect(gec).toMatch(/^[0-9A-F]{16}-[0-9A-F]{64}$/);
  });
});

describe("OpenAI-compatible HTTP speech endpoints", () => {
  it("synthesizes MP3 and synchronized SRT subtitles with a personal API key", async () => {
    const mp3 = await worker.fetch(new Request(`${ORIGIN}/v1/audio/speech`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "tts-1", voice: "alloy", input: "Hello world" }),
    }), env);
    expect(mp3.status).toBe(200);
    expect(mp3.headers.get("Content-Type")).toBe("audio/mpeg");
    expect(new Uint8Array(await mp3.arrayBuffer())).toEqual(new Uint8Array([0xff, 0xfb, 0x90, 0x64]));

    const subs = await worker.fetch(new Request(`${ORIGIN}/v1/audio/speech_subtitles`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ voice: "v_a7140b65", input: "Hello world", subtitle_format: "srt" }),
    }), env);
    expect(subs.status).toBe(200);
    const body = await subs.json() as { audio_content_base64: string; subtitle_format: string; subtitle_content: string };
    expect(body.audio_content_base64).toBe("//uQZA==");
    expect(body.subtitle_format).toBe("srt");
    expect(body.subtitle_content).toContain("Hello");
  });
});
