export type UserStatus = "active" | "blocked";

export interface AuthUser {
  id: string;
  email: string;
  emailVerified: boolean;
  displayName: string | null;
  avatarUrl: string | null;
  locale: string;
  status: UserStatus;
  createdAt: number;
  updatedAt: number;
  lastLoginAt: number;
}

export interface SessionRecord {
  tokenHash: string;
  userId: string;
  createdAt: number;
  lastSeenAt: number;
  idleExpiresAt: number;
  absoluteExpiresAt: number;
  revokedAt: number | null;
  user: AuthUser;
}

export type SessionState =
  | { status: "anonymous" }
  | { status: "expired"; reason: "missing" | "invalid" | "revoked" | "idle" | "absolute" }
  | { status: "blocked"; user: AuthUser }
  | { status: "authenticated"; user: AuthUser; renewed: boolean };

export type AuthContext =
  | { kind: "user_api_key"; userId: string; keyId?: string }
  | { kind: "oauth"; userId: string; clientId: string; grantId: string; scopes: string[]; resource: string }
  | { kind: "session"; user: AuthUser };

export class AuthError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "AuthError";
    this.code = code;
    this.status = status;
  }
}

export class AccountDisabledError extends AuthError {
  constructor() {
    super("ACCOUNT_DISABLED", "This account is disabled", 403);
  }
}

export interface DbUserRow {
  id: string;
  email: string;
  email_verified: number;
  display_name: string | null;
  avatar_url: string | null;
  locale: string;
  status: UserStatus;
  created_at: number;
  updated_at: number;
  last_login_at: number;
}

export interface DbSessionRow extends DbUserRow {
  token_hash: string;
  user_id: string;
  session_created_at: number;
  last_seen_at: number;
  idle_expires_at: number;
  absolute_expires_at: number;
  revoked_at: number | null;
}
