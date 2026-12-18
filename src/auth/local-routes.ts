import type { Env } from "../env";
import { networkHash } from "./network";
import { clearSessionCookie, sessionCookie } from "./cookies";
import { sha256Hex, timingSafeEqual, validBase64UrlToken, validSecretString } from "./crypto";
import { appendCookie, jsonError, jsonResponse, requireWebRequest } from "./http";
import { LOCAL_AUTH_WINDOW, LocalAccountRepository } from "./local-repository";
import { hashLocalPassword, normalizeUsername, validPassword, verifyLocalPassword } from "./local-password";
import { authenticateRequest } from "./middleware";

const PATH = "/auth/local/";
const POST_ACTIONS = new Set(["setup", "login", "register", "reset", "change-password", "invite", "reset-token"]);
const MAX_BODY_BYTES = 4096;
const RESET_TTL = 60 * 60;
const INVITE_TTL = 24 * 60 * 60;
const invalidCredentials = () => jsonError("INVALID_CREDENTIALS", "Incorrect username or password.", 401);
const invalidToken = () => jsonError("INVALID_TOKEN", "This code is invalid, expired, or already used.", 400);

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  let bytes = 0;
  let body = "";
  const decoder = new TextDecoder("utf-8", { fatal: true });
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        void reader.cancel().catch(() => undefined);
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
    const parsed: unknown = JSON.parse(body + decoder.decode());
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

async function signIn(repository: LocalAccountRepository, userId: string, username: string, passwordHash: string, now: number) {
  const token = await repository.createSession(userId, passwordHash, now);
  return token ? appendCookie(jsonResponse({ username }), sessionCookie(token)) : invalidCredentials();
}

