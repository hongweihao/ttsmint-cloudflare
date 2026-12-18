export type GenerationCredentialKind = "api_key" | "oauth";
export type GenerationStatus = "pending" | "ready" | "failed" | "expired";

export interface GenerationCredential {
  kind: GenerationCredentialKind;
  userId: string;
  credentialId: string;
}

export interface PendingGenerationInput {
  id: string;
  credentialKind: GenerationCredentialKind;
  credentialId: string;
  leaseExpiresAt: number;
  leaseToken?: string;
  subtitleFormat?: "srt" | "vtt";
  expiresAt: number;
  mime?: string;
}

export interface GenerationRecord {
  id: string;
  userId: string;
  credentialKind: GenerationCredentialKind;
  credentialId: string;
  status: GenerationStatus;
  leaseExpiresAt: number;
  leaseToken: string;
  subtitleFormat: "srt" | "vtt" | null;
  audioKey: string | null;
  subtitleKey: string | null;
  mime: string;
  size: number | null;
  chargedCredits: number;
  readyAt: number | null;
  expiresAt: number;
  failureCode: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface ReadyGenerationInput {
  id: string;
  audioKey: string;
  subtitleKey: string | null;
  mime: string;
  size: number;
  now: number;
  expiresAt: number;
  leaseToken: string;
}

function rowToGeneration(row: Record<string, unknown>): GenerationRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    credentialKind: row.credential_kind as GenerationCredentialKind,
    credentialId: String(row.credential_id),
    status: row.status as GenerationStatus,
    leaseExpiresAt: Number(row.lease_expires_at),
    leaseToken: String(row.lease_token),
    subtitleFormat: row.subtitle_format == null ? null : row.subtitle_format as "srt" | "vtt",
    audioKey: row.audio_key == null ? null : String(row.audio_key),
    subtitleKey: row.subtitle_key == null ? null : String(row.subtitle_key),
    mime: String(row.mime || "audio/mpeg"),
    size: row.size == null ? null : Number(row.size),
    chargedCredits: Number(row.charged_credits),
    readyAt: row.ready_at == null ? null : Number(row.ready_at),
    expiresAt: Number(row.expires_at),
    failureCode: row.failure_code == null ? null : String(row.failure_code),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

function resultChanges(result: unknown): number {
  const meta = (result as { meta?: { changes?: number } } | undefined)?.meta;
  return Number(meta?.changes || 0);
}

/** D1 persistence boundary for MCP download generation records and leases. */
export class GenerationRepository {
  constructor(private readonly db: D1Database) {}

  async get(id: string): Promise<GenerationRecord | null> {
    const row = await this.db.prepare("SELECT * FROM mcp_generations WHERE id = ?")
      .bind(id).first<Record<string, unknown>>();
    return row ? rowToGeneration(row) : null;
  }

  async getForCredential(id: string, credential: GenerationCredential): Promise<GenerationRecord | null> {
    const row = await this.db.prepare(
      `SELECT * FROM mcp_generations
       WHERE id = ? AND user_id = ? AND credential_kind = ? AND credential_id = ?`,
    ).bind(id, credential.userId, credential.kind, credential.credentialId).first<Record<string, unknown>>();
    return row ? rowToGeneration(row) : null;
  }

  async createFreePending(credential: GenerationCredential, generation: PendingGenerationInput, now: number): Promise<void> {
    await this.db.prepare(`INSERT INTO mcp_generations
      (id, user_id, credential_kind, credential_id, status, lease_expires_at, lease_token,
       subtitle_format, mime, charged_credits, expires_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, 0, ?, ?, ?)`)
      .bind(generation.id, credential.userId, credential.kind, credential.credentialId,
        generation.leaseExpiresAt, generation.leaseToken ?? crypto.randomUUID(), generation.subtitleFormat ?? null,
        generation.mime ?? "audio/mpeg", generation.expiresAt, now, now).run();
  }

