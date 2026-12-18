import type { Env } from "../env";
import { freeInputLimit } from "../mcp/free-limits";
import { getSessionCookie, sessionCookie } from "./cookies";
import { appendAuthCookies, clearAuthCookies, jsonError, jsonResponse, publicUser, requireWebRequest, responseForError } from "./http";
import { AuthRepository } from "./repository";
import { SessionService } from "./session";
import { AuthError } from "./types";

interface SessionRouteDependencies {
  repository?: AuthRepository;
  now?: () => number;
}

function sessionService(env: Env, deps: SessionRouteDependencies): SessionService {
  const repository = deps.repository ?? (env.AUTH_DB ? new AuthRepository(env.AUTH_DB) : null);
  if (!repository) throw new AuthError("AUTH_UNAVAILABLE", "Authentication is not configured", 503);
  return new SessionService(repository, deps.now ? { now: deps.now } : undefined);
}

export async function readSession(request: Request, env: Env, deps: SessionRouteDependencies = {}): Promise<Response> {
  if (request.method !== "GET") return jsonError("METHOD_NOT_ALLOWED", `Method ${request.method} is not allowed`, 405, { Allow: "GET, POST" });
  const webError = requireWebRequest(request, env);
  if (webError) return webError;
  const token = getSessionCookie(request);
  let freeMaxCharacters: number | undefined;
  try { freeMaxCharacters = freeInputLimit(env); } catch { /* Invalid quota is surfaced by synthesis routes; account routes stay usable. */ }
  const mode = {
    passwordLogin: true,
    deploymentProfile: "self-hosted" as const,
    freeMaxCharacters,
  };
  if (!token) return jsonResponse({ user: null, ...mode });
  try {
    const service = sessionService(env, deps);
    const result = await service.inspect(token);
    if (result.status === "blocked") return clearAuthCookies(jsonError("ACCOUNT_DISABLED", "This account is disabled", 403), { session: true });
    if (result.status !== "authenticated") return clearAuthCookies(jsonResponse({ user: null, ...mode }), { session: true });
    const response = jsonResponse({ user: publicUser(result.user), ...mode });
    return result.renewed ? appendAuthCookies(response, [sessionCookie(token)]) : response;
  } catch (error) {
    return responseForError(error);
  }
}

export async function logoutSession(request: Request, env: Env, deps: SessionRouteDependencies = {}): Promise<Response> {
  if (request.method !== "POST") return jsonError("METHOD_NOT_ALLOWED", `Method ${request.method} is not allowed`, 405, { Allow: "GET, POST" });
  const webError = requireWebRequest(request, env, true);
  if (webError) return webError;
  const token = getSessionCookie(request);
  if (!token) return clearAuthCookies(new Response(null, { status: 204, headers: { "cache-control": "no-store" } }), { session: true });
  try {
    await sessionService(env, deps).revoke(token);
    return clearAuthCookies(new Response(null, { status: 204, headers: { "cache-control": "no-store" } }), { session: true });
  } catch (error) {
    return responseForError(error);
  }
}
