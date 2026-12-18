// WebSocket protocol client for Microsoft's Edge TTS endpoint, ported from
// src/edge_tts/communicate.py. This is the only module that talks to the
// network: it performs an outbound WebSocket upgrade with the custom
// `Origin` / `Sec-MS-GEC*` headers Microsoft requires, then speaks the custom
// text/binary message protocol.

/// <reference types="@cloudflare/workers-types" />
import {
  CHUNK_BYTES,
  DEFAULT_VOICE,
  MP3_BITRATE_BPS,
  OUTPUT_FORMAT,
  SEC_MS_GEC_VERSION,
  TICKS_PER_SECOND,
  TRUSTED_CLIENT_TOKEN,
  WSS_HEADERS,
  WSS_HOST,
  WSS_PATH,
} from "./constants";
import {
  adjustClockSkewFromServerDate,
  generateSecMsGec,
  headersWithMuid,
} from "./drm";
import {
  escapeXml,
  mkssml,
  normalizeVoice,
  removeIncompatibleCharacters,
  splitTextByByteLength,
} from "./ssml";
import { UpstreamRestriction } from "./speech/upstream-restriction";

export type Boundary = "WordBoundary" | "SentenceBoundary";

export interface SpeakOptions {
  voice?: string;
  rate?: string;
  volume?: string;
  pitch?: string;
  boundary?: Boundary;
  /** 为有时间限制的服务端操作取消当前请求。 */
  signal?: AbortSignal;
  /** Reader 请求要求上游明确返回 turn.end 标记后才视为完成。 */
  requireTurnEnd?: boolean;
  stopOnAccessDenial?: boolean;
}

export type TtsChunk =
  | { type: "audio"; data: Uint8Array }
  | { type: Boundary; offset: number; duration: number; text: string };

// ---------------------------------------------------------------------------
// Protocol message helpers
// ---------------------------------------------------------------------------

