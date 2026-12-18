import type { AuthUser } from "../auth/types";

export const OAUTH_SCOPES = [
  "voices:read",
  "speech:generate",
  "generations:read",
  "offline_access",
] as const;

export type OAuthScope = (typeof OAUTH_SCOPES)[number];
export const RENEWAL_CONSENT_VERSION = "2026-11-03";
export const OAUTH_RESOURCE_PATH = "/mcp";
export const ACCESS_TOKEN_TTL_SECONDS = 2 * 60 * 60;
export const AUTHORIZATION_REQUEST_TTL_SECONDS = 10 * 60;
export const AUTHORIZATION_CODE_TTL_SECONDS = 60;
export const REFRESH_TOKEN_IDLE_TTL_SECONDS = 15 * 24 * 60 * 60;
// New grants end 15 days after creation; refresh rotation cannot move this limit.
export const GRANT_ABSOLUTE_TTL_SECONDS = 15 * 24 * 60 * 60;
export const OAUTH_BROWSER_COOKIE = "__Host-ttsmint_oauth_browser";
export const OAUTH_BROWSER_COOKIE_MAX_AGE = AUTHORIZATION_REQUEST_TTL_SECONDS;
export const MAX_OAUTH_BODY_BYTES = 32 * 1024;

export interface OAuthClient {
  id: string;
  ownerUserId: string;
  name: string;
  redirectUri: string;
  createdAt: number;
  lastUsedAt: number | null;
  revokedAt: number | null;
}

/** NULL/absent metadata denotes a legacy scope-based decision, never an upgrade. */
export interface OAuthRenewalConsent {
  renewalAuthorized?: boolean | null;
  consentVersion?: string | null;
  consentedAt?: number | null;
}

export interface OAuthRequestRecord extends OAuthRenewalConsent {
  id: string;
  clientId: string;
  ownerUserId: string;
  clientName: string;
  browserHash: string;
  state: string;
  redirectUri: string;
  resource: string;
  scopes: string[];
  codeChallenge: string;
  codeChallengeMethod: "S256";
  createdAt: number;
  expiresAt: number;
  consumedAt: number | null;
}

export interface OAuthCodeRecord extends OAuthRenewalConsent {
  codeHash: string;
  requestId: string;
  userId: string;
  clientId: string;
  redirectUri: string;
  resource: string;
  scopes: string[];
  codeChallenge: string;
  createdAt: number;
  expiresAt: number;
  consumedAt: number | null;
  userStatus?: string;
}

export interface OAuthGrantRecord extends OAuthRenewalConsent {
  id: string;
  clientId: string;
  userId: string;
  resource: string;
  scopes: string[];
  createdAt: number;
  absoluteExpiresAt: number;
  revokedAt: number | null;
}

export interface OAuthAccessRecord extends OAuthGrantRecord {
  tokenHash: string;
  tokenScopes: string[];
  tokenExpiresAt: number;
  userStatus?: string;
  clientRevokedAt?: number | null;
}

export interface OAuthRefreshRecord extends OAuthGrantRecord {
  tokenHash: string;
  tokenScopes: string[];
  tokenCreatedAt: number;
  tokenExpiresAt: number;
  tokenConsumedAt: number | null;
  parentHash: string | null;
  userStatus?: string;
  clientRevokedAt?: number | null;
}

/** 供 MCP 使用的认证身份；与 auth/types.ts 中的联合成员保持同构。 */
export interface OAuthIdentity {
  kind: "oauth";
  userId: string;
  clientId: string;
  grantId: string;
  scopes: string[];
  resource: string;
}

export interface OAuthUserDetails {
  authenticated: boolean;
  /** 当前会话是否是该连接的属主；MCP/OAuth 通道已不再要求付费订阅，账号有效即可用。 */
  eligible: boolean;
  clientName: string;
  scopes: string[];
  user?: Pick<AuthUser, "id" | "email">;
  expiresAt: number;
}

export class OAuthError extends Error {
  readonly code: string;
  readonly status: number;
  readonly description?: string;
  readonly safeRedirect: boolean;

  constructor(
    code: string,
    description: string,
    status = 400,
    options: { safeRedirect?: boolean } = {},
  ) {
    super(description);
    this.name = "OAuthError";
    this.code = code;
    this.status = status;
    this.description = description;
    this.safeRedirect = options.safeRedirect ?? false;
  }
}

export function isOAuthEnabled(env: { MCP_OAUTH_ENABLED?: string }): boolean {
  return env.MCP_OAUTH_ENABLED === "true";
}
