import type { Env } from "../env";
import { authenticateRequest, type AuthCheck } from "../auth/middleware";
import {
  clearSessionCookie,
  getCookie,
  getSessionCookie,
  serializeCookie,
} from "../auth/cookies";
import {
  appendCookie,
  appendAuthCookies,
  hasWebClientHeader,
  jsonError,
  jsonResponse,
  readJsonBody,
  requireWebRequest,
  responseForError,
} from "../auth/http";
import { AuthError, type AuthUser } from "../auth/types";
import { SessionService } from "../auth/session";
import { AuthRepository } from "../auth/repository";
import { randomToken, sha256Hex, validBase64UrlToken } from "../auth/crypto";
import { handleOAuthDiscovery } from "./discovery";
import { oauthOrigin } from "./origin";
import { OAuthRepository } from "./repository";
import {
  AUTHORIZATION_CODE_TTL_SECONDS,
  AUTHORIZATION_REQUEST_TTL_SECONDS,
  OAUTH_BROWSER_COOKIE,
  RENEWAL_CONSENT_VERSION,
  OAUTH_BROWSER_COOKIE_MAX_AGE,
  OAuthError,
  isOAuthEnabled,
} from "./types";
import {
  authorizeRedirectUri,
  expectedResource,
  parseScopes,
  validateCodeChallenge,
  validateOpaqueId,
  validateResource,
  validateState,
} from "./validation";
import { enabledOrigin, oauthErrorResponse, oauthSuccessResponse } from "./protocol";
import { handleOAuthRevokeRequest, handleOAuthTokenRequest } from "./tokens";

function redirectResponse(location: string, status = 302): Response {
  return new Response(null, {
    status,
    headers: {
      location,
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
    },
  });
}

function publicClient(client: Awaited<ReturnType<OAuthRepository["findClient"]>>): Record<string, unknown> {
  if (!client) throw new Error("missing OAuth client");
  return {
    id: client.id,
    name: client.name,
    redirectUri: client.redirectUri,
    createdAt: client.createdAt,
    lastUsedAt: client.lastUsedAt,
    revokedAt: client.revokedAt,
  };
}

function browserCookie(request: Request): string | null {
  const value = getCookie(request, OAUTH_BROWSER_COOKIE);
  return value && validBase64UrlToken(value) ? value : null;
}

function setBrowserCookie(response: Response, value: string): Response {
  return appendCookie(response, serializeCookie(OAUTH_BROWSER_COOKIE, value, OAUTH_BROWSER_COOKIE_MAX_AGE));
}

function clearBrowserCookie(response: Response): Response {
  return appendCookie(response, serializeCookie(OAUTH_BROWSER_COOKIE, "", 0));
}

function withSessionRenewal(response: Response, auth: AuthCheck): Response {
  if (!auth.ok || !auth.renewed || !auth.sessionToken) return response;
  return appendAuthCookies(response, [serializeCookie("__Host-ttsmint_session", auth.sessionToken, 30 * 24 * 60 * 60)]);
}

function queryParam(url: URL, name: string, required = true): string | null {
  const values = url.searchParams.getAll(name);
  if (values.length > 1 || (required && values.length !== 1)) throw new OAuthError("invalid_request", "Duplicate or missing OAuth parameter.");
  return values[0] ?? null;
}

function callbackResponse(
  redirectUri: string,
  origin: string,
  params: { code?: string; error?: string; errorDescription?: string; state?: string },
): Response {
  const location = new URL(redirectUri);
  if (params.code) location.searchParams.set("code", params.code);
  if (params.error) location.searchParams.set("error", params.error);
  if (params.errorDescription) location.searchParams.set("error_description", params.errorDescription);
  if (params.state) location.searchParams.set("state", params.state);
  location.searchParams.set("iss", origin);
  return redirectResponse(location.toString());
}

function localAuthorizeError(error: unknown): Response {
  if (error instanceof OAuthError) return oauthErrorResponse(error.code, error.description || error.message, error.status);
  return oauthErrorResponse("temporarily_unavailable", "OAuth service is temporarily unavailable.", 503);
}

