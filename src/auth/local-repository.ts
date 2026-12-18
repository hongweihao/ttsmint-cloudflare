import { randomToken, sha256Hex } from "./crypto";
import { ABSOLUTE_SESSION_SECONDS, IDLE_SESSION_SECONDS } from "./session";

export interface LocalAccount {
  user_id: string;
  username: string;
  password_hash: string;
  role: "admin" | "member";
  status: "active" | "blocked";
}

export const LOCAL_AUTH_WINDOW = 15 * 60;

export class LocalAccountRepository {
  constructor(private readonly db: D1Database) {}

  find(username: string): Promise<LocalAccount | null> {
    return this.db.prepare(`SELECT p.*, u.status FROM local_passwords p
      JOIN users u ON u.id = p.user_id WHERE p.username = ?`).bind(username).first<LocalAccount>();
  }

  identity(userId: string): Promise<{ username: string; role: LocalAccount["role"] } | null> {
    return this.db.prepare("SELECT username, role FROM local_passwords WHERE user_id = ?")
      .bind(userId).first<{ username: string; role: LocalAccount["role"] }>();
  }

  async initialized(): Promise<boolean> {
    return Boolean(await this.db.prepare("SELECT 1 FROM local_passwords WHERE role = 'admin'").first());
  }

  async reserveAttempt(network: string, username: string, now: number): Promise<boolean> {
    const cutoff = now - LOCAL_AUTH_WINDOW;
    const result = await this.db.prepare(`INSERT INTO local_auth_attempts (network_hash, username, attempted_at)
      SELECT ?, ?, ?
      WHERE (SELECT COUNT(*) FROM local_auth_attempts WHERE network_hash = ? AND attempted_at > ?) < 20
        AND (SELECT COUNT(*) FROM local_auth_attempts WHERE network_hash = ? AND username = ? AND attempted_at > ?) < 5
        AND (SELECT COUNT(*) FROM local_auth_attempts WHERE attempted_at > ?) < 100`)
      .bind(network, username, now, network, cutoff, network, username, cutoff, cutoff).run();
    return result.meta.changes === 1;
  }

  async enroll(username: string, passwordHash: string, now: number, inviteHash: string | null): Promise<string | null> {
    const userId = crypto.randomUUID();
    const eligible = inviteHash === null
      ? "NOT EXISTS (SELECT 1 FROM local_passwords WHERE role = 'admin')"
      : "EXISTS (SELECT 1 FROM local_account_tokens WHERE token_hash = ? AND purpose = 'invite' AND consumed_by IS NULL AND expires_at > ?)";
    const createUser = this.db.prepare(`INSERT INTO users
      (id, email, email_verified, display_name, created_at, updated_at, last_login_at)
      SELECT ?, '', 0, ?, ?, ?, ? WHERE ${eligible}`)
      .bind(userId, username, now, now, now, ...(inviteHash === null ? [] : [inviteHash, now]));
    const createPassword = this.db.prepare(`INSERT INTO local_passwords (user_id, username, password_hash, role)
      SELECT id, ?, ?, ? FROM users WHERE id = ?`)
      .bind(username, passwordHash, inviteHash === null ? "admin" : "member", userId);
    const statements = [createUser, createPassword];
    if (inviteHash !== null) {
      statements.push(this.db.prepare(`UPDATE local_account_tokens SET consumed_by = ?
        WHERE token_hash = ? AND EXISTS (SELECT 1 FROM local_passwords WHERE user_id = ?)`)
        .bind(userId, inviteHash, userId));
    }
    const [, created] = await this.db.batch(statements);
    return created.meta.changes === 1 ? userId : null;
  }

  async issueToken(purpose: "invite" | "reset", targetUserId: string | null, expiresAt: number): Promise<string> {
    const token = randomToken();
    await this.db.prepare(`INSERT INTO local_account_tokens (token_hash, purpose, target_user_id, expires_at)
      VALUES (?, ?, ?, ?)`).bind(await sha256Hex(token), purpose, targetUserId, expiresAt).run();
    return token;
  }

  async createSession(userId: string, expectedPasswordHash: string, now: number): Promise<string | null> {
    const token = randomToken();
    // 密码已被并发更改时，旧密码校验结果无法再签发会话。
    const result = await this.db.prepare(`INSERT INTO sessions
      (token_hash, user_id, created_at, last_seen_at, idle_expires_at, absolute_expires_at)
      SELECT ?, p.user_id, ?, ?, ?, ? FROM local_passwords p
      JOIN users u ON u.id = p.user_id WHERE p.user_id = ? AND p.password_hash = ? AND u.status = 'active'`)
      .bind(await sha256Hex(token), now, now, now + IDLE_SESSION_SECONDS, now + ABSOLUTE_SESSION_SECONDS,
        userId, expectedPasswordHash).run();
    return result.meta.changes === 1 ? token : null;
  }

  async changePassword(userId: string, expectedPasswordHash: string, passwordHash: string): Promise<boolean> {
    const result = await this.db.prepare(`UPDATE local_passwords SET password_hash = ?
      WHERE user_id = ? AND password_hash = ?`).bind(passwordHash, userId, expectedPasswordHash).run();
    // D1 的改动行数也包含密码触发器注销的会话。
    return result.meta.changes > 0;
  }

  async resetPassword(tokenHash: string, username: string, passwordHash: string, now: number): Promise<boolean> {
    const operationId = crypto.randomUUID();
    const [, updated] = await this.db.batch([
      this.db.prepare(`UPDATE local_account_tokens SET consumed_by = ? WHERE token_hash = ?
        AND purpose = 'reset' AND consumed_by IS NULL AND expires_at > ?
        AND target_user_id = (SELECT user_id FROM local_passwords WHERE username = ?)`)
        .bind(operationId, tokenHash, now, username),
      this.db.prepare(`UPDATE local_passwords SET password_hash = ? WHERE user_id = (
        SELECT target_user_id FROM local_account_tokens WHERE token_hash = ? AND consumed_by = ?)`)
        .bind(passwordHash, tokenHash, operationId),
    ]);
    return updated.meta.changes > 0;
  }

  async cleanup(now: number): Promise<void> {
    await this.db.batch([
      this.db.prepare("DELETE FROM local_account_tokens WHERE expires_at <= ?").bind(now),
      this.db.prepare("DELETE FROM local_auth_attempts WHERE attempted_at <= ?").bind(now - LOCAL_AUTH_WINDOW),
    ]);
  }
}
