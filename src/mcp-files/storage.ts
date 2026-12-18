/// <reference types="@cloudflare/workers-types" />

export const AUDIO_MIME = "audio/mpeg";
export const SUBTITLE_MIME: Record<"srt" | "vtt", string> = {
  srt: "application/x-subrip; charset=utf-8",
  vtt: "text/vtt; charset=utf-8",
};

export interface StoredGenerationFiles {
  audioKey: string;
  subtitleKey: string | null;
}

/** 对象键只由服务端 generation id 组成，不拼接输入文本。 */
export function audioObjectKey(generationId: string): string {
  return `mcp-generations/${generationId}/audio.mp3`;
}

export function subtitleObjectKey(generationId: string, format: "srt" | "vtt"): string {
  return `mcp-generations/${generationId}/subtitle.${format}`;
}

export function possibleObjectKeys(generationId: string): StoredGenerationFiles[] {
  return [
    { audioKey: audioObjectKey(generationId), subtitleKey: subtitleObjectKey(generationId, "srt") },
    { audioKey: audioObjectKey(generationId), subtitleKey: subtitleObjectKey(generationId, "vtt") },
  ];
}

export async function putAudio(bucket: R2Bucket, key: string, bytes: Uint8Array, filename: string): Promise<void> {
  await bucket.put(key, bytes, {
    httpMetadata: {
      contentType: AUDIO_MIME,
      contentDisposition: `attachment; filename="${filename}"`,
      cacheControl: "private, no-store",
    },
  });
}

export async function putSubtitle(bucket: R2Bucket, key: string, text: string, format: "srt" | "vtt", filename: string): Promise<void> {
  await bucket.put(key, new TextEncoder().encode(text), {
    httpMetadata: {
      contentType: SUBTITLE_MIME[format],
      contentDisposition: `attachment; filename="${filename}"`,
      cacheControl: "private, no-store",
    },
  });
}

/** R2 删除失败时由清理／补偿任务重试；调用方不应因此重新扣费。 */
export async function deleteObjects(bucket: R2Bucket | undefined, keys: Array<string | null | undefined>): Promise<boolean> {
  const actual = keys.filter((key): key is string => Boolean(key));
  if (!bucket || actual.length === 0) return true;
  try {
    await bucket.delete(actual);
    return true;
  } catch {
    return false;
  }
}