function consentCallback(redirectUri: string, origin: string, params: { code?: string; error?: string; errorDescription?: string; state?: string }): Response {
  const callback = callbackResponse(redirectUri, origin, params);
  return oauthSuccessResponse({ redirectUrl: callback.headers.get("location") });
}

async function authorize(request: Request, env: Env): Promise<Response> {
  if (request.method !== "GET") return oauthErrorResponse("invalid_request", "The authorize endpoint accepts GET only.", 405);
  if (!isOAuthEnabled(env)) return oauthErrorResponse("temporarily_unavailable", "OAuth is temporarily unavailable.", 503);
  if (!env.AUTH_DB) return oauthErrorResponse("temporarily_unavailable", "OAuth service is temporarily unavailable.", 503);

  const origin = enabledOrigin(env);
  const url = new URL(request.url);
  let clientId: string | null = null;
  let redirectUri: string | null = null;
  let state: string | null = null;
  try {
    const responseType = queryParam(url, "response_type");
    clientId = queryParam(url, "client_id");
    redirectUri = queryParam(url, "redirect_uri");
    state = queryParam(url, "state");
    const scope = queryParam(url, "scope");
    const resource = queryParam(url, "resource");
    const codeChallenge = queryParam(url, "code_challenge");
    const challengeMethod = queryParam(url, "code_challenge_method");
    if (responseType !== "code") throw new OAuthError("unsupported_response_type", "Only the authorization code grant is supported.");
    if (!validateOpaqueId(clientId) || !validateState(state) || !authorizeRedirectUri(redirectUri)) {
      throw new OAuthError("invalid_request", "Invalid OAuth parameters.");
    }
    const repository = new OAuthRepository(env.AUTH_DB);
    const client = await repository.findClient(clientId, false);
    if (!client) throw new OAuthError("invalid_client", "Unknown client.");
/** 重定向前逐字节匹配完整回调地址，不能只比较前缀。 */
    if (redirectUri !== client.redirectUri) throw new OAuthError("invalid_request", "redirect_uri does not match.");
    if (challengeMethod !== "S256" || !validateCodeChallenge(codeChallenge)) throw new OAuthError("invalid_request", "Invalid PKCE parameters.");
    const scopes = parseScopes(scope ?? "");
    const expected = expectedResource(origin);
    if (!validateResource(resource, expected)) throw new OAuthError("invalid_target", "Resource does not match this server's MCP.");

    const browser = randomToken(32);
    const requestId = randomToken(32);
    const now = Math.floor(Date.now() / 1000);
    await repository.createAuthorizationRequest({
      id: requestId,
      clientId: client.id,
      browserHash: await sha256Hex(browser),
      state,
      redirectUri,
      resource,
      scopes,
      codeChallenge,
      createdAt: now,
      expiresAt: now + AUTHORIZATION_REQUEST_TTL_SECONDS,
    });
    const consent = new URL(`${origin}/oauth/consent/`);
    consent.searchParams.set("request_id", requestId);
    return setBrowserCookie(redirectResponse(consent.toString()), browser);
  } catch (error) {
/** 仅已匹配客户端和完整回调地址的错误可以返回客户端。 */
    if (clientId && redirectUri && authorizeRedirectUri(redirectUri) && validateState(state)) {
      try {
        const client = await new OAuthRepository(env.AUTH_DB).findClient(clientId, true);
        if (client && client.redirectUri === redirectUri && authorizeRedirectUri(client.redirectUri)) {
          const code = error instanceof OAuthError ? error.code : "temporarily_unavailable";
          const description = error instanceof OAuthError ? error.description || error.message : "OAuth service is temporarily unavailable.";
          return callbackResponse(redirectUri, origin, { error: code, errorDescription: description, state });
        }
      } catch {
/** 无法确认回调安全时返回本站错误。 */
      }
    }
    return localAuthorizeError(error);
  }
}

interface OptionalSession {
  user: AuthUser | null;
  renewed: boolean;
  token: string | null;
  blocked: boolean;
}

