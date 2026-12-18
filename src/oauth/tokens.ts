import type { Env } from "../env";
import { randomToken, sha256Hex } from "../auth/crypto";
import { OAuthRepository } from "./repository";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  GRANT_ABSOLUTE_TTL_SECONDS,
  OAuthError,
  REFRESH_TOKEN_IDLE_TTL_SECONDS,
  isOAuthEnabled,
} from "./types";
import { expectedResource, parseScopes, scopesToString, validateOpaqueId, verifyPkce } from "./validation";
import { enabledOrigin, formParam, oauthErrorResponse, oauthSuccessResponse, readFormBody, requestOriginAllowed } from "./protocol";

const REFRESH_TOKEN_RE = /^tmor_[A-Za-z0-9_-]{43}$/;

function protocolFailure(error: unknown): Response {
  if (error instanceof OAuthError) return oauthErrorResponse(error.code, error.description || error.message, error.status);
  return oauthErrorResponse("temporarily_unavailable", "The OAuth service is temporarily unavailable.", 503);
}

function generatedAccessToken(): string {
  return `tmoa_${randomToken(32)}`;
}

function generatedRefreshToken(): string {
  return `tmor_${randomToken(32)}`;
}

function tokenResponse(
  accessToken: string,
  scopes: readonly string[],
  refreshToken: string | null,
  expiresIn = ACCESS_TOKEN_TTL_SECONDS,
): Response {
  return oauthSuccessResponse({
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: expiresIn,
    scope: scopesToString(scopes),
    ...(refreshToken ? { refresh_token: refreshToken } : {}),
  });
}

function validText(value: string | null, max: number): value is string {
  return value !== null && value.length > 0 && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value);
}

async function authorizationCodeGrant(form: URLSearchParams, env: Env, repository: OAuthRepository, now: number): Promise<Response> {
  const clientId = formParam(form, "client_id");
  const code = formParam(form, "code");
  const redirectUri = formParam(form, "redirect_uri");
  const verifier = formParam(form, "code_verifier");
  const resource = formParam(form, "resource");
  if (!validateOpaqueId(clientId) || !validText(code, 4096) || !validText(redirectUri, 2048) || !validText(resource, 2048)) {
    throw new OAuthError("invalid_request", "Invalid authorization code request parameters.");
  }
  const origin = enabledOrigin(env);
  if (resource !== expectedResource(origin)) throw new OAuthError("invalid_target", "Resource does not match this server's MCP.");
  const client = await repository.findClient(clientId, false);
  if (!client) throw new OAuthError("invalid_client", "Unknown client.");
  if (redirectUri !== client.redirectUri) throw new OAuthError("invalid_grant", "Invalid authorization code.");
  const record = await repository.findCode(await sha256Hex(code), true);
  if (
    !record ||
    record.consumedAt !== null ||
    record.expiresAt <= now ||
    record.clientId !== client.id ||
    record.redirectUri !== redirectUri ||
    record.resource !== resource
  ) throw new OAuthError("invalid_grant", "Invalid or expired authorization code.");
  if (record.userStatus !== undefined && record.userStatus !== "active") throw new OAuthError("invalid_grant", "Account is disabled.");
  if (!(await verifyPkce(verifier ?? "", record.codeChallenge))) throw new OAuthError("invalid_grant", "PKCE verification failed.");

  const accessToken = generatedAccessToken();
  // Explicit consent takes precedence; NULL preserves legacy scope-based issuance.
  const renewalAuthorized = record.renewalAuthorized ?? record.scopes.includes("offline_access");
  const refreshToken = renewalAuthorized ? generatedRefreshToken() : null;
  const issued = await repository.issueTokensForCode({
    codeHash: record.codeHash,
    clientId: client.id,
    redirectUri,
    resource,
    codeChallenge: record.codeChallenge,
    consumeMarker: randomToken(32),
    now,
    grantId: crypto.randomUUID(),
    accessTokenHash: await sha256Hex(accessToken),
    accessTokenExpiresAt: now + ACCESS_TOKEN_TTL_SECONDS,
    ...(refreshToken
      ? {
          refreshTokenHash: await sha256Hex(refreshToken),
          refreshTokenExpiresAt: Math.min(now + REFRESH_TOKEN_IDLE_TTL_SECONDS, now + GRANT_ABSOLUTE_TTL_SECONDS),
        }
      : {}),
  });
  if (!issued) throw new OAuthError("invalid_grant", "Authorization code already used or expired.");
  return tokenResponse(accessToken, record.scopes, refreshToken);
}

