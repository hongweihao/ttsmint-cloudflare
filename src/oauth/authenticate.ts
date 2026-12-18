import type { Env } from "../env";
import type { AuthCheck } from "../auth/middleware";
import { sha256Hex } from "../auth/crypto";
import { OAuthRepository } from "./repository";
import { jsonError } from "../auth/http";
import { expectedResource } from "./validation";
import { isOAuthEnabled } from "./types";
import { oauthOrigin } from "./origin";

const ACCESS_TOKEN_RE = /^tmoa_[A-Za-z0-9_-]{43}$/;

function bearerToken(request: Request): string | null {
  const value = request.headers.get("Authorization")?.trim() || "";
  const match = /^Bearer\s+([^\s]+)$/i.exec(value);
  return match?.[1] || null;
}

function failure(code: string, message: string, status: number): AuthCheck {
  return { ok: false, response: jsonError(code, message, status) };
}

/** 验证用于 MCP 的 OAuth access token。 */
export async function authenticateOAuth(request: Request, env: Env): Promise<AuthCheck> {
  if (!isOAuthEnabled(env)) return failure("temporarily_unavailable", "OAuth is temporarily unavailable.", 503);
  const token = bearerToken(request);
  if (!token || !ACCESS_TOKEN_RE.test(token)) return failure("invalid_token", "Invalid OAuth access token.", 401);
  if (!env.AUTH_DB) return failure("temporarily_unavailable", "OAuth service is temporarily unavailable.", 503);

  let origin: string;
  try {
    origin = oauthOrigin(env);
  } catch (error) {
    return failure("temporarily_unavailable", error instanceof Error ? error.message : "OAuth service is temporarily unavailable.", 503);
  }
  const now = Math.floor(Date.now() / 1000);
  try {
    const repository = new OAuthRepository(env.AUTH_DB);
    const record = await repository.findAccessToken(await sha256Hex(token));
    if (
      !record ||
      record.tokenExpiresAt <= now ||
      record.absoluteExpiresAt <= now ||
      record.revokedAt !== null ||
      record.clientRevokedAt !== undefined && record.clientRevokedAt !== null ||
      record.resource !== expectedResource(origin)
    ) {
      return failure("invalid_token", "Invalid or expired OAuth access token.", 401);
    }
    if (record.userStatus !== "active") return failure("ACCOUNT_DISABLED", "Account is disabled.", 403);
    await repository.touchClient(record.clientId, now);
    return {
      ok: true,
      context: {
        kind: "oauth",
        userId: record.userId,
        clientId: record.clientId,
        grantId: record.id,
        scopes: record.tokenScopes,
        resource: record.resource,
      },
    };
  } catch {
    return failure("temporarily_unavailable", "OAuth service is temporarily unavailable.", 503);
  }
}

export { ACCESS_TOKEN_RE };