async function optionalWebSession(request: Request, env: Env): Promise<OptionalSession> {
  const token = getSessionCookie(request);
  if (!token) return { user: null, renewed: false, token: null, blocked: false };
  if (!env.AUTH_DB) throw new OAuthError("temporarily_unavailable", "Authentication service is temporarily unavailable.", 503);
  const result = await new SessionService(new AuthRepository(env.AUTH_DB)).inspect(token);
  if (result.status === "authenticated") return { user: result.user, renewed: result.renewed, token, blocked: false };
  if (result.status === "blocked") return { user: null, renewed: false, token, blocked: true };
  return { user: null, renewed: false, token, blocked: false };
}

async function requiredWebSession(request: Request, env: Env): Promise<{ auth: AuthCheck; user?: AuthUser }> {
  const auth = await authenticateRequest(request, env);
  if (!auth.ok) return { auth };
  if (auth.context.kind !== "session") return { auth: { ok: false, response: jsonError("SESSION_REQUIRED", "Sign in to manage OAuth connections.", 403) } };
  return { auth, user: auth.context.user };
}

async function handleClientManagement(request: Request, env: Env): Promise<Response> {
  if (!env.AUTH_DB) return jsonError("OAUTH_UNAVAILABLE", "OAuth service is temporarily unavailable.", 503);
  oauthOrigin(env);
  const path = new URL(request.url).pathname;
  const isCollection = path === "/account/oauth-clients";
  const isMember = path.startsWith("/account/oauth-clients/") && path.slice("/account/oauth-clients/".length).length > 0;
  if (!isCollection && !isMember) return jsonError("NOT_FOUND", "OAuth client endpoint not found.", 404);
  const webError = requireWebRequest(request, env, request.method !== "GET");
  if (webError) return webError;
  const session = await requiredWebSession(request, env);
  if (!session.auth.ok) return session.auth.response;
  if (!session.user) return jsonError("SESSION_REQUIRED", "Sign in first.", 403);
  const repository = new OAuthRepository(env.AUTH_DB);
  const now = Math.floor(Date.now() / 1000);

  if (request.method === "GET" && isCollection) {
    const clients = await repository.listClients(session.user.id);
    // 账号有效即可用；该字段仅为兼容旧前端缓存保留，下一版删除。
    const eligible = true;
    return withSessionRenewal(jsonResponse({ clients: clients.map(publicClient), eligible, enabled: isOAuthEnabled(env) }), session.auth);
  }
  if (request.method === "DELETE" && isMember) {
    const clientId = path.slice("/account/oauth-clients/".length);
    if (!validateOpaqueId(clientId)) return jsonError("CLIENT_NOT_FOUND", "OAuth client not found.", 404);
    const revoked = await repository.revokeClient(session.user.id, clientId, now);
    if (!revoked) return jsonError("CLIENT_NOT_FOUND", "OAuth client not found.", 404);
    return withSessionRenewal(oauthSuccessResponse({ revoked: true }), session.auth);
  }
  if (request.method !== "POST" || !isCollection) return jsonError("METHOD_NOT_ALLOWED", "Method not allowed.", 405, { Allow: "GET, POST" });
  if (!isOAuthEnabled(env)) return jsonError("OAUTH_UNAVAILABLE", "OAuth is temporarily unavailable.", 503);
  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(request, { code: "INVALID_PARAM", message: "Provide a connection name and ChatGPT redirect URI." });
  } catch (error) {
    return responseForError(error);
  }
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const redirectUri = body.redirect_uri;
  if (name.length < 1 || name.length > 64 || !authorizeRedirectUri(redirectUri)) {
    return jsonError("INVALID_PARAM", "Connection name must be 1 to 64 characters and the redirect URI must be a valid ChatGPT HTTPS URL.", 400);
  }
  const clientId = `tmcl_${randomToken(24)}`;
  const client = {
    id: clientId,
    ownerUserId: session.user.id,
    name,
    redirectUri,
    createdAt: now,
    lastUsedAt: null,
    revokedAt: null,
  };
  try {
    await repository.createClient(client);
  } catch (error) {
    if (error instanceof Error && error.message.includes("OAUTH_CLIENT_LIMIT")) {
      return jsonError("OAUTH_CLIENT_LIMIT", "Each user can keep at most 5 active connections; revoke an existing connection first.", 409);
    }
    throw error;
  }
  return withSessionRenewal(jsonResponse({ client: publicClient(client), client_id: clientId, token_endpoint_auth_method: "none" }, 201), session.auth);
}