/** Unescapes XML entities (mirrors Python's xml.sax.saxutils.unescape). */
function unescapeXml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function connectId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** JavaScript-style date string matching edge-tts's `date_to_string()`. */
function dateToString(): string {
  const d = new Date();
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${days[d.getUTCDay()]} ${months[d.getUTCMonth()]} ${pad(d.getUTCDate())} ` +
    `${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:` +
    `${pad(d.getUTCSeconds())} GMT+0000 (Coordinated Universal Time)`
  );
}

/** Parses a block of "Key: Value" header lines into a map. */
function parseHeaders(block: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const line of block.split("\r\n")) {
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    headers[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  return headers;
}

// ---------------------------------------------------------------------------
// Connection
// ---------------------------------------------------------------------------

class EdgeConn {
  private queue: Array<{ type: "message"; data: string | ArrayBuffer } | { type: "close" } | { type: "error"; error: Error }> = [];
  private waiters: Array<(event: { type: "message"; data: string | ArrayBuffer } | { type: "close" } | { type: "error"; error: Error }) => void> = [];
  private closed = false;
  private abortListener?: () => void;
  private readonly onMessage = (event: MessageEvent) => this.push({ type: "message", data: event.data as string | ArrayBuffer });
  private readonly onClose = () => this.push({ type: "close" });
  private readonly onError = () => this.push({ type: "error", error: new Error("Upstream WebSocket connection failed") });

  constructor(private socket: WebSocket, private signal?: AbortSignal) {
    socket.binaryType = "arraybuffer";
    socket.addEventListener("message", this.onMessage);
    socket.addEventListener("close", this.onClose);
    socket.addEventListener("error", this.onError);
    socket.accept();
    if (signal) {
      this.abortListener = () => {
        this.push({ type: "error", error: getAbortError(signal) });
        this.close();
      };
      signal.addEventListener("abort", this.abortListener, { once: true });
      if (signal.aborted) this.abortListener();
    }
  }

  private push(event: { type: "message"; data: string | ArrayBuffer } | { type: "close" } | { type: "error"; error: Error }): void {
    const waiter = this.waiters.shift();
    if (waiter) waiter(event);
    else this.queue.push(event);
  }

  private next(): Promise<{ type: "message"; data: string | ArrayBuffer } | { type: "close" } | { type: "error"; error: Error }> {
    if (this.signal?.aborted) return Promise.reject(getAbortError(this.signal));
    const event = this.queue.shift();
    if (event) return Promise.resolve(event);
    return new Promise((resolve) => this.waiters.push(resolve));
  }

  async sendText(s: string): Promise<void> {
    throwIfAborted(this.signal);
    this.socket.send(s);
  }

  async *readMessages(requireTurnEnd = false): AsyncGenerator<{ opcode: number; payload: Uint8Array }> {
    let turnEnded = false;
    while (true) {
      const event = await this.next();
      if (event.type === "close") {
        if (requireTurnEnd && !turnEnded) throw new Error("Upstream connection closed before completion");
        return;
      }
      if (event.type === "error") throw event.error;
      if (typeof event.data === "string") {
        const payload = new TextEncoder().encode(event.data);
        const sep = event.data.indexOf("\r\n\r\n");
        const params = parseHeaders(event.data.slice(0, sep));
        if (params["Path"] === "turn.end") {
          turnEnded = true;
          return;
        }
        yield { opcode: 0x1, payload };
      } else {
        yield { opcode: 0x2, payload: new Uint8Array(event.data) };
      }
    }
  }

  close(): void {
    if (this.abortListener && this.signal) {
      this.signal.removeEventListener("abort", this.abortListener);
      this.abortListener = undefined;
    }
    if (this.closed) return;
    this.closed = true;
    this.socket.removeEventListener("message", this.onMessage);
    this.socket.removeEventListener("close", this.onClose);
    this.socket.removeEventListener("error", this.onError);
    try {
      this.socket.close(1000, "done");
    } catch {
      /* ignore */
    }
  }
}

function getAbortError(signal: AbortSignal): Error {
  if (signal.reason instanceof Error) return signal.reason;
  return new DOMException(typeof signal.reason === "string" ? signal.reason : "The operation was aborted", "AbortError");
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw getAbortError(signal);
}

class SecMsGecError extends Error {
  serverDate: string | null;
  constructor(message: string, serverDate: string | null) {
    super(message);
    this.name = "SecMsGecError";
    this.serverDate = serverDate;
  }
}

async function openEdgeConnection(signal?: AbortSignal, stopOnAccessDenial = false): Promise<EdgeConn> {
  throwIfAborted(signal);
  const gec = await generateSecMsGec();
  throwIfAborted(signal);
  const cid = connectId();
  const path =
    `${WSS_PATH}?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}` +
    `&ConnectionId=${cid}&Sec-MS-GEC=${gec}` +
    `&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}`;

  const headers = new Headers(headersWithMuid(WSS_HEADERS));
  headers.set("Upgrade", "websocket");
  headers.delete("Sec-WebSocket-Version");
  const response = await fetch(`https://${WSS_HOST}${path}`, { headers, signal });
  const webSocket = (response as Response & { webSocket?: WebSocket | null }).webSocket;
  if (!webSocket) {
    throwIfAborted(signal);
    if (response.status === 429 || response.status === 401 || (stopOnAccessDenial && response.status === 403)) {
      throw new UpstreamRestriction(response.status, response.headers.get("Retry-After"));
    }
    throw new SecMsGecError(
      `WebSocket upgrade failed with status ${response.status}`,
      response.headers.get("date"),
    );
  }
  const connection = new EdgeConn(webSocket, signal);
  try {
    throwIfAborted(signal);
    return connection;
  } catch (error) {
    connection.close();
    throw error;
  }
}

function buildSpeechConfig(boundary: Boundary): string {
  const word = boundary === "WordBoundary" ? "true" : "false";
  const sentence = boundary === "WordBoundary" ? "false" : "true";
  return (
    `X-Timestamp:${dateToString()}\r\n` +
    "Content-Type:application/json; charset=utf-8\r\n" +
    "Path:speech.config\r\n\r\n" +
    '{"context":{"synthesis":{"audio":{"metadataoptions":{' +
    `"sentenceBoundaryEnabled":"${sentence}","wordBoundaryEnabled":"${word}"` +
    '},"outputFormat":"' +
    OUTPUT_FORMAT +
    '"}}}}\r\n'
  );
}

