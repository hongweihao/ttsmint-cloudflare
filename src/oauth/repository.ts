import type {
  OAuthAccessRecord,
  OAuthClient,
  OAuthCodeRecord,
  OAuthGrantRecord,
  OAuthRefreshRecord,
  OAuthRequestRecord,
} from "./types";
import { GRANT_ABSOLUTE_TTL_SECONDS } from "./types";
import { parseScopes, scopesToString } from "./validation";

function changes(result: D1Result<unknown> | undefined): number {
  return Number(result?.meta?.changes ?? 0);
}

function clientFromRow(row: Record<string, unknown>): OAuthClient {
  return {
    id: String(row.id),
    ownerUserId: String(row.owner_user_id),
    name: String(row.name),
    redirectUri: String(row.redirect_uri),
    createdAt: Number(row.created_at),
    lastUsedAt: row.last_used_at === null || row.last_used_at === undefined ? null : Number(row.last_used_at),
    revokedAt: row.revoked_at === null || row.revoked_at === undefined ? null : Number(row.revoked_at),
  };
}

function renewalFromRow(row: Record<string, unknown>) {
  return {
    renewalAuthorized: row.renewal_authorized == null ? null : Number(row.renewal_authorized) === 1,
    consentVersion: row.consent_version == null ? null : String(row.consent_version),
    consentedAt: row.consented_at == null ? null : Number(row.consented_at),
  };
}

function requestFromRow(row: Record<string, unknown>): OAuthRequestRecord {
  return {
    ...renewalFromRow(row),
    id: String(row.id),
    clientId: String(row.client_id),
    ownerUserId: String(row.owner_user_id),
    clientName: String(row.client_name),
    browserHash: String(row.browser_hash),
    state: String(row.state),
    redirectUri: String(row.redirect_uri),
    resource: String(row.resource),
    scopes: parseScopes(String(row.scopes)),
    codeChallenge: String(row.code_challenge),
    codeChallengeMethod: "S256",
    createdAt: Number(row.created_at),
    expiresAt: Number(row.expires_at),
    consumedAt: row.consumed_at === null || row.consumed_at === undefined ? null : Number(row.consumed_at),
  };
}

function codeFromRow(row: Record<string, unknown>): OAuthCodeRecord {
  return {
    ...renewalFromRow(row),
    codeHash: String(row.code_hash),
    requestId: String(row.request_id),
    userId: String(row.user_id),
    clientId: String(row.client_id),
    redirectUri: String(row.redirect_uri),
    resource: String(row.resource),
    scopes: parseScopes(String(row.scopes)),
    codeChallenge: String(row.code_challenge),
    createdAt: Number(row.created_at),
    expiresAt: Number(row.expires_at),
    consumedAt: row.consumed_at === null || row.consumed_at === undefined ? null : Number(row.consumed_at),
    userStatus: row.user_status === undefined || row.user_status === null ? undefined : String(row.user_status),
  };
}

function grantFields(row: Record<string, unknown>): OAuthGrantRecord {
  return {
    ...renewalFromRow(row),
    id: String(row.grant_id ?? row.id),
    clientId: String(row.client_id),
    userId: String(row.user_id),
    resource: String(row.resource),
    scopes: parseScopes(String(row.scopes)),
    createdAt: Number(row.grant_created_at ?? row.created_at),
    absoluteExpiresAt: Number(row.absolute_expires_at),
    revokedAt: row.grant_revoked_at !== undefined && row.grant_revoked_at !== null
      ? Number(row.grant_revoked_at)
      : row.revoked_at !== undefined && row.revoked_at !== null ? Number(row.revoked_at) : null,
  };
}