  async markReady(input: ReadyGenerationInput): Promise<boolean> {
    const result = await this.db.prepare(`UPDATE mcp_generations SET status = 'ready', lease_expires_at = 0,
        audio_key = ?, subtitle_key = ?, mime = ?, size = ?, ready_at = ?, expires_at = ?, updated_at = ?
      WHERE id = ? AND status = 'pending' AND lease_token = ? AND reservation_id IS NULL`)
      .bind(input.audioKey, input.subtitleKey, input.mime, input.size, input.now, input.expiresAt, input.now, input.id, input.leaseToken)
      .run();
    return resultChanges(result) > 0;
  }

  async markFailed(id: string, failureCode: string, now: number, leaseToken: string): Promise<boolean> {
    const generation = await this.get(id);
    if (!generation || generation.status !== "pending" || generation.leaseToken !== leaseToken) return false;
    const result = await this.db.prepare(`UPDATE mcp_generations SET status = 'failed', failure_code = ?, lease_expires_at = 0,
        audio_key = COALESCE(audio_key, ?), subtitle_key = COALESCE(subtitle_key, ?), updated_at = ?
      WHERE id = ? AND status = 'pending' AND lease_token = ? AND reservation_id IS NULL`)
      .bind(failureCode.slice(0, 80), `mcp-generations/${id}/audio.mp3`,
        generation.subtitleFormat ? `mcp-generations/${id}/subtitle.${generation.subtitleFormat}` : null, now, id, leaseToken)
      .run();
    return resultChanges(result) > 0;
  }

  /** Claims expired pending leases so late workers cannot overwrite failed/ready state. */
  async claimExpired(now: number, leaseSeconds = 60): Promise<GenerationRecord[]> {
    const rows = await this.db.prepare(
      `SELECT * FROM mcp_generations
       WHERE status = 'pending' AND lease_expires_at <= ?
       ORDER BY lease_expires_at ASC, created_at ASC LIMIT 50`,
    ).bind(now).all<Record<string, unknown>>();
    const claimed: GenerationRecord[] = [];
    for (const raw of rows.results) {
      const id = String(raw.id);
      const lease = await this.db.prepare(
        `UPDATE mcp_generations SET lease_expires_at = ?, lease_token = ?, updated_at = ?
         WHERE id = ? AND status = 'pending' AND lease_expires_at <= ?`,
      ).bind(now + Math.max(1, leaseSeconds), crypto.randomUUID(), now, id, now).run();
      if (resultChanges(lease) > 0) {
        const current = await this.get(id);
        if (current) claimed.push(current);
      }
    }
    return claimed;
  }

  async extendLease(id: string, leaseToken: string, now: number, leaseSeconds = 60): Promise<boolean> {
    const result = await this.db.prepare(
      `UPDATE mcp_generations SET lease_expires_at = ?, updated_at = ?
       WHERE id = ? AND status = 'pending' AND lease_token = ? AND lease_expires_at >= ?`,
    ).bind(now + Math.max(1, leaseSeconds), now, id, leaseToken, now).run();
    return resultChanges(result) > 0;
  }

  async markExpired(id: string, now: number): Promise<boolean> {
    const result = await this.db.prepare(
      `UPDATE mcp_generations SET status = 'expired', lease_expires_at = 0, updated_at = ?
       WHERE id = ? AND status = 'ready' AND expires_at <= ?`,
    ).bind(now, id, now).run();
    return resultChanges(result) > 0;
  }

  async listForCredential(input: { credential: GenerationCredential; now: number; limit: number; generationId?: string }): Promise<GenerationRecord[]> {
    const args: Array<string | number> = [input.credential.userId, input.credential.kind, input.credential.credentialId, input.now];
    let sql = `SELECT * FROM mcp_generations
      WHERE user_id = ? AND credential_kind = ? AND credential_id = ?
        AND expires_at > ? AND status <> 'expired'`;
    if (input.generationId) {
      sql += " AND id = ?";
      args.push(input.generationId);
    }
    sql += " ORDER BY created_at DESC LIMIT ?";
    args.push(input.limit);
    const rows = await this.db.prepare(sql).bind(...args).all<Record<string, unknown>>();
    return rows.results.map(rowToGeneration);
  }
}

export { rowToGeneration };