async function consentDetails(request: Request, env: Env): Promise<Response | null> {
  const path = new URL(request.url).pathname;
/** 带斜杠路径提供静态页，脚本携带网页标记请求无斜杠 JSON 接口。 */
  if (path === "/oauth/consent/") return null;
  if (path !== "/oauth/consent" || request.method !== "GET") return null;
  if (!hasWebClientHeader(request)) return null;
  if (!isOAuthEnabled(env)) return oauthErrorResponse("temporarily_unavailable", "OAuth is temporarily unavailable.", 503);
  if (!env.AUTH_DB) return oauthErrorResponse("temporarily_unavailable", "OAuth service is temporarily unavailable.", 503);
  try {
    enabledOrigin(env);
    const url = new URL(request.url);
    const requestId = queryParam(url, "request_id");
    if (!validateOpaqueId(requestId, 128)) throw new OAuthError("invalid_request", "Invalid authorization transaction.");
    const browser = browserCookie(request);
    if (!browser) throw new OAuthError("invalid_request", "Authorization transaction expired or browser mismatch.");
    const repository = new OAuthRepository(env.AUTH_DB);
    const record = await repository.findAuthorizationRequest(requestId, await sha256Hex(browser));
    const now = Math.floor(Date.now() / 1000);
    const client = record ? await repository.findClient(record.clientId, false) : null;
    if (!record || !client || record.expiresAt <= now || record.consumedAt !== null) throw new OAuthError("invalid_request", "Authorization transaction expired or already used.");
    const session = await optionalWebSession(request, env);
    const user = session.user;
    const authenticated = Boolean(user);
    const owner = Boolean(user && user.id === record.ownerUserId);
    // eligible 语义改为“当前会话是否是该连接的属主”，供授权页判断是否展示授权按钮。
    const eligible = owner;
    const body = {
      authenticated,
      eligible,
      ownerMatches: !user || owner,
      renewalConsentVersion: RENEWAL_CONSENT_VERSION,
      clientName: record.clientName,
      scopes: record.scopes,
      expiresAt: record.expiresAt,
      ...(env.LOCAL_AUTH_ENABLED === "true" ? { passwordLogin: true } : {}),
      ...(user ? { user: { id: user.id, email: user.email,
        ...(env.LOCAL_AUTH_ENABLED === "true" ? { displayName: user.displayName } : {}),
      } } : {}),
    };
    let response = jsonResponse(body);
    if (session.renewed && session.token) response = appendCookie(response, serializeCookie("__Host-ttsmint_session", session.token, 30 * 24 * 60 * 60));
    if (!authenticated && session.token) response = appendCookie(response, clearSessionCookie());
    return response;
  } catch (error) {
    return localAuthorizeError(error);
  }
}