function refreshFromRow(row: Record<string, unknown>): OAuthRefreshRecord {
  return {
    ...grantFields(row),
    tokenHash: String(row.token_hash),
    tokenScopes: parseScopes(String(row.token_scopes ?? row.scopes)),
    tokenCreatedAt: Number(row.token_created_at ?? row.token_created ?? row.created_at),
    tokenExpiresAt: Number(row.token_expires_at ?? row.expires_at),
    tokenConsumedAt: row.token_consumed_at === null || row.token_consumed_at === undefined ? null : Number(row.token_consumed_at),
    parentHash: row.parent_hash === null || row.parent_hash === undefined ? null : String(row.parent_hash),
    userStatus: row.user_status === undefined || row.user_status === null ? undefined : String(row.user_status),
    clientRevokedAt: row.client_revoked_at === null || row.client_revoked_at === undefined ? null : Number(row.client_revoked_at),
  };
}

function accessFromRow(row: Record<string, unknown>): OAuthAccessRecord {
  return {
    ...grantFields(row),
    tokenHash: String(row.token_hash),
    tokenScopes: parseScopes(String(row.token_scopes ?? row.scopes)),
    tokenExpiresAt: Number(row.token_expires_at ?? row.expires_at),
    userStatus: row.user_status === undefined || row.user_status === null ? undefined : String(row.user_status),
    clientRevokedAt: row.client_revoked_at === null || row.client_revoked_at === undefined ? null : Number(row.client_revoked_at),
  };
}

export interface CreateClientInput {
  id: string;
  ownerUserId: string;
  name: string;
  redirectUri: string;
  createdAt: number;
}

export interface CreateRequestInput {
  id: string;
  clientId: string;
  browserHash: string;
  state: string;
  redirectUri: string;
  resource: string;
  scopes: readonly string[];
  codeChallenge: string;
  createdAt: number;
  expiresAt: number;
}

export interface IssueCodeInput {
  renewalAuthorized?: boolean | null;
  consentVersion?: string | null;
  requestId: string;
  browserHash: string;
  userId: string;
  codeHash: string;
  consumeMarker: string;
  now: number;
  codeExpiresAt: number;
}

export interface IssueTokensInput {
  codeHash: string;
  clientId: string;
  redirectUri: string;
  resource: string;
  codeChallenge: string;
  consumeMarker: string;
  now: number;
  grantId: string;
  accessTokenHash: string;
  accessTokenExpiresAt: number;
  refreshTokenHash?: string;
  refreshTokenExpiresAt?: number;
}

export interface RotateRefreshInput {
  refreshTokenHash: string;
  clientId: string;
  resource: string;
  scopes: readonly string[];
  consumeMarker: string;
  now: number;
  accessTokenHash: string;
  accessTokenExpiresAt: number;
  refreshTokenNextHash: string;
  refreshTokenNextExpiresAt: number;
}

/** OAuth 状态和凭证摘要的 D1 持久化边界。 */
export class OAuthRepository {
  constructor(private readonly db: D1Database) {}

  get database(): D1Database {
    return this.db;
  }

