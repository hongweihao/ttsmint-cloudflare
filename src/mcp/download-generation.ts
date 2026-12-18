import { resolveSpeechRequest } from "../speech/synthesis";
import type { Env } from "../env";
import { UnknownVoiceError } from "../voices";
import { ValidationError, validateSpeechRequest } from "../validate";
import {
  GenerationRepository,
  type GenerationCredential,
  type GenerationRecord,
} from "./generations";
import {
  AUDIO_MIME,
  deleteObjects,
  audioObjectKey,
  putAudio,
  putSubtitle,
  subtitleObjectKey,
} from "../mcp-files/storage";
import {
  downloadUrl,
  signDownloadCapability,
  signingConfigIsUsable,
} from "../mcp-files/signing";
import { acquireFreeMcpSlot, collectFreeMcpSpeech, McpFreeError, type FreeMcpSlot } from "./free-limits";

export const DOWNLOAD_TTL_SECONDS = 24 * 60 * 60;
export const GENERATION_LEASE_SECONDS = 10 * 60;

export interface DownloadAudioResult {
  url: string;
  mime_type: string;
  filename: string;
  size: number;
}

export interface DownloadSubtitleResult {
  url: string;
  mime_type: string;
  filename: string;
}

export interface DownloadStructuredResult {
  generation_id: string;
  status: "pending" | "ready" | "failed" | "expired";
  charged_credits: number;
  expires_at: string;
  audio?: DownloadAudioResult;
  subtitle?: DownloadSubtitleResult;
  failure_code?: string;
}

export interface McpToolResult {
  isError?: boolean;
  content: Array<{ type: "text"; text: string }>;
  structuredContent?: DownloadStructuredResult | { generations: DownloadStructuredResult[] };
}

const textResult = (text: string, structuredContent?: McpToolResult["structuredContent"]): McpToolResult => ({
  content: [{ type: "text", text }],
  ...(structuredContent ? { structuredContent } : {}),
});

const errorResult = (code: string, message: string): McpToolResult => ({
  isError: true,
  content: [{ type: "text", text: JSON.stringify({ code, message }) }],
});

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

function parseDownloadArgs(args: unknown): { parsed: ReturnType<typeof validateSpeechRequest>; subtitleFormat: "srt" | "vtt" | null } {
  if (!args || typeof args !== "object" || Array.isArray(args)) throw new ValidationError("INVALID_PARAM", "Arguments must be an object.", 400);
  const raw = args as Record<string, unknown>;
  if (raw.delivery !== undefined && raw.delivery !== "download") throw new ValidationError("INVALID_PARAM", "Download orchestration accepts only delivery=download.", 400);
  const parsed = validateSpeechRequest(raw);
  const subtitleFormat = raw.subtitle_format === "srt" || raw.subtitle_format === "vtt" ? raw.subtitle_format : null;
  return { parsed, subtitleFormat };
}

function assertCredential(credential: GenerationCredential): void {
  if ((credential.kind !== "api_key" && credential.kind !== "oauth")
    || typeof credential.userId !== "string" || !/^[A-Za-z0-9_-]{1,200}$/.test(credential.userId)
    || typeof credential.credentialId !== "string" || !/^[A-Za-z0-9_-]{1,200}$/.test(credential.credentialId)) {
    throw new Error("INVALID_CREDENTIAL");
  }
}

function generationFileNames(generationId: string, subtitleFormat?: "srt" | "vtt"): { audio: string; subtitle: string | null } {
  return {
    audio: `ttsmint-${generationId}.mp3`,
    subtitle: subtitleFormat ? `ttsmint-${generationId}.${subtitleFormat}` : null,
  };
}

async function signedFileUrl(env: Env, generation: GenerationRecord, fileKind: "audio" | "subtitle", expiresAt: number): Promise<string> {
  const cap = await signDownloadCapability({
    v: 1,
    generationId: generation.id,
    fileKind,
    expiresAt,
    credentialId: generation.credentialId,
  }, env);
  return downloadUrl(env, generation.id, fileKind, cap);
}

function isoSeconds(seconds: number): string {
  return new Date(seconds * 1000).toISOString();
}

async function resultForGeneration(env: Env, generation: GenerationRecord): Promise<DownloadStructuredResult> {
  const result: DownloadStructuredResult = {
    generation_id: generation.id,
    status: generation.status,
    charged_credits: 0,
    expires_at: isoSeconds(generation.expiresAt),
    ...(generation.failureCode ? { failure_code: generation.failureCode } : {}),
  };
  if (generation.status !== "ready" || !generation.audioKey || generation.size == null) return result;
  const names = generationFileNames(generation.id, generation.subtitleKey?.endsWith(".vtt") ? "vtt" : generation.subtitleKey ? "srt" : undefined);
  result.audio = {
    url: await signedFileUrl(env, generation, "audio", generation.expiresAt),
    mime_type: generation.mime || AUDIO_MIME,
    filename: names.audio,
    size: generation.size,
  };
  if (generation.subtitleKey) {
    const format = generation.subtitleKey.endsWith(".vtt") ? "vtt" : "srt";
    result.subtitle = {
      url: await signedFileUrl(env, generation, "subtitle", generation.expiresAt),
      mime_type: format === "vtt" ? "text/vtt; charset=utf-8" : "application/x-subrip; charset=utf-8",
      filename: names.subtitle!,
    };
  }
  return result;
}

