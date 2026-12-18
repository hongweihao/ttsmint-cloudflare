import { sha256Hex } from "./crypto";
import {
  type AuthUser,
  type DbSessionRow,
  type SessionRecord,
} from "./types";

function mapUser(row: DbSessionRow): AuthUser {
  return {
    id: row.id,
    email: row.email,
    emailVerified: row.email_verified === 1,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    locale: row.locale,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastLoginAt: row.last_login_at,
  };
}

function mapSession(row: DbSessionRow): SessionRecord {
  return {
    tokenHash: row.token_hash,
    userId: row.user_id,
    createdAt: row.session_created_at,
    lastSeenAt: row.last_seen_at,
    idleExpiresAt: row.idle_expires_at,
    absoluteExpiresAt: row.absolute_expires_at,
    revokedAt: row.revoked_at,
    user: mapUser(row),
  };
}

/** Prepared-statement boundary for self-hosted session persistence. */
export class AuthRepository {
  constructor(private readonly db: D1Database) {}

  async createSession(
    tokenHash: string,
    userId: string,
    createdAt: number,
    idleExpiresAt: number,
    absoluteExpiresAt: number,
  ): Promise<void> {
    await this.db
      .prepare(
        "INSERT INTO sessions (token_hash, user_id, created_at, last_seen_at, idle_expires_at, absolute_expires_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .bind(tokenHash, userId, createdAt, createdAt, idleExpiresAt, absoluteExpiresAt)
      .run();
  }

  async findSession(tokenHash: string): Promise<SessionRecord | null> {
    const row = await this.db
      .prepare(
        `SELECT s.token_hash, s.user_id, s.created_at AS session_created_at,
                s.last_seen_at, s.idle_expires_at, s.absolute_expires_at,
                s.revoked_at, u.id, u.email, u.email_verified,
                u.display_name, u.avatar_url, u.locale, u.status,
                u.created_at, u.updated_at, u.last_login_at
           FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE s.token_hash = ?`,
      )
      .bind(tokenHash)
      .first<DbSessionRow>();
    return row ? mapSession(row) : null;
  }

  async touchSession(tokenHash: string, now: number, idleExpiresAt: number): Promise<void> {
    await this.db
      .prepare("UPDATE sessions SET last_seen_at = ?, idle_expires_at = ? WHERE token_hash = ? AND revoked_at IS NULL")
      .bind(now, idleExpiresAt, tokenHash)
      .run();
  }

  async revokeSession(tokenHash: string, revokedAt: number): Promise<void> {
    await this.db
      .prepare("UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL")
      .bind(revokedAt, tokenHash)
      .run();
  }

  async cleanupSessions(now: number): Promise<void> {
    const revokeCutoff = now - 7 * 24 * 60 * 60;
    await this.db
      .prepare(
        "DELETE FROM sessions WHERE absolute_expires_at <= ? OR idle_expires_at <= ? OR (revoked_at IS NOT NULL AND revoked_at <= ?)",
      )
      .bind(now, now, revokeCutoff)
      .run();
  }
}

export async function hashSessionToken(token: string): Promise<string> {
  return sha256Hex(token);
}
