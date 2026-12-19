import { handleAgentReadyRequest } from "./agent-ready/routes";
import { jsonError } from "./auth/http";
import { LocalAccountRepository } from "./auth/local-repository";
import { handleLocalAuthRequest } from "./auth/local-routes";
import { AuthRepository } from "./auth/repository";
import { logoutSession, readSession } from "./auth/session-routes";
import type { Env } from "./env";
import { handleMcpFilesRequest } from "./mcp-files/routes";
import { generateDownload, listRecentGenerations } from "./mcp/download-generation";
import { cleanupFreeMcpAttempts } from "./mcp/free-limits";
import { handleMcpKeys } from "./mcp/keys";
import { reconcileMcpGenerations } from "./mcp/reconcile";
import { handleMcpRequest } from "./mcp/routes";
import { authenticateOAuth } from "./oauth/authenticate";
import { cleanupOAuth, handleOAuthRequest } from "./oauth/routes";
import { handleFreeSpeech } from "./speech/free-http";
import { handleVoiceCatalog } from "./voice-catalog/route";
import { handleVoicePreview } from "./voice-previews/route";
import { serveWebAsset } from "./web-assets";

function selfHostedEnvironment(bindings: Env): Env {
  return {
    ...bindings,
    DEPLOYMENT_PROFILE: "self-hosted",
    LOCAL_AUTH_ENABLED: "true",
    MCP_FREE_ENABLED: "true",
    VOICE_PREVIEW_LAZY_ENABLED: "false",
  };
}

function isDisabledRoute(pathname: string): boolean {
  let path: string;
  try {
    path = decodeURIComponent(pathname).replace(/^\/(?:zh|ja|ko|es)(?=\/)/u, "");
  } catch {
    return true;
  }
  return /^\/(?:pricing|billing|webhooks|account\/billing|v1\/audio\/preview|v1\/guest|mcp\/concatenations)(?:\/|$)/u.test(path);
}

function handleHealth(request: Request, path: string): Response | null {
  if (path !== "/health" && path !== "/healthz") return null;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonError("METHOD_NOT_ALLOWED", "Method not allowed.", 405, { Allow: "GET, HEAD" });
  }
  return new Response(request.method === "HEAD" ? null : JSON.stringify({ status: "ok" }), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

function withTransportSecurity(response: Response, url: URL): Response {
  if (url.protocol !== "https:" || response.headers.has("strict-transport-security")) return response;
  const headers = new Headers(response.headers);
  headers.set("strict-transport-security", "max-age=31536000; includeSubDomains");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function routeSelfHosted(request: Request, bindings: Env, ctx?: ExecutionContext): Promise<Response> {
  const env = selfHostedEnvironment(bindings);
  const url = new URL(request.url);
  const path = url.pathname;
  const health = handleHealth(request, path);
  if (health) return health;
  if (isDisabledRoute(path)) return jsonError("NOT_FOUND", "Endpoint not found.", 404);
  const agentReady = await handleAgentReadyRequest(request, env, path);
  if (agentReady) return agentReady;
  if (path === "/auth/session") return readSession(request, env);
  if (path === "/auth/logout") return logoutSession(request, env);
  if (path.startsWith("/auth/")) {
    return await handleLocalAuthRequest(request, env) ?? jsonError("NOT_FOUND", "Authentication endpoint not found.", 404);
  }
  const oauth = await handleOAuthRequest(request, env);
  if (oauth) return oauth;
  const keys = await handleMcpKeys(request, env);
  if (keys) return keys;
  const files = await handleMcpFilesRequest(request, env);
  if (files) return files;
  const mcp = await handleMcpRequest(request, env, undefined, { authenticateOAuth, generateDownload, listRecentGenerations }, ctx);
  if (mcp) return mcp;
  if (request.method === "POST") {
    if (path === "/v1/audio/speech") return handleFreeSpeech(request, env, false);
    if (path === "/v1/audio/speech_subtitles") return handleFreeSpeech(request, env, true);
  }
  return handleVoiceCatalog(request, env, path) ?? await handleVoicePreview(request, env) ?? await serveWebAsset(request, env, path);
}

export default {
  async fetch(request: Request, bindings: Env, ctx?: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    try {
      return withTransportSecurity(await routeSelfHosted(request, bindings, ctx), url);
    } catch {
      console.error(JSON.stringify({ event: "unhandled_error", path: url.pathname }));
      return withTransportSecurity(jsonError("INTERNAL_ERROR", "Internal server error.", 500), url);
    }
  },

  async scheduled(controller: ScheduledController, bindings: Env): Promise<void> {
    const env = selfHostedEnvironment(bindings);
    if (!env.AUTH_DB) return;
    const now = Math.floor(Date.now() / 1000);
    const tasks = controller.cron === "* * * * *" ? {
      mcp_reconcile: reconcileMcpGenerations(env),
      oauth_cleanup: cleanupOAuth(env),
    } : {
      session_cleanup: new AuthRepository(env.AUTH_DB).cleanupSessions(now),
      local_account_cleanup: new LocalAccountRepository(env.AUTH_DB).cleanup(now),
      mcp_usage_cleanup: cleanupFreeMcpAttempts(env.AUTH_DB, now),
    };
    const operations = Object.keys(tasks);
    const outcomes = await Promise.allSettled(Object.values(tasks));
    outcomes.forEach((outcome, index) => {
      if (outcome.status === "rejected") console.error(JSON.stringify({ event: "scheduled_failure", operation: operations[index] }));
    });
  },
} satisfies ExportedHandler<Env>;