function resultMessage(result: DownloadStructuredResult): string {
  if (result.status === "ready" && result.audio) {
    const lines = [
      "Speech generated with the instance's free quota.",
      `MP3 download link (valid 24 hours): ${result.audio.url}`,
    ];
    if (result.subtitle) lines.push(`Subtitle download link (also valid 24 hours): ${result.subtitle.url}`);
    return lines.join("\n");
  }
  if (result.status === "pending") return "Speech is still being processed. Call list_recent_generations later; do not regenerate.";
  if (result.status === "failed") return "Speech generation failed.";
  return "This download result has expired. Please generate again.";
}

async function downloadResult(env: Env, generation: GenerationRecord): Promise<McpToolResult> {
  const structured = await resultForGeneration(env, generation);
  return textResult(resultMessage(structured), structured);
}

async function readGenerationAfterUncertainCommit(repository: GenerationRepository, id: string): Promise<GenerationRecord | null> {
  try { return await repository.get(id); } catch { return null; }
}

async function failAndRead(repository: GenerationRepository, id: string, code: string, now: number, leaseToken: string): Promise<GenerationRecord | null> {
  try { await repository.markFailed(id, code, now, leaseToken); } catch { /* Reconciler handles uncertain commits. */ }
  return readGenerationAfterUncertainCommit(repository, id);
}

/**
 * Generates speech into private R2 within the instance's free quota and marks
 * the generation record ready once objects are persisted.
 */
async function performDownload(args: unknown, env: Env, credential: GenerationCredential): Promise<McpToolResult> {
  let freeSlot: FreeMcpSlot | undefined;
  try {
    assertCredential(credential);
    if (env.MCP_DOWNLOAD_ENABLED !== "true") return errorResult("DOWNLOAD_DISABLED", "Download delivery is temporarily unavailable. Use inline or try again later.");
    if (!env.AUTH_DB || !env.MCP_OUTPUTS || !signingConfigIsUsable(env)) return errorResult("DOWNLOAD_UNAVAILABLE", "Download delivery is temporarily unavailable.");
    const { parsed, subtitleFormat } = parseDownloadArgs(args);
    const speech = resolveSpeechRequest(parsed, env.LEGACY_VOICE_SUNSET_AT);
    const now = nowSeconds();
    const requestedGenerationId = crypto.randomUUID();
    const repository = new GenerationRepository(env.AUTH_DB);
    const pending = {
      id: requestedGenerationId,
      credentialKind: credential.kind,
      credentialId: credential.credentialId,
      leaseExpiresAt: now + GENERATION_LEASE_SECONDS,
      leaseToken: crypto.randomUUID(),
      subtitleFormat: subtitleFormat ?? undefined,
      expiresAt: now + DOWNLOAD_TTL_SECONDS,
      mime: AUDIO_MIME,
    };
    freeSlot = await acquireFreeMcpSlot(env, credential.userId, parsed.input);
    await repository.createFreePending(credential, pending, now);

    let generation = await repository.get(requestedGenerationId);
    if (!generation) return errorResult("GENERATION_UNAVAILABLE", "Generation record is temporarily unavailable. Try again later.");
    const generationId = generation.id;
    const leaseToken = generation.leaseToken;
    const audioKey = audioObjectKey(generationId);
    const subtitleKey = subtitleFormat ? subtitleObjectKey(generationId, subtitleFormat) : null;

    if (!await repository.extendLease(generationId, leaseToken, nowSeconds(), GENERATION_LEASE_SECONDS)) {
      const current = await repository.get(generationId);
      if (current) return await downloadResult(env, current);
      return errorResult("GENERATION_COMMIT_UNKNOWN", "Generation result is being confirmed. Try again later.");
    }
    const leaseHeartbeat = setInterval(() => {
      void repository.extendLease(generationId, leaseToken, nowSeconds(), GENERATION_LEASE_SECONDS).catch(() => undefined);
    }, 30_000);
    try {
      const { audio, subtitle } = await collectFreeMcpSpeech(speech, subtitleFormat ?? undefined);
      if (!audio.byteLength) throw new Error("NO_AUDIO");
      const names = generationFileNames(generation.id, subtitleFormat || undefined);
      if (!await repository.extendLease(generationId, leaseToken, nowSeconds(), GENERATION_LEASE_SECONDS)) throw new Error("LEASE_FENCED");
      await putAudio(env.MCP_OUTPUTS, audioKey, audio, names.audio);
      if (subtitleFormat && subtitleKey) {
        if (!await repository.extendLease(generationId, leaseToken, nowSeconds(), GENERATION_LEASE_SECONDS)) throw new Error("LEASE_FENCED");
        await putSubtitle(env.MCP_OUTPUTS, subtitleKey, subtitle, subtitleFormat, names.subtitle!);
      }

      try {
        const readyNow = nowSeconds();
        if (!await repository.extendLease(generationId, leaseToken, readyNow, GENERATION_LEASE_SECONDS)) throw new Error("LEASE_FENCED");
        const won = await repository.markReady({
          id: generation.id,
          audioKey,
          subtitleKey,
          mime: AUDIO_MIME,
          size: audio.length,
          now: readyNow,
          expiresAt: readyNow + DOWNLOAD_TTL_SECONDS,
          leaseToken: generation.leaseToken,
        });
        generation = await repository.get(generationId);
        if (!generation) {
          await deleteObjects(env.MCP_OUTPUTS, [audioKey, subtitleKey]);
          return errorResult("GENERATION_UNAVAILABLE", "Generation record is temporarily unavailable. Use the query tool later.");
        }
        if (!won && generation.status !== "ready") {
          if (generation.status === "failed" || generation.status === "expired") await deleteObjects(env.MCP_OUTPUTS, [audioKey, subtitleKey]);
          return await downloadResult(env, generation);
        }
        return await downloadResult(env, generation);
      } catch {
        generation = await readGenerationAfterUncertainCommit(repository, generationId);
        if (generation && generation.status === "ready") return await downloadResult(env, generation);
        if (generation && (generation.status === "failed" || generation.status === "expired")) {
          await deleteObjects(env.MCP_OUTPUTS, [audioKey, subtitleKey]);
          return await downloadResult(env, generation);
        }
        if (generation) return await downloadResult(env, generation);
        return errorResult("GENERATION_COMMIT_UNKNOWN", "Generation result is being confirmed. Use list_recent_generations later.");
      }
    } catch (error) {
      const code = error instanceof Error && error.message === "NO_AUDIO" ? "NO_AUDIO" : "UPSTREAM_OR_STORAGE_ERROR";
      generation = await failAndRead(repository, generationId, code, nowSeconds(), leaseToken);
      if (generation && (generation.status === "failed" || generation.status === "expired")) {
        await deleteObjects(env.MCP_OUTPUTS, [audioKey, subtitleKey]);
        return await downloadResult(env, generation);
      }
      if (generation && generation.status === "ready") return await downloadResult(env, generation);
      return errorResult("GENERATION_COMMIT_UNKNOWN", "Generation result is being confirmed. Use list_recent_generations later.");
    } finally {
      clearInterval(leaseHeartbeat);
    }
  } catch (error) {
    if (error instanceof McpFreeError) return error.toolResult();
    if (error instanceof ValidationError) return errorResult(error.code, error.message);
    if (error instanceof UnknownVoiceError) return errorResult("UNKNOWN_VOICE", error.message);
    if (error instanceof Error && error.message === "INVALID_CREDENTIAL") return errorResult("UNAUTHORIZED", "The current credential is invalid.");
    return errorResult("DOWNLOAD_UNAVAILABLE", "Speech generation is temporarily unavailable. Try again later.");
  } finally {
    await freeSlot?.release();
  }
}

