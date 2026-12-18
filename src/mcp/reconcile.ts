import type { Env } from "../env";
import { GenerationRepository, rowToGeneration, type GenerationRecord } from "./generations";
import {
  AUDIO_MIME,
  audioObjectKey,
  deleteObjects,
} from "../mcp-files/storage";
import { DOWNLOAD_TTL_SECONDS } from "./download-generation";

const COMPENSATION_LEASE_SECONDS = 60;
const MAX_RECONCILE_ROWS = 50;

async function head(bucket: R2Bucket, key: string): Promise<R2Object | null | "unavailable"> {
  try { return await bucket.head(key); } catch { return "unavailable"; }
}

async function compensate(repository: GenerationRepository, bucket: R2Bucket, generation: GenerationRecord, now: number): Promise<void> {
  const audioKey = generation.audioKey || audioObjectKey(generation.id);
  const audio = await head(bucket, audioKey);
  if (audio === "unavailable") return;
  if (!audio || Number(audio.size) <= 0) {
    let marked = false;
    try { marked = await repository.markFailed(generation.id, "LEASE_EXPIRED", now, generation.leaseToken); } catch { return; }
    const current = await repository.get(generation.id);
    if (marked || current?.status === "failed" || current?.status === "expired") {
      if (current?.status !== "ready") await deleteObjects(bucket, [
        audioKey,
        generation.subtitleKey || (generation.subtitleFormat ? `mcp-generations/${generation.id}/subtitle.${generation.subtitleFormat}` : null),
      ]);
    }
    return;
  }

  // subtitle_format 在 pending 建立时已持久化。字幕缺失时退款并清理，避免
  // 补偿者把尚未上传完的 audio 单独标记为 ready。
  let subtitleKey = generation.subtitleKey || (generation.subtitleFormat ? `mcp-generations/${generation.id}/subtitle.${generation.subtitleFormat}` : null);
  if (generation.subtitleFormat && subtitleKey) {
    const subtitle = await head(bucket, subtitleKey);
    if (subtitle === "unavailable") return;
    if (!subtitle) {
      let marked = false;
      try { marked = await repository.markFailed(generation.id, "SUBTITLE_MISSING", now, generation.leaseToken); } catch { return; }
      const current = await repository.get(generation.id);
      if (marked || current?.status === "failed" || current?.status === "expired") {
        if (current?.status !== "ready") await deleteObjects(bucket, [audioKey, subtitleKey]);
      }
      return;
    }
  }

  try {
    await repository.markReady({
      id: generation.id,
      audioKey,
      subtitleKey,
      mime: generation.mime || AUDIO_MIME,
      size: Number(audio.size),
      now,
      // pending 尚未发放链接，首次补偿完成时从当前时间开始计算 24 小时。
      expiresAt: now + DOWNLOAD_TTL_SECONDS,
      leaseToken: generation.leaseToken,
    });
  } catch {
    // D1 结果不确定时留给下一轮重读；不要在此处退款或再次写 ready。
  }
}

async function cleanup(repository: GenerationRepository, env: Env, now: number): Promise<void> {
  if (!env.AUTH_DB || !env.MCP_OUTPUTS) return;
  let rows: Array<Record<string, unknown>>;
  try {
    const result = await env.AUTH_DB.prepare(
      `SELECT * FROM mcp_generations
       WHERE (status = 'ready' AND expires_at <= ?)
          OR (status = 'failed' AND (files_deleted_at IS NULL OR expires_at <= ?))
          OR (status = 'expired' AND updated_at <= ?)
       ORDER BY updated_at ASC LIMIT ?`,
    ).bind(now, now, now, MAX_RECONCILE_ROWS).all<Record<string, unknown>>();
    rows = result.results;
  } catch {
    return;
  }
  for (const raw of rows) {
    const generation = rowToGeneration(raw);
    if (generation.status === "ready") {
      try { await repository.markExpired(generation.id, now); } catch { continue; }
    }
    const current = await repository.get(generation.id);
    if (!current || !["failed", "expired"].includes(current.status)) continue;
    const deleted = await deleteObjects(env.MCP_OUTPUTS, [
      current.audioKey || audioObjectKey(current.id),
      current.subtitleKey || (current.subtitleFormat ? `mcp-generations/${current.id}/subtitle.${current.subtitleFormat}` : null),
    ]);
    if (!deleted) continue;
    // failed 状态在其短期 TTL 内仍可被 list_recent_generations 找回；只先删
    // 对象，等元数据过期后再删 D1 行。
    if (current.status === "failed" && current.expiresAt > now) {
      await env.AUTH_DB.prepare("UPDATE mcp_generations SET files_deleted_at = ? WHERE id = ? AND status = 'failed'").bind(now, current.id).run();
      continue;
    }
    // R2 对象确认删除成功后再移除 D1 索引，避免先删索引造成无法重试的孤儿。
    try {
      await env.AUTH_DB.prepare("DELETE FROM mcp_generations WHERE id = ? AND status IN ('failed', 'expired')")
        .bind(current.id).run();
    } catch {
      // 下轮会再次尝试；DELETE 是幂等的。
    }
  }
}

/** 有界处理过期租约及文件清理；可安全重复调度。 */
export async function reconcileMcpGenerations(env: Env): Promise<void> {
  if (!env.AUTH_DB || !env.MCP_OUTPUTS) return;
  const now = Math.floor(Date.now() / 1000);
  const repository = new GenerationRepository(env.AUTH_DB);
  let claimed: GenerationRecord[];
  try { claimed = await repository.claimExpired(now, COMPENSATION_LEASE_SECONDS); } catch { return; }
  for (const generation of claimed.slice(0, MAX_RECONCILE_ROWS)) await compensate(repository, env.MCP_OUTPUTS, generation, now);
  await cleanup(repository, env, now);
}
