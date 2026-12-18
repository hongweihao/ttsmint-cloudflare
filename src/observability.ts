export type GenerationMetric = {
  success: boolean;
  startedAt: number;
  subtitles: boolean;
  authKind: "session" | "user_api_key" | "oauth";
  errorCode?: string;
};

/**
 * Emits one low-cardinality log record per synthesis attempt. Deliberately
 * excludes input text, voice IDs, account identifiers, request IDs, and media.
 */
export function recordGenerationMetric(metric: GenerationMetric, now = Date.now()): void {
  console.log(JSON.stringify({
    event: "tts_generation",
    success: metric.success,
    duration_ms: Math.max(0, now - metric.startedAt),
    subtitles: metric.subtitles,
    auth_kind: metric.authKind,
    error_code: metric.success ? undefined : metric.errorCode || "UPSTREAM_ERROR",
  }));
}