/** Logs only aggregate outcome and duration without inputs, credentials, or URLs. */
export async function generateDownload(args: unknown, env: Env, credential: GenerationCredential): Promise<McpToolResult> {
  const startedAt = Date.now();
  const result = await performDownload(args, env, credential);
  const output = result.structuredContent;
  const outcome = output && "status" in output ? output.status : "unavailable";
  console.log(JSON.stringify({ event: "mcp_download", outcome, duration_ms: Math.max(0, Date.now() - startedAt) }));
  return result;
}

/** Lists unexpired download tasks belonging to the caller's user and credential. */
export async function listRecentGenerations(args: unknown, env: Env, credential: GenerationCredential): Promise<McpToolResult> {
  try {
    assertCredential(credential);
    if (!env.AUTH_DB || !signingConfigIsUsable(env)) return errorResult("DOWNLOAD_UNAVAILABLE", "Download result lookup is temporarily unavailable.");
    if (!args || typeof args !== "object" || Array.isArray(args)) return errorResult("INVALID_PARAM", "Query arguments must be an object.");
    const raw = args as Record<string, unknown>;
    if (Object.keys(raw).some((key) => key !== "limit" && key !== "generation_id")
      || (raw.limit !== undefined && (typeof raw.limit !== "number" || !Number.isInteger(raw.limit) || raw.limit < 1 || raw.limit > 10))
      || (raw.generation_id !== undefined && (typeof raw.generation_id !== "string" || !raw.generation_id || raw.generation_id.length > 160))) {
      return errorResult("INVALID_PARAM", "Invalid query parameters.");
    }
    const now = nowSeconds();
    const generations = await new GenerationRepository(env.AUTH_DB).listForCredential({
      credential,
      now,
      limit: raw.limit === undefined ? 5 : raw.limit,
      generationId: raw.generation_id as string | undefined,
    });
    const structured = { generations: await Promise.all(generations.map((generation) => resultForGeneration(env, generation))) };
    return textResult(JSON.stringify(structured), structured);
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_CREDENTIAL") return errorResult("UNAUTHORIZED", "The current credential is invalid.");
    return errorResult("DOWNLOAD_UNAVAILABLE", "Download result lookup is temporarily unavailable. Try again later.");
  }
}
