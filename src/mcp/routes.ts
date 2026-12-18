import { getPublicOrigin, jsonError, jsonResponse } from "../auth/http";
import type { Env } from "../env";
import { isOAuthEnabled, OAUTH_SCOPES } from "../oauth/types";
import { authenticateMcp } from "./keys";
import { AUDIO_PLAYER_URI, AUDIO_PLAYER_MIME, audioPlayerResource } from "./player";
import { readMcpBody, rpcError, rpcResult } from "./protocol";
import { authorizationScopesForTool, callMcpTool, toolScopes, toolsFor,
  type McpExtensions, type SpeechHandler } from "./tools";

export type { McpExtensions } from "./tools";

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];

export async function handleMcpRequest(request: Request, env: Env, speech: SpeechHandler | undefined, extensions?: McpExtensions,
  _ctx?: Pick<ExecutionContext, "waitUntil">): Promise<Response | null> {
  if (new URL(request.url).pathname !== "/mcp") return null;
  const origin = request.headers.get("Origin");
  if (origin && origin !== getPublicOrigin(request, env)) return jsonError("FORBIDDEN", "Untrusted request origin.", 403);
  if (request.method !== "POST") return jsonError("METHOD_NOT_ALLOWED", "Use POST to call the MCP endpoint.", 405, { Allow: "POST" });
  const version = request.headers.get("MCP-Protocol-Version");
  if (version && !VERSIONS.includes(version)) return jsonError("UNSUPPORTED_VERSION", "Unsupported MCP protocol version.", 400);
  if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) return jsonError("UNSUPPORTED_MEDIA_TYPE", "Request body must be JSON.", 415);
  const accept = request.headers.get("Accept") || "";
  if (!accept.includes("application/json") || !accept.includes("text/event-stream")) return jsonError("NOT_ACCEPTABLE", "Accept must include application/json and text/event-stream.", 406);
  let body: unknown;
  try { body = await readMcpBody(request); }
  catch (error) { return error instanceof RangeError ? rpcError(null, -32600, "Request body exceeds 64 KiB.", 413) : rpcError(null, -32700, "Invalid JSON.", 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return rpcError(null, -32600, "Invalid RPC request.", 400);
  const message = body as Record<string, unknown>;
  const id = message.id;
  if (message.jsonrpc !== "2.0" || typeof message.method !== "string" || (id !== undefined && typeof id !== "string" && !(typeof id === "number" && Number.isInteger(id)))) return rpcError(null, -32600, "Invalid RPC request.", 400);
  if (message.params !== undefined && (!message.params || typeof message.params !== "object" || Array.isArray(message.params))) return rpcError(id ?? null, -32602, "Invalid parameters.", 400);
  if (id === undefined && !message.method.startsWith("notifications/")) return rpcError(null, -32600, "Request is missing an id.", 400);
  // Only credential-free discovery is public. Explicit credentials still validate,
  // including empty/expired tokens, so OAuth failures cannot silently downgrade.
  const anonymousDiscovery = !request.headers.has("Authorization") && (id === undefined
    ? message.method === "notifications/initialized"
    : message.method === "initialize" || message.method === "tools/list" || message.method === "ping");
  const isOAuth = /^Bearer\s+tmoa_/i.test(request.headers.get("Authorization") || "");
  const auth = anonymousDiscovery ? null
    : isOAuth && extensions ? await extensions.authenticateOAuth(request, env) : await authenticateMcp(request, env);
  if (auth && !auth.ok) {
    if (auth.response.status !== 401) return auth.response;
    const headers = new Headers(auth.response.headers);
    headers.set("WWW-Authenticate", `Bearer ${isOAuth ? 'error="invalid_token", ' : ""}scope="${OAUTH_SCOPES.join(" ")}", resource_metadata="${getPublicOrigin(request, env)}/.well-known/oauth-protected-resource/mcp"`);
    return new Response(auth.response.body, { status: 401, headers });
  }
  if (id === undefined) {
    return new Response(null, { status: 202, headers: { "cache-control": "no-store" } });
  }
  const result = (value: unknown) => rpcResult(id, value);
  const params = (message.params || {}) as Record<string, unknown>;
  if (message.method === "initialize") {
    if (typeof params.protocolVersion !== "string" || !params.capabilities || typeof params.capabilities !== "object" || !params.clientInfo || typeof params.clientInfo !== "object") return rpcError(id, -32602, "Incomplete initialization parameters.");
    const instructions = "Speech generation uses the instance's free quota. Limits reset at 00:00 UTC. Honor retry_after_seconds before retrying."
      + " ChatGPT should set delivery=download for the in-chat audio player and 24-hour download links. If a response is lost, call list_recent_generations to recover it instead of regenerating.";
    return result({ protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0], capabilities: { tools: {}, resources: {} }, serverInfo: { name: "ttsmint", version: "1.2.0" }, instructions });
  }
  if (message.method === "ping") return result({});
  if (message.method === "tools/list") {
    const visibleTools = toolsFor();
    const advertiseOAuth = auth?.context.kind === "oauth" || (auth === null && isOAuthEnabled(env));
    return result({ tools: visibleTools.map(tool => {
      if (!advertiseOAuth) return tool;
      const securitySchemes = [{ type: "oauth2", scopes: authorizationScopesForTool(tool.name) }];
      return { ...tool, securitySchemes, _meta: { ...("_meta" in tool ? tool._meta : {}), securitySchemes } };
    }) });
  }
  if (!auth) return rpcError(id, -32601, "Method not supported.");
  if (message.method === "resources/list") return result({ resources: [{ uri: AUDIO_PLAYER_URI, name: "TTSMint audio player", mimeType: AUDIO_PLAYER_MIME }] });
  if (message.method === "resources/read") {
    if (params.uri !== AUDIO_PLAYER_URI) return rpcError(id, -32602, "Unknown resource.");
    return result({ contents: [audioPlayerResource(getPublicOrigin(request, env))] });
  }
  if (message.method !== "tools/call") return rpcError(id, -32601, "Method not supported.");
  if (typeof params.name !== "string" || !Object.hasOwn(toolScopes, params.name)) return rpcError(id, -32602, "Unknown tool.");
  const oauthScopes = auth.context.kind === "oauth" ? auth.context.scopes : null;
  if (oauthScopes && toolScopes[params.name].some(scope => !oauthScopes.includes(scope))) {
    const challenge = `Bearer error="insufficient_scope", scope="${authorizationScopesForTool(params.name).join(" ")}", resource_metadata="${getPublicOrigin(request, env)}/.well-known/oauth-protected-resource/mcp"`;
    return jsonResponse({ jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: "This connection lacks the required permission. Re-authorize to grant it." }], _meta: { "mcp/www_authenticate": [challenge] } } }, 403, { "WWW-Authenticate": challenge });
  }
  const args = params.arguments ?? {};
  if (!args || typeof args !== "object" || Array.isArray(args)) return rpcError(id, -32602, "Tool arguments must be an object.");
  return callMcpTool(id, params.name, args as Record<string, unknown>, env, auth.context, speech, extensions);
}
