import type { Env } from "../env";
import { clearSessionCookie, getSessionCookie } from "./cookies";
import { jsonError, hasWebClientHeader, originMatches } from "./http";
import { AuthRepository } from "./repository";
import { SessionService } from "./session";
import type { AuthContext } from "./types";

export type AuthCheck =
  | { ok: true; context: AuthContext; renewed?: boolean; sessionToken?: string }
  | { ok: false; response: Response };

function withClearedCookie(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.append("Set-Cookie", clearSessionCookie());
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

/** Validates a same-origin web session cookie against D1. */
export async function authenticateRequest(request: Request, env: Env): Promise<AuthCheck> {
  const sessionToken = getSessionCookie(request);
  if (!sessionToken) {
    return { ok: false, response: jsonError("UNAUTHORIZED", "Invalid or missing authentication", 401) };
  }
  if (!hasWebClientHeader(request)) {
    return { ok: false, response: jsonError("UNAUTHORIZED", "Invalid or missing authentication", 401) };
  }
  if (request.method !== "GET" && !originMatches(request, env)) {
    return { ok: false, response: jsonError("CSRF_FORBIDDEN", "Request origin is not allowed", 403) };
  }
  if (!env.AUTH_DB) {
    return { ok: false, response: jsonError("AUTH_UNAVAILABLE", "Authentication is temporarily unavailable", 503) };
  }
  try {
    const state = await new SessionService(new AuthRepository(env.AUTH_DB)).inspect(sessionToken);
    if (state.status === "blocked") {
      return { ok: false, response: jsonError("ACCOUNT_DISABLED", "This account is disabled", 403) };
    }
    if (state.status !== "authenticated") {
      return { ok: false, response: withClearedCookie(jsonError("SESSION_EXPIRED", "Your session has expired", 401)) };
    }
    return {
      ok: true,
      context: { kind: "session", user: state.user },
      renewed: state.renewed,
      sessionToken,
    };
  } catch {
    return { ok: false, response: jsonError("AUTH_UNAVAILABLE", "Authentication is temporarily unavailable", 503) };
  }
}

export function requireAuthenticated(check: AuthCheck): AuthContext | Response {
  return check.ok ? check.context : check.response;
}