async function refreshGrant(form: URLSearchParams, env: Env, repository: OAuthRepository, now: number): Promise<Response> {
  const clientId = formParam(form, "client_id");
  const refreshToken = formParam(form, "refresh_token");
  const resource = formParam(form, "resource");
  const requestedScope = formParam(form, "scope", false);
  if (!validateOpaqueId(clientId) || !refreshToken || !REFRESH_TOKEN_RE.test(refreshToken) || !validText(resource, 2048)) {
    throw new OAuthError("invalid_request", "Invalid refresh request parameters.");
  }
  const origin = enabledOrigin(env);
  if (resource !== expectedResource(origin)) throw new OAuthError("invalid_target", "Resource does not match this server's MCP.");
  const client = await repository.findClient(clientId, false);
  if (!client) throw new OAuthError("invalid_client", "Unknown client.");
  const record = await repository.findRefreshToken(await sha256Hex(refreshToken));
  if (!record || record.clientId !== client.id || record.resource !== resource) throw new OAuthError("invalid_grant", "Invalid refresh token.");
  if (record.tokenConsumedAt !== null) {
/** 确认令牌属于当前客户端后，重放旧刷新令牌撤销整个授权族。 */
    await repository.revokeGrant(record.id, now);
    throw new OAuthError("invalid_grant", "Refresh token has been replayed.");
  }
  if (
    record.tokenExpiresAt <= now ||
    record.absoluteExpiresAt <= now ||
    record.revokedAt !== null ||
    record.userStatus !== undefined && record.userStatus !== "active" ||
    record.clientRevokedAt !== undefined && record.clientRevokedAt !== null
  ) throw new OAuthError("invalid_grant", "Invalid or expired refresh token.");

  let scopes = record.tokenScopes;
  if (requestedScope !== null) {
    scopes = parseScopes(requestedScope);
    const original = new Set(record.tokenScopes);
    if (scopes.some((scope) => !original.has(scope))) throw new OAuthError("invalid_scope", "Requested scope cannot be expanded.");
  }
  const accessToken = generatedAccessToken();
  const nextRefreshToken = generatedRefreshToken();
  const accessTokenExpiresAt = Math.min(now + ACCESS_TOKEN_TTL_SECONDS, record.absoluteExpiresAt);
  const issued = await repository.rotateRefreshToken({
    refreshTokenHash: record.tokenHash,
    clientId: client.id,
    resource,
    scopes,
    consumeMarker: randomToken(32),
    now,
    accessTokenHash: await sha256Hex(accessToken),
    accessTokenExpiresAt,
    refreshTokenNextHash: await sha256Hex(nextRefreshToken),
    refreshTokenNextExpiresAt: Math.min(now + REFRESH_TOKEN_IDLE_TTL_SECONDS, record.absoluteExpiresAt),
  });
  if (!issued) {
/** 并发败者重新读取同客户端和 resource 的消费结果，确认重放后撤销授权族。 */
    const raced = await repository.findRefreshToken(await sha256Hex(refreshToken));
    if (raced && raced.clientId === client.id && raced.resource === resource && raced.tokenConsumedAt !== null) {
      await repository.revokeGrant(raced.id, now);
    }
    throw new OAuthError("invalid_grant", "Refresh token already used or expired.");
  }
  return tokenResponse(accessToken, scopes, nextRefreshToken, accessTokenExpiresAt - now);
}