  async createClient(input: CreateClientInput): Promise<void> {
    await this.db.prepare(
      `INSERT INTO oauth_clients (id, owner_user_id, name, redirect_uri, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).bind(input.id, input.ownerUserId, input.name, input.redirectUri, input.createdAt).run();
  }

  async findClient(id: string, includeRevoked = true): Promise<OAuthClient | null> {
    const row = await this.db.prepare(
      `SELECT id, owner_user_id, name, redirect_uri, created_at, last_used_at, revoked_at
       FROM oauth_clients WHERE id = ?${includeRevoked ? "" : " AND revoked_at IS NULL"}`,
    ).bind(id).first<Record<string, unknown>>();
    return row ? clientFromRow(row) : null;
  }

  async listClients(ownerUserId: string): Promise<OAuthClient[]> {
    const result = await this.db.prepare(
      `SELECT id, owner_user_id, name, redirect_uri, created_at, last_used_at, revoked_at
       FROM oauth_clients WHERE owner_user_id = ? ORDER BY created_at DESC, id DESC`,
    ).bind(ownerUserId).all<Record<string, unknown>>();
    return result.results.map(clientFromRow);
  }

  async createAuthorizationRequest(input: CreateRequestInput): Promise<void> {
    await this.db.prepare(
      `INSERT INTO oauth_requests
       (id, client_id, browser_hash, state, redirect_uri, resource, scopes, code_challenge, code_challenge_method, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'S256', ?, ?)`,
    ).bind(
      input.id,
      input.clientId,
      input.browserHash,
      input.state,
      input.redirectUri,
      input.resource,
      scopesToString(input.scopes),
      input.codeChallenge,
      input.createdAt,
      input.expiresAt,
    ).run();
  }

  async findAuthorizationRequest(id: string, browserHash?: string): Promise<OAuthRequestRecord | null> {
    const condition = browserHash === undefined ? "r.id = ?" : "r.id = ? AND r.browser_hash = ?";
    const args = browserHash === undefined ? [id] : [id, browserHash];
    const row = await this.db.prepare(
      `SELECT r.id, r.client_id, c.owner_user_id, c.name AS client_name,
              r.browser_hash, r.state, r.redirect_uri, r.resource, r.scopes,
              r.code_challenge, r.code_challenge_method, r.created_at, r.expires_at, r.consumed_at,
              r.renewal_authorized, r.consent_version, r.consented_at
         FROM oauth_requests r JOIN oauth_clients c ON c.id = r.client_id
        WHERE ${condition}`,
    ).bind(...args).first<Record<string, unknown>>();
    return row ? requestFromRow(row) : null;
  }

  /** 浏览器事务消费与唯一授权码在同批次写入，随机标识区分并发胜者。 */
  async issueAuthorizationCode(input: IssueCodeInput): Promise<boolean> {
    const statements = [
      this.db.prepare(
        `UPDATE oauth_requests SET consumed_at = ?, consumed_marker = ?,
              renewal_authorized = ?, consent_version = ?, consented_at = ?
          WHERE id = ? AND browser_hash = ? AND consumed_at IS NULL AND expires_at > ?
            AND EXISTS (SELECT 1 FROM oauth_clients c WHERE c.id = oauth_requests.client_id
                        AND c.owner_user_id = ? AND c.revoked_at IS NULL)`,
      ).bind(input.now, input.consumeMarker,
        input.renewalAuthorized == null ? null : Number(input.renewalAuthorized),
        input.consentVersion ?? null, input.renewalAuthorized == null ? null : input.now,
        input.requestId, input.browserHash, input.now, input.userId),
      this.db.prepare(
        `INSERT INTO oauth_codes
          (code_hash, request_id, user_id, client_id, redirect_uri, resource, scopes, code_challenge, created_at, expires_at, consumed_marker,
           renewal_authorized, consent_version, consented_at)
         SELECT ?, r.id, ?, r.client_id, r.redirect_uri, r.resource, r.scopes, r.code_challenge, ?, ?, NULL,
                r.renewal_authorized, r.consent_version, r.consented_at
           FROM oauth_requests r JOIN oauth_clients c ON c.id = r.client_id
          WHERE r.id = ? AND r.browser_hash = ? AND r.consumed_marker = ?
            AND c.owner_user_id = ? AND c.revoked_at IS NULL`,
      ).bind(
        input.codeHash,
        input.userId,
        input.now,
        input.codeExpiresAt,
        input.requestId,
        input.browserHash,
        input.consumeMarker,
        input.userId,
      ),
    ];
    const result = await this.db.batch(statements);
    return changes(result[0]) === 1 && changes(result[1]) === 1;
  }

  async denyAuthorizationRequest(requestId: string, browserHash: string, userId: string, now: number, consumeMarker: string): Promise<boolean> {
    const result = await this.db.prepare(
      `UPDATE oauth_requests SET consumed_at = ?, consumed_marker = ?
        WHERE id = ? AND browser_hash = ? AND consumed_at IS NULL AND expires_at > ?
          AND EXISTS (SELECT 1 FROM oauth_clients c WHERE c.id = oauth_requests.client_id
                      AND c.owner_user_id = ? AND c.revoked_at IS NULL)`,
    ).bind(now, consumeMarker, requestId, browserHash, now, userId).run();
    return changes(result) === 1;
  }

  async findCode(codeHash: string, includeConsumed = false): Promise<OAuthCodeRecord | null> {
    const row = await this.db.prepare(
      `SELECT o.code_hash, o.request_id, o.user_id, o.client_id, o.redirect_uri, o.resource, o.scopes,
              o.code_challenge, o.created_at, o.expires_at, o.consumed_at, u.status AS user_status,
              o.renewal_authorized, o.consent_version, o.consented_at
         FROM oauth_codes o JOIN users u ON u.id = o.user_id
        WHERE o.code_hash = ?${includeConsumed ? "" : " AND o.consumed_at IS NULL"}`,
    ).bind(codeHash).first<Record<string, unknown>>();
    return row ? codeFromRow(row) : null;
  }

  /** 授权码消费、授权族与令牌创建原子提交，仅本次消费胜者可写入。 */
  async issueTokensForCode(input: IssueTokensInput): Promise<boolean> {
    const hasRefresh = Boolean(input.refreshTokenHash && input.refreshTokenExpiresAt);
    const statements = [
      this.db.prepare(
        `UPDATE oauth_codes SET consumed_at = ?, consumed_marker = ?
          WHERE code_hash = ? AND client_id = ? AND redirect_uri = ? AND resource = ?
            AND code_challenge = ? AND consumed_at IS NULL AND expires_at > ?
            AND EXISTS (SELECT 1 FROM oauth_clients c WHERE c.id = oauth_codes.client_id AND c.revoked_at IS NULL)`,
      ).bind(input.now, input.consumeMarker, input.codeHash, input.clientId, input.redirectUri, input.resource, input.codeChallenge, input.now),
      this.db.prepare(
        `INSERT INTO oauth_grants (id, client_id, user_id, resource, scopes, created_at, absolute_expires_at,
                                  renewal_authorized, consent_version, consented_at)
         SELECT ?, client_id, user_id, resource, scopes, ?, ?, renewal_authorized, consent_version, consented_at
           FROM oauth_codes
          WHERE code_hash = ? AND consumed_marker = ?`,
      ).bind(input.grantId, input.now, input.now + GRANT_ABSOLUTE_TTL_SECONDS, input.codeHash, input.consumeMarker),
      this.db.prepare(
        `INSERT INTO oauth_tokens (token_hash, kind, grant_id, parent_hash, scopes, created_at, expires_at)
         SELECT ?, 'access', id, NULL, scopes, ?, ? FROM oauth_grants WHERE id = ?`,
      ).bind(input.accessTokenHash, input.now, input.accessTokenExpiresAt, input.grantId),
    ];
    if (hasRefresh) {
      statements.push(this.db.prepare(
        `INSERT INTO oauth_tokens (token_hash, kind, grant_id, parent_hash, scopes, created_at, expires_at)
         SELECT ?, 'refresh', id, NULL, scopes, ?, ? FROM oauth_grants WHERE id = ?`,
      ).bind(input.refreshTokenHash!, input.now, input.refreshTokenExpiresAt!, input.grantId));
    }
    statements.push(this.db.prepare("UPDATE oauth_clients SET last_used_at = ? WHERE id = ?").bind(input.now, input.clientId));
    const result = await this.db.batch(statements);
    const required = hasRefresh ? 4 : 3;
    return changes(result[0]) === 1 && changes(result[1]) === 1 && changes(result[2]) === 1 && (!hasRefresh || changes(result[3]) === 1) && changes(result[required]) === 1;
  }

  async findAccessToken(tokenHash: string): Promise<OAuthAccessRecord | null> {
    const row = await this.db.prepare(
      `SELECT t.token_hash, t.scopes AS token_scopes, t.expires_at AS token_expires_at,
              g.id AS grant_id, g.client_id, g.user_id, g.resource, g.scopes,
              g.created_at AS grant_created_at, g.absolute_expires_at,
              g.renewal_authorized, g.consent_version, g.consented_at,
              g.revoked_at AS grant_revoked_at, u.status AS user_status,
              c.revoked_at AS client_revoked_at
         FROM oauth_tokens t
         JOIN oauth_grants g ON g.id = t.grant_id
         JOIN users u ON u.id = g.user_id
         JOIN oauth_clients c ON c.id = g.client_id
        WHERE t.token_hash = ? AND t.kind = 'access'`,
    ).bind(tokenHash).first<Record<string, unknown>>();
    return row ? accessFromRow(row) : null;
  }

  async findRefreshToken(tokenHash: string): Promise<OAuthRefreshRecord | null> {
    const row = await this.db.prepare(
      `SELECT t.token_hash, t.scopes AS token_scopes, t.created_at AS token_created_at, t.expires_at AS token_expires_at,
              t.consumed_at AS token_consumed_at, t.parent_hash,
              g.id AS grant_id, g.client_id, g.user_id, g.resource, g.scopes,
              g.created_at AS grant_created_at, g.absolute_expires_at,
              g.renewal_authorized, g.consent_version, g.consented_at,
              g.revoked_at AS grant_revoked_at, u.status AS user_status,
              c.revoked_at AS client_revoked_at
         FROM oauth_tokens t
         JOIN oauth_grants g ON g.id = t.grant_id
         JOIN users u ON u.id = g.user_id
         JOIN oauth_clients c ON c.id = g.client_id
        WHERE t.token_hash = ? AND t.kind = 'refresh'`,
    ).bind(tokenHash).first<Record<string, unknown>>();
    return row ? refreshFromRow(row) : null;
  }

  /** 刷新令牌消费和后代创建原子提交，防止并发产生多个有效后代。 */
  async rotateRefreshToken(input: RotateRefreshInput): Promise<boolean> {
    const statements = [
      this.db.prepare(
        `UPDATE oauth_tokens SET consumed_at = ?, consumed_marker = ?
          WHERE token_hash = ? AND kind = 'refresh' AND consumed_at IS NULL AND expires_at > ?
            AND grant_id IN (SELECT id FROM oauth_grants WHERE client_id = ? AND resource = ?
                             AND revoked_at IS NULL AND absolute_expires_at > ?)`,
      ).bind(input.now, input.consumeMarker, input.refreshTokenHash, input.now, input.clientId, input.resource, input.now),
      this.db.prepare(
        `INSERT INTO oauth_tokens (token_hash, kind, grant_id, parent_hash, scopes, created_at, expires_at)
         SELECT ?, 'access', grant_id, NULL, ?, ?, ? FROM oauth_tokens
          WHERE token_hash = ? AND consumed_marker = ?`,
      ).bind(input.accessTokenHash, scopesToString(input.scopes), input.now, input.accessTokenExpiresAt, input.refreshTokenHash, input.consumeMarker),
      this.db.prepare(
        `INSERT INTO oauth_tokens (token_hash, kind, grant_id, parent_hash, scopes, created_at, expires_at)
         SELECT ?, 'refresh', grant_id, ?, ?, ?, ? FROM oauth_tokens
          WHERE token_hash = ? AND consumed_marker = ?`,
      ).bind(input.refreshTokenNextHash, input.refreshTokenHash, scopesToString(input.scopes), input.now, input.refreshTokenNextExpiresAt, input.refreshTokenHash, input.consumeMarker),
      this.db.prepare("UPDATE oauth_clients SET last_used_at = ? WHERE id = ?").bind(input.now, input.clientId),
    ];
    const result = await this.db.batch(statements);
    return changes(result[0]) === 1 && changes(result[1]) === 1 && changes(result[2]) === 1 && changes(result[3]) === 1;
  }

  async revokeGrant(grantId: string, now: number): Promise<void> {
    await this.db.prepare("UPDATE oauth_grants SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?").bind(now, grantId).run();
  }

  async touchClient(clientId: string, now: number): Promise<void> {
    await this.db.prepare("UPDATE oauth_clients SET last_used_at = ? WHERE id = ? AND revoked_at IS NULL")
      .bind(now, clientId).run();
  }

  async revokeGrantForToken(clientId: string, tokenHash: string, now: number): Promise<boolean> {
    const result = await this.db.prepare(
      `UPDATE oauth_grants SET revoked_at = COALESCE(revoked_at, ?)
        WHERE client_id = ? AND id IN (SELECT grant_id FROM oauth_tokens WHERE token_hash = ?)`,
    ).bind(now, clientId, tokenHash).run();
    return changes(result) === 1;
  }

  async revokeClient(ownerUserId: string, clientId: string, now: number): Promise<boolean> {
    const exists = await this.db.prepare("SELECT id FROM oauth_clients WHERE id = ? AND owner_user_id = ?")
      .bind(clientId, ownerUserId).first<{ id: string }>();
    if (!exists) return false;
    await this.db.batch([
      this.db.prepare("UPDATE oauth_clients SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ? AND owner_user_id = ?")
        .bind(now, clientId, ownerUserId),
      this.db.prepare("UPDATE oauth_grants SET revoked_at = COALESCE(revoked_at, ?) WHERE client_id = ?")
        .bind(now, clientId),
      this.db.prepare("UPDATE oauth_requests SET consumed_at = COALESCE(consumed_at, ?) WHERE client_id = ?")
        .bind(now, clientId),
    ]);
    return true;
  }

  /** 有界清理过期状态，刷新重放证据保留到授权族绝对到期。 */
  async cleanup(now: number): Promise<number> {
    const consumedCutoff = now - 7 * 24 * 60 * 60;
    const statements = [
      this.db.prepare("DELETE FROM oauth_codes WHERE rowid IN (SELECT rowid FROM oauth_codes WHERE expires_at <= ? OR (consumed_at IS NOT NULL AND consumed_at <= ?) LIMIT 100)")
        .bind(now, consumedCutoff),
      this.db.prepare(`DELETE FROM oauth_requests WHERE rowid IN (
        SELECT r.rowid FROM oauth_requests r
        WHERE (r.expires_at <= ? OR (r.consumed_at IS NOT NULL AND r.consumed_at <= ?))
          AND NOT EXISTS (SELECT 1 FROM oauth_codes c WHERE c.request_id = r.id)
        LIMIT 100)`)
        .bind(now, consumedCutoff),
      this.db.prepare(
        `DELETE FROM oauth_tokens WHERE rowid IN (
          SELECT t.rowid FROM oauth_tokens t
          WHERE t.expires_at <= ? AND (t.kind = 'access' OR t.grant_id IN (SELECT id FROM oauth_grants WHERE absolute_expires_at <= ?))
            AND NOT EXISTS (SELECT 1 FROM oauth_tokens child WHERE child.parent_hash = t.token_hash)
          LIMIT 100
        )`,
      ).bind(now, now),
    ];
    let concatenationSchema: "available" | "missing" | "unknown" = "unknown";
    try {
      const table = await this.db.prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
      ).bind("mcp_audio_concatenations").first<{ name: string }>();
      concatenationSchema = table ? "available" : "missing";
    } catch {
      // On schema lookup errors, leave grants for a later cleanup pass.
    }
    if (concatenationSchema !== "unknown") {
      const generationGrantProtection = `AND NOT EXISTS (SELECT 1 FROM mcp_generations m WHERE m.credential_kind = 'oauth'
              AND m.credential_id = g.id AND (m.status = 'pending' OR (m.status = 'ready' AND m.expires_at > ?)))`;
      const concatenationGrantProtection = concatenationSchema === "available"
        ? `AND NOT EXISTS (SELECT 1 FROM mcp_audio_concatenations m WHERE m.credential_kind = 'oauth'
              AND m.credential_id = g.id AND (
                (m.status IN ('pending','processing') AND m.created_at + 900 > ?)
                OR (m.status = 'ready' AND m.expires_at > ?)))`
        : "";
      statements.push(this.db.prepare(`DELETE FROM oauth_grants WHERE rowid IN (
        SELECT g.rowid FROM oauth_grants g WHERE g.absolute_expires_at <= ?
          AND NOT EXISTS (SELECT 1 FROM oauth_tokens t WHERE t.grant_id = g.id)
          ${generationGrantProtection}
          ${concatenationGrantProtection}
        LIMIT 100)`).bind(...(concatenationSchema === "available" ? [now, now, now, now] : [now, now])));
    }
    const result = await this.db.batch(statements);
    return result.reduce((total, item) => total + changes(item), 0);
  }
}
