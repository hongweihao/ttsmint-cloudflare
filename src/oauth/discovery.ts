import type { Env } from "../env";
import { jsonResponse } from "../auth/http";
import { OAUTH_SCOPES, isOAuthEnabled } from "./types";
import { expectedResource } from "./validation";
import { oauthOrigin } from "./origin";

function metadataResponse(body: Record<string, unknown>): Response {
  return jsonResponse(body, 200, {
    "cache-control": "no-store",
    "referrer-policy": "no-referrer",
  });
}

export function protectedResourceMetadata(origin: string): Record<string, unknown> {
  const issuer = origin;
  return {
    resource: expectedResource(origin),
    authorization_servers: [issuer],
    scopes_supported: [...OAUTH_SCOPES],
    bearer_methods_supported: ["header"],
  };
}

export function authorizationServerMetadata(origin: string): Record<string, unknown> {
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/oauth/token`,
    revocation_endpoint: `${origin}/oauth/revoke`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: ["none"],
    code_challenge_methods_supported: ["S256"],
    scopes_supported: [...OAUTH_SCOPES],
    authorization_response_iss_parameter_supported: true,
  };
}

/** 公开发现入口，未知路径交给 Worker 路由。 */
export function handleOAuthDiscovery(request: Request, env: Env): Response | null {
  if (request.method !== "GET") return null;
  const path = new URL(request.url).pathname;
  if (
    path !== "/.well-known/oauth-protected-resource/mcp" &&
    path !== "/.well-known/oauth-protected-resource" &&
    path !== "/.well-known/oauth-authorization-server"
  ) return null;
  if (!isOAuthEnabled(env)) return null;
  try {
    const origin = oauthOrigin(env);
    if (path === "/.well-known/oauth-authorization-server") return metadataResponse(authorizationServerMetadata(origin));
    return metadataResponse(protectedResourceMetadata(origin));
  } catch (error) {
    const body = error instanceof Error ? error.message : "OAuth service is temporarily unavailable.";
    return jsonResponse({ error: "server_error", error_description: body }, 503, { "referrer-policy": "no-referrer" });
  }
}