/** 授权码和刷新令牌换发端点。 */
export async function handleOAuthTokenRequest(request: Request, env: Env): Promise<Response> {
  let grantType: "authorization_code" | "refresh_token" | "unknown" = "unknown";
  // Only fixed protocol categories are logged. Never include request bodies,
  // tokens, client/account IDs, exception messages, or callback/download URLs.
  const finish = (response: Response, errorCode?: string): Response => {
    const knownErrors = ["invalid_request", "invalid_client", "invalid_grant", "invalid_target", "invalid_scope", "unsupported_grant_type", "temporarily_unavailable"];
    console.log(JSON.stringify({ event: "oauth_token", grant_type: grantType, status_code: response.status,
      ...(errorCode ? { error_code: knownErrors.includes(errorCode) ? errorCode : "temporarily_unavailable" } : {}) }));
    return response;
  };
  if (request.method !== "POST") return finish(oauthErrorResponse("invalid_request", "OAuth token endpoint accepts POST only.", 405), "invalid_request");
  if (!isOAuthEnabled(env)) return finish(oauthErrorResponse("temporarily_unavailable", "OAuth is temporarily unavailable.", 503), "temporarily_unavailable");
  if (!env.AUTH_DB) return finish(oauthErrorResponse("temporarily_unavailable", "OAuth service is temporarily unavailable.", 503), "temporarily_unavailable");
  if (!requestOriginAllowed(request, env)) return finish(oauthErrorResponse("invalid_request", "Untrusted request origin.", 403), "invalid_request");
  try {
    const form = await readFormBody(request);
    if (request.headers.has("Authorization") || form.has("client_secret")) throw new OAuthError("invalid_client", "Only the secretless none authentication method is supported.");
    const requestedGrant = formParam(form, "grant_type");
    if (requestedGrant === "authorization_code" || requestedGrant === "refresh_token") grantType = requestedGrant;
    const repository = new OAuthRepository(env.AUTH_DB);
    const now = Math.floor(Date.now() / 1000);
    if (grantType === "authorization_code") return finish(await authorizationCodeGrant(form, env, repository, now));
    if (grantType === "refresh_token") return finish(await refreshGrant(form, env, repository, now));
    throw new OAuthError("unsupported_grant_type", "Unsupported grant type.");
  } catch (error) {
    return finish(protocolFailure(error), error instanceof OAuthError ? error.code : "temporarily_unavailable");
  }
}

/** 撤销端点对未知或不匹配令牌统一返回 200。 */
export async function handleOAuthRevokeRequest(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return oauthErrorResponse("invalid_request", "OAuth revoke endpoint accepts POST only.", 405);
  if (!env.AUTH_DB) return oauthErrorResponse("temporarily_unavailable", "OAuth service is temporarily unavailable.", 503);
  if (!requestOriginAllowed(request, env)) return oauthErrorResponse("invalid_request", "Untrusted request origin.", 403);
  try {
    const form = await readFormBody(request);
    if (request.headers.has("Authorization") || form.has("client_secret")) throw new OAuthError("invalid_client", "Only the secretless none authentication method is supported.");
    const clientId = formParam(form, "client_id");
    const token = formParam(form, "token");
    formParam(form, "token_type_hint", false);
    if (!validateOpaqueId(clientId) || !validText(token, 4096)) throw new OAuthError("invalid_request", "Invalid revocation request parameters.");
    const client = await new OAuthRepository(env.AUTH_DB).findClient(clientId, true);
    if (client && token) {
      const tokenHash = await sha256Hex(token);
      await new OAuthRepository(env.AUTH_DB).revokeGrantForToken(client.id, tokenHash, Math.floor(Date.now() / 1000));
    }
    return oauthSuccessResponse(null, 200);
  } catch (error) {
    return protocolFailure(error);
  }
}

export { REFRESH_TOKEN_RE };
