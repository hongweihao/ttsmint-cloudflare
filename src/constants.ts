// Protocol constants ported from src/edge_tts/constants.py.
// These are Microsoft Edge's *private* online TTS endpoints and tokens.
// If synthesis suddenly fails, the most likely cause is that one of these
// values changed with a new Edge release (see docs/dev/spec TBD#1).

export const TRUSTED_CLIENT_TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";

// 当前 Edge Read Aloud 要求 Sec-MS-GEC v2；保留浏览器版本后缀。
export const SEC_MS_GEC_VERSION = "2-143.0.3650.75";

export const WSS_HOST = "speech.platform.bing.com";
export const WSS_PATH = "/consumer/speech/synthesize/readaloud/edge/v1";
export const VOICE_LIST_PATH = "/consumer/speech/synthesize/readaloud/voices/list";

// Edge browser extension origin that the endpoint expects.
export const ORIGIN = "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold";

export const DEFAULT_VOICE = "en-US-EmmaMultilingualNeural";

// Maximum bytes per WebSocket SSML chunk sent to the service.
export const CHUNK_BYTES = 4096;

// Maximum characters accepted in a single request (per Spec / OpenAI parity).
export const MAX_TEXT_CHARS = 100000;

// Output format is a 48 kbps constant-bitrate MP3. Used for CBR-based
// subtitle timestamp compensation (see communicate.ts).
export const TICKS_PER_SECOND = 10_000_000;
export const MP3_BITRATE_BPS = 48_000;
export const OUTPUT_FORMAT = "audio-24khz-48kbitrate-mono-mp3";

// KV cache for the voices list.
export const KV_VOICES_KEY = "voices";
export const KV_VOICES_TTL = 86_400; // 24h in seconds

export const BASE_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
    "(KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0",
  "Accept-Encoding": "gzip, deflate, br, zstd",
  "Accept-Language": "en-US,en;q=0.9",
};

export const WSS_HEADERS: Record<string, string> = {
  Pragma: "no-cache",
  "Cache-Control": "no-cache",
  Origin: ORIGIN,
  "Sec-WebSocket-Version": "13",
  ...BASE_HEADERS,
};

export const VOICE_HEADERS: Record<string, string> = {
  Authority: WSS_HOST,
  "Sec-CH-UA":
    '" Not;A Brand";v="99", "Microsoft Edge";v="143", "Chromium";v="143"',
  "Sec-CH-UA-Mobile": "?0",
  Accept: "*/*",
  "Sec-Fetch-Site": "none",
  "Sec-Fetch-Mode": "cors",
  "Sec-Fetch-Dest": "empty",
  ...BASE_HEADERS,
};