function buildSsmlFrame(
  voice: string,
  rate: string,
  volume: string,
  pitch: string,
  escapedText: Uint8Array,
): string {
  const ssml = mkssml({ voice, rate, volume, pitch }, escapedText);
  const rid = connectId();
  return (
    `X-RequestId:${rid}\r\n` +
    "Content-Type:application/ssml+xml\r\n" +
    `X-Timestamp:${dateToString()}Z\r\n` +
    "Path:ssml\r\n\r\n" +
    ssml
  );
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Synthesizes `text` and yields audio chunks plus boundary metadata. The text
 * is split into <=4096-byte chunks; each chunk opens its own WebSocket
 * connection. Subtitle timestamps are compensated across chunks using the CBR
 * 48 kbps audio byte count. A single 403 (clock skew) is retried after
 * adjusting the skew from the server's Date header.
 */
export async function* synthesize(
  text: string,
  opts: SpeakOptions = {},
): AsyncGenerator<TtsChunk> {
  const voice = normalizeVoice(opts.voice ?? DEFAULT_VOICE);
  const rate = opts.rate ?? "+0%";
  const volume = opts.volume ?? "+0%";
  const pitch = opts.pitch ?? "+0Hz";
  const boundary = opts.boundary ?? "SentenceBoundary";

  const escaped = escapeXml(removeIncompatibleCharacters(text));
  const chunks = [...splitTextByByteLength(escaped, CHUNK_BYTES)];

  let cumulativeAudioBytes = 0;
  let offsetCompensation = 0;

  for (const partialText of chunks) {
    throwIfAborted(opts.signal);
    let chunkAudioBytes = 0;
    let attempt = 0;
    while (true) {
      let conn: EdgeConn | null = null;
      try {
        conn = await openEdgeConnection(opts.signal, opts.stopOnAccessDenial);
        throwIfAborted(opts.signal);
        await conn.sendText(buildSpeechConfig(boundary));
        await conn.sendText(
          buildSsmlFrame(voice, rate, volume, pitch, partialText),
        );

        let audioReceived = false;
        for await (const msg of conn.readMessages(opts.requireTurnEnd === true)) {
          throwIfAborted(opts.signal);
          if (msg.opcode === 0x1) {
            // Text frame: headers + body.
            const text2 = new TextDecoder().decode(msg.payload);
            const sep = text2.indexOf("\r\n\r\n");
            const headStr = text2.slice(0, sep);
            const dataStr = text2.slice(sep + 4);
            const params = parseHeaders(headStr);
            const path = params["Path"];
            if (path === "audio.metadata") {
              const meta = JSON.parse(dataStr) as {
                Metadata: Array<{
                  Type: Boundary;
                  Data: { Offset: number; Duration: number; text: { Text: string } };
                }>;
              };
              for (const m of meta.Metadata) {
                if (m.Type === "WordBoundary" || m.Type === "SentenceBoundary") {
                  throwIfAborted(opts.signal);
                  yield {
                    type: m.Type,
                    offset: m.Data.Offset + offsetCompensation,
                    duration: m.Data.Duration,
                    text: unescapeXml(m.Data.text.Text),
                  };
                }
              }
            }
            // "response", "turn.start" ignored; "turn.end" closes the reader.
          } else if (msg.opcode === 0x2) {
            // Binary frame: [2-byte header length][header][audio].
            if (msg.payload.length < 2) continue;
            const headerLength = (msg.payload[0] << 8) | msg.payload[1];
            if (headerLength > msg.payload.length) continue;
            const headStr = new TextDecoder().decode(
              msg.payload.subarray(2, 2 + headerLength),
            );
            const data = msg.payload.subarray(2 + headerLength);
            const params = parseHeaders(headStr);
            if (params["Path"] !== "audio") continue;
            const contentType = params["Content-Type"];
            if (contentType && contentType !== "audio/mpeg") continue;
            if (!contentType && data.length > 0) continue;
            if (data.length === 0) continue;
            audioReceived = true;
            chunkAudioBytes += data.length;
            throwIfAborted(opts.signal);
            yield { type: "audio", data };
          }
        }

        if (!audioReceived) {
          throw new Error("No audio was received from the service");
        }
        break;
      } catch (e) {
        if (opts.signal?.aborted) throw getAbortError(opts.signal);
        if (attempt === 0 && e instanceof SecMsGecError) {
          adjustClockSkewFromServerDate(e.serverDate);
          attempt++;
          continue;
        }
        throw e;
      } finally {
        conn?.close();
      }
    }

    // CBR offset compensation for the next chunk's subtitle timestamps.
    cumulativeAudioBytes += chunkAudioBytes;
    offsetCompensation = Math.floor(
      (cumulativeAudioBytes * 8 * TICKS_PER_SECOND) / MP3_BITRATE_BPS,
    );
  }
}
