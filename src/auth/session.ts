import { randomToken } from "./crypto";
import { AuthRepository, hashSessionToken } from "./repository";
import { AccountDisabledError, type AuthUser, type SessionState } from "./types";

export const IDLE_SESSION_SECONDS = 30 * 24 * 60 * 60;
export const ABSOLUTE_SESSION_SECONDS = 90 * 24 * 60 * 60;
export const RENEW_AFTER_SECONDS = 24 * 60 * 60;

export interface SessionClock {
  now(): number;
}

const systemClock: SessionClock = { now: () => Math.floor(Date.now() / 1000) };

export interface CreatedSession {
  token: string;
  tokenHash: string;
  createdAt: number;
  idleExpiresAt: number;
  absoluteExpiresAt: number;
}

export class SessionService {
  constructor(
    private readonly repository: AuthRepository,
    private readonly clock: SessionClock = systemClock,
  ) {}

  async create(userId: string): Promise<CreatedSession> {
    const createdAt = this.clock.now();
    const token = randomToken(32);
    const tokenHash = await hashSessionToken(token);
    const idleExpiresAt = createdAt + IDLE_SESSION_SECONDS;
    const absoluteExpiresAt = createdAt + ABSOLUTE_SESSION_SECONDS;
    await this.repository.createSession(tokenHash, userId, createdAt, idleExpiresAt, absoluteExpiresAt);
    return { token, tokenHash, createdAt, idleExpiresAt, absoluteExpiresAt };
  }

  async inspect(token: string | null): Promise<SessionState> {
    if (!token) return { status: "anonymous" };
    const tokenHash = await hashSessionToken(token);
    const record = await this.repository.findSession(tokenHash);
    if (!record) return { status: "expired", reason: "invalid" };
    if (record.revokedAt !== null) return { status: "expired", reason: "revoked" };
    const now = this.clock.now();
    if (now >= record.absoluteExpiresAt) return { status: "expired", reason: "absolute" };
    if (now >= record.idleExpiresAt) return { status: "expired", reason: "idle" };
    if (record.user.status === "blocked") return { status: "blocked", user: record.user };

    const shouldRenew = now - record.lastSeenAt >= RENEW_AFTER_SECONDS;
    if (shouldRenew) {
      const idleExpiresAt = Math.min(now + IDLE_SESSION_SECONDS, record.absoluteExpiresAt);
      await this.repository.touchSession(tokenHash, now, idleExpiresAt);
    }
    return { status: "authenticated", user: record.user, renewed: shouldRenew };
  }

  async revoke(token: string | null): Promise<void> {
    if (!token) return;
    await this.repository.revokeSession(await hashSessionToken(token), this.clock.now());
  }
}

/** A pure expiry helper used by tests and by callers that already have a row. */
export function sessionIsUsable(
  now: number,
  idleExpiresAt: number,
  absoluteExpiresAt: number,
  revokedAt: number | null,
  user: Pick<AuthUser, "status">,
): boolean {
  if (revokedAt !== null || user.status !== "active") return false;
  return now < idleExpiresAt && now < absoluteExpiresAt;
}

export function assertActiveUser(user: AuthUser): void {
  if (user.status === "blocked") throw new AccountDisabledError();
}