async function consentDecision(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return oauthErrorResponse("invalid_request", "The consent endpoint accepts POST only.", 405);
  if (!isOAuthEnabled(env)) return oauthErrorResponse("temporarily_unavailable", "OAuth is temporarily unavailable.", 503);
  if (!env.AUTH_DB) return oauthErrorResponse("temporarily_unavailable", "OAuth service is temporarily unavailable.", 503);
  const webError = requireWebRequest(request, env, true);
  if (webError) return webError;
  const session = await requiredWebSession(request, env);
  if (!session.auth.ok) return session.auth.response;
  if (!session.user) return jsonError("SESSION_REQUIRED", "Sign in first.", 403);
  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(request, { code: "INVALID_REQUEST", message: "Provide the authorization transaction and decision." });
  } catch (error) {
    return responseForError(error);
  }
  const requestId = body.request_id;
  const decision = body.decision;
  if (!validateOpaqueId(requestId, 128) || (decision !== "allow" && decision !== "deny")) {
    return jsonError("INVALID_REQUEST", "Invalid authorization transaction or decision.", 400);
  }
  // Cached legacy forms omit both fields; never infer new permission from them.
  const explicitRenewal = Object.prototype.hasOwnProperty.call(body, "connection_duration")
    || Object.prototype.hasOwnProperty.call(body, "consent_version");
  if (explicitRenewal && (
    (body.connection_duration !== "long" && body.connection_duration !== "short")
    || body.consent_version !== RENEWAL_CONSENT_VERSION
  )) return jsonError("INVALID_REQUEST", "Invalid connection duration or consent version.", 400);
  const browser = browserCookie(request);
  if (!browser) return jsonError("OAUTH_REQUEST_INVALID", "Authorization transaction expired or browser mismatch.", 400);
  const repository = new OAuthRepository(env.AUTH_DB);
  const record = await repository.findAuthorizationRequest(requestId, await sha256Hex(browser));
  const now = Math.floor(Date.now() / 1000);
  const client = record ? await repository.findClient(record.clientId, false) : null;
  if (!record || !client || record.expiresAt <= now || record.consumedAt !== null) return jsonError("OAUTH_REQUEST_INVALID", "Authorization transaction expired or already used.", 400);
  if (record.ownerUserId !== session.user.id) return jsonError("OAUTH_REQUEST_INVALID", "This account is not authorized to complete this authorization.", 403);
  const origin = enabledOrigin(env);
  if (decision === "deny") {
    const consumed = await repository.denyAuthorizationRequest(requestId, await sha256Hex(browser), session.user.id, now, randomToken(32));
    if (!consumed) return jsonError("OAUTH_REQUEST_INVALID", "Authorization transaction already used or expired.", 400);
    return withSessionRenewal(clearBrowserCookie(consentCallback(record.redirectUri, origin, {
      error: "access_denied",
      errorDescription: "The user denied the request.",
      state: record.state,
    })), session.auth);
  }
  const code = `tmco_${randomToken(32)}`;
  const issued = await repository.issueAuthorizationCode({
    requestId,
    browserHash: await sha256Hex(browser),
    userId: session.user.id,
    codeHash: await sha256Hex(code),
    consumeMarker: randomToken(32),
    now,
    codeExpiresAt: now + AUTHORIZATION_CODE_TTL_SECONDS,
    renewalAuthorized: explicitRenewal ? body.connection_duration === "long" : null,
    consentVersion: explicitRenewal ? RENEWAL_CONSENT_VERSION : null,
  });
  if (!issued) return jsonError("OAUTH_REQUEST_INVALID", "Authorization transaction already used or expired.", 400);
  return withSessionRenewal(clearBrowserCookie(consentCallback(record.redirectUri, origin, { code, state: record.state })), session.auth);
}

/** OAuth 路由入口，其他路径交回 Worker。 */
export async function handleOAuthRequest(request: Request, env: Env): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  const discovery = handleOAuthDiscovery(request, env);
  if (discovery) return discovery;
  if (path === "/oauth/authorize") {
    try {
      return await authorize(request, env);
    } catch (error) {
      return localAuthorizeError(error);
    }
  }
  if (path === "/oauth/token") return handleOAuthTokenRequest(request, env);
  if (path === "/oauth/revoke") return handleOAuthRevokeRequest(request, env);
  if (path === "/oauth/consent" || path === "/oauth/consent/") {
    const details = await consentDetails(request, env);
    if (details) return details;
    if ((request.method === "GET" || request.method === "HEAD") && !hasWebClientHeader(request)) return null;
    if (path === "/oauth/consent" && request.method === "POST") return consentDecision(request, env).catch(localAuthorizeError);
    return oauthErrorResponse("invalid_request", "Method not allowed.", 405);
  }
  if (path === "/account/oauth-clients" || path.startsWith("/account/oauth-clients/")) {
    try {
      return await handleClientManagement(request, env);
    } catch (error) {
      if (error instanceof AuthError) return jsonError(error.code, error.message, error.status);
      return jsonError("OAUTH_UNAVAILABLE", "OAuth service is temporarily unavailable.", 503);
    }
  }
  if (path.startsWith("/oauth/") || path.startsWith("/account/oauth-clients/")) {
    return oauthErrorResponse("not_found", "OAuth endpoint not found", 404);
  }
  return null;
}

/** 定时清理入口，持久化层限制每批处理数量。 */
export async function cleanupOAuth(env: Env, now = Math.floor(Date.now() / 1000)): Promise<number> {
  if (!env.AUTH_DB) return 0;
  return new OAuthRepository(env.AUTH_DB).cleanup(now);
}

export { handleOAuthTokenRequest, handleOAuthRevokeRequest };