export async function handleLocalAuthRequest(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(PATH)) return null;
  const action = url.pathname.slice(PATH.length);
  if (env.LOCAL_AUTH_ENABLED !== "true" || (action !== "status" && !POST_ACTIONS.has(action))) {
    return jsonError("NOT_FOUND", "Authentication endpoint not found.", 404);
  }
  const method = action === "status" ? "GET" : "POST";
  if (request.method !== method) return jsonError("METHOD_NOT_ALLOWED", "This request method is not allowed.", 405, { Allow: method });
  const webError = requireWebRequest(request, env, method === "POST");
  if (webError) return webError;
  const pepper = env.LOCAL_AUTH_PEPPER?.trim() ?? "";
  if (!env.AUTH_DB || !validSecretString(pepper) || env.PUBLIC_ORIGIN !== url.origin) {
    return jsonError("AUTH_UNAVAILABLE", "Account service is temporarily unavailable.", 503);
  }

  const repository = new LocalAccountRepository(env.AUTH_DB);
  const now = Math.floor(Date.now() / 1000);
  try {
    if (action === "status") {
      const auth = await authenticateRequest(request, env);
      const account = auth.ok && auth.context.kind === "session" ? await repository.identity(auth.context.user.id) : null;
      return jsonResponse({ initialized: await repository.initialized(), account });
    }

    const body = await readBody(request);
    if (!body) return jsonError("INVALID_BODY", "Send a JSON object no larger than 4 KiB.", 400);
    if (action === "invite" || action === "reset-token" || action === "change-password") {
      const auth = await authenticateRequest(request, env);
      if (!auth.ok) return auth.response;
      if (auth.context.kind !== "session") return jsonError("SESSION_REQUIRED", "Sign in on the website to continue.", 403);
      const userId = auth.context.user.id;
      const identity = await repository.identity(userId);
      if (!identity) return jsonError("SESSION_REQUIRED", "Sign in with an account on this instance.", 403);
      if (action !== "change-password") {
        if (identity.role !== "admin") return jsonError("ADMIN_REQUIRED", "Only administrators can do this.", 403);
        if (action === "invite") {
          const expiresAt = now + INVITE_TTL;
          return jsonResponse({ token: await repository.issueToken("invite", null, expiresAt), expires_at: expiresAt }, 201);
        }
        const username = normalizeUsername(body.username);
        const account = username && await repository.find(username);
        if (!account) return jsonError("ACCOUNT_NOT_FOUND", "Account not found.", 404);
        const expiresAt = now + RESET_TTL;
        return jsonResponse({ token: await repository.issueToken("reset", account.user_id, expiresAt), expires_at: expiresAt }, 201);
      }
      if (!validPassword(body.password) || !validPassword(body.current_password)) return jsonError("INVALID_PASSWORD", "Use a password with at least 12 characters.", 400);
      const limit = await reserveAttempt(request, repository, identity.username, now, pepper);
      if (limit) return limit;
      const account = await repository.find(identity.username);
      if (!account || !await verifyLocalPassword(body.current_password, account.password_hash, pepper)) return invalidCredentials();
      const updated = await repository.changePassword(userId, account.password_hash, await hashLocalPassword(body.password, pepper));
      return updated ? appendCookie(jsonResponse({ updated: true }), clearSessionCookie()) : invalidCredentials();
    }

    const username = normalizeUsername(body.username);
    if (!username || !validPassword(body.password)) return jsonError("INVALID_ACCOUNT", "Use a username of 3–32 characters starting with a letter or number. It can include periods, underscores, or hyphens. Use a password with at least 12 characters.", 400);
    const limit = await reserveAttempt(request, repository, username, now, pepper);
    if (limit) return limit;

    if (action === "login") {
      const account = await repository.find(username);
      const valid = await verifyLocalPassword(body.password, account?.password_hash, pepper);
      if (!account || !valid || account.status !== "active") return invalidCredentials();
      return await signIn(repository, account.user_id, username, account.password_hash, now);
    }

    const rawToken = typeof body.token === "string" ? body.token : "";
    let token = rawToken;
    if (action === "setup") {
      const setupToken = env.LOCAL_AUTH_SETUP_TOKEN?.trim() ?? "";
      token = rawToken.trim();
      if (!validSecretString(setupToken) || !validSecretString(token) || !timingSafeEqual(token, setupToken)) {
        return invalidToken();
      }
    } else if (!validBase64UrlToken(token)) {
      return invalidToken();
    }
    const passwordHash = await hashLocalPassword(body.password, pepper);
    const committedAt = Math.floor(Date.now() / 1000);
    if (action === "reset") {
      const updated = await repository.resetPassword(await sha256Hex(token), username, passwordHash, committedAt);
      return updated ? jsonResponse({ updated: true }) : invalidToken();
    }

    const userId = await repository.enroll(username, passwordHash, committedAt, action === "setup" ? null : await sha256Hex(token));
    if (!userId) return action === "setup" ? jsonError("ALREADY_INITIALIZED", "An administrator account already exists.", 409) : invalidToken();
    return await signIn(repository, userId, username, passwordHash, committedAt);
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed: local_passwords.username")) {
      return jsonError("USERNAME_TAKEN", "This username is already taken.", 409);
    }
    return jsonError("AUTH_UNAVAILABLE", "Account service is temporarily unavailable.", 503);
  }
}

async function reserveAttempt(request: Request, repository: LocalAccountRepository, username: string, now: number, pepper: string) {
  const url = new URL(request.url);
  const loopback = url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  // 固定时间窗内使用相同网络摘要，避免跨 UTC 午夜时跳过限额。
  const network = await networkHash(request.headers.get("CF-Connecting-IP") ?? (loopback ? "127.0.0.1" : null), "local-auth", pepper);
  if (!network) return jsonError("AUTH_UNAVAILABLE", "Unable to verify this connection.", 503);
  if (await repository.reserveAttempt(network, username, now)) return null;
  return jsonError("RATE_LIMIT", "Too many attempts. Try again later.", 429, { "Retry-After": String(LOCAL_AUTH_WINDOW) });
}
