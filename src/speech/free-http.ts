import { sessionCookie } from "../auth/cookies";
import { appendCookie, jsonError, jsonResponse } from "../auth/http";
import { authenticateRequest } from "../auth/middleware";
import type { Env } from "../env";
import { readBoundedJson } from "../http-body";
import { acquireFreeMcpSlot, collectFreeMcpSpeech, McpFreeError } from "../mcp/free-limits";
import { authenticateMcp } from "../mcp/keys";
import { recordGenerationMetric } from "../observability";
import { parseReaderTtsParameters, ReaderTtsProtocolError, READER_TTS_MAX_BODY_BYTES } from "./openai-request";
import { ValidationError, validateSpeechRequest } from "../validate";
import { UnknownVoiceError } from "../voices";
import { bytesToBase64, resolveSpeechRequest } from "./synthesis";

/** 自建实例中，网页、个人 Key 和 MCP 共享账号配额。 */
export async function handleFreeSpeech(request: Request, env: Env, subtitles: boolean): Promise<Response> {
  const auth = request.headers.has("Authorization") ? await authenticateMcp(request, env) : await authenticateRequest(request, env);
  if (!auth.ok) return auth.response;
  const context = auth.context;
  if (context.kind !== "session" && context.kind !== "user_api_key") {
    return jsonError("UNAUTHORIZED", "Sign in or provide a personal API key", 401);
  }

  let body: unknown;
  try { body = await readBoundedJson(request, READER_TTS_MAX_BODY_BYTES); }
  catch (error) {
    return error instanceof RangeError ? jsonError("REQUEST_TOO_LARGE", "Request body exceeds 64 KiB", 413)
      : jsonError("INVALID_PARAM", "Request body must be JSON", 400);
  }
  const userId = context.kind === "session" ? context.user.id : context.userId;
  try {
    // 标准 OpenAI 客户端沿用现有 model、voice 和 instructions 参数映射。
    const readerInput = context.kind === "user_api_key" && !subtitles ? parseReaderTtsParameters(body) : null;
    const webInput = readerInput ? null : resolveSpeechRequest(validateSpeechRequest(body), env.LEGACY_VOICE_SUNSET_AT);
    const speech = readerInput ? { ...readerInput, voice: readerInput.providerVoice } : webInput!;
    if (!speech.input.trim()) return jsonError("INVALID_PARAM", "input must not be empty", 400);
    const format = subtitles ? webInput?.subtitle_format : undefined;
    const slot = await acquireFreeMcpSlot(env, userId, speech.input);
    const startedAt = Date.now();
    try {
      const output = await collectFreeMcpSpeech(speech, format);
      recordGenerationMetric({ startedAt, success: true, subtitles, authKind: context.kind });
      const response = format ? jsonResponse({ audio_content_base64: bytesToBase64(output.audio),
        subtitle_format: format, subtitle_content: output.subtitle })
        : new Response(output.audio, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
      return auth.renewed && auth.sessionToken ? appendCookie(response, sessionCookie(auth.sessionToken)) : response;
    } catch {
      recordGenerationMetric({ startedAt, success: false, subtitles, authKind: context.kind, errorCode: "UPSTREAM_ERROR" });
      return jsonError("UPSTREAM_ERROR", "Speech generation failed", 502);
    } finally { await slot.release(); }
  } catch (error) {
    if (error instanceof ValidationError || error instanceof ReaderTtsProtocolError) return jsonError(error.code, error.message, error.status);
    if (error instanceof UnknownVoiceError) return jsonError("UNKNOWN_VOICE", error.message, 400);
    if (error instanceof McpFreeError) {
      if (error.retryAfterSeconds !== undefined) return jsonError(error.code, error.message, 429, { "Retry-After": String(error.retryAfterSeconds) });
      return jsonError(error.code, error.message, error.code === "TEXT_TOO_LONG" ? 413 : 503);
    }
    return jsonError("GENERATION_UNAVAILABLE", "Speech generation is temporarily unavailable", 503);
  }
}
