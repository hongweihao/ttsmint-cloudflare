import { randomToken, sha256Hex } from "../auth/crypto";
import { jsonError, jsonResponse, readJsonBody, requireWebRequest } from "../auth/http";
import { authenticateRequest, type AuthCheck } from "../auth/middleware";
import { AuthError } from "../auth/types";
import type { Env } from "../env";

export async function authenticateMcp(request: Request, env: Env): Promise<AuthCheck> {
  const token = /^Bearer\s+(tmcp_[A-Za-z0-9_-]{43})$/i.exec(request.headers.get("Authorization") || "")?.[1];
  if (!token) return { ok: false, response: jsonError("UNAUTHORIZED", "Provide a valid MCP API key.", 401) };
  if (!env.AUTH_DB) return { ok: false, response: jsonError("MCP_UNAVAILABLE", "MCP is temporarily unavailable.", 503) };
  try {
    const row = await env.AUTH_DB.prepare(`SELECT k.id, k.user_id, u.status FROM mcp_api_keys k
      JOIN users u ON u.id = k.user_id WHERE k.token_hash = ? AND k.revoked_at IS NULL`)
      .bind(await sha256Hex(token)).first<{ id: string; user_id: string; status: string }>();
    if (!row) return { ok: false, response: jsonError("UNAUTHORIZED", "Invalid or revoked API key.", 401) };
    if (row.status !== "active") return { ok: false, response: jsonError("ACCOUNT_DISABLED", "Account is disabled.", 403) };
    await env.AUTH_DB.prepare("UPDATE mcp_api_keys SET last_used_at = ? WHERE id = ? AND revoked_at IS NULL")
      .bind(Math.floor(Date.now() / 1000), row.id).run();
    return { ok: true, context: { kind: "user_api_key", userId: row.user_id, keyId: row.id } };
  } catch {
    return { ok: false, response: jsonError("MCP_UNAVAILABLE", "Unable to verify the API key.", 503) };
  }
}

export async function handleMcpKeys(request: Request, env: Env): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (path !== "/account/mcp-keys" && !path.startsWith("/account/mcp-keys/")) return null;
  const invalid = requireWebRequest(request, env, request.method !== "GET");
  if (invalid) return invalid;
  const auth = await authenticateRequest(request, env);
  if (!auth.ok) return auth.response;
  if (auth.context.kind !== "session") return jsonError("SESSION_REQUIRED", "Sign in to manage keys.", 403);
  if (!env.AUTH_DB) return jsonError("MCP_UNAVAILABLE", "Key management is temporarily unavailable.", 503);
  const userId = auth.context.user.id;
  try {
    if (request.method === "DELETE" && path.startsWith("/account/mcp-keys/")) {
      const id = path.slice("/account/mcp-keys/".length);
      const result = await env.AUTH_DB.prepare("UPDATE mcp_api_keys SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL")
        .bind(Math.floor(Date.now() / 1000), id, userId).run();
      return result.meta.changes ? jsonResponse({ revoked: true }) : jsonError("KEY_NOT_FOUND", "Key not found or already revoked.", 404);
    }
    if (path !== "/account/mcp-keys") return jsonError("NOT_FOUND", "Endpoint not found.", 404);
    // 账号有效即可用；该字段仅为兼容旧前端缓存保留，下一版删除。
    const eligible = true;
    if (request.method === "GET") {
      const keys = await env.AUTH_DB.prepare(`SELECT id, name, prefix, created_at AS createdAt, last_used_at AS lastUsedAt
        FROM mcp_api_keys WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC`).bind(userId).all();
      return jsonResponse({ eligible, keys: keys.results });
    }
    if (request.method !== "POST") return jsonError("METHOD_NOT_ALLOWED", "Method not allowed.", 405, { Allow: "GET, POST" });
    const body = await readJsonBody(request, { code: "INVALID_PARAM", message: "Provide a key name." });
    if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 64) {
      return jsonError("INVALID_PARAM", "Key name must be 1 to 64 characters.", 400);
    }
    const token = `tmcp_${randomToken()}`;
    const key = { id: crypto.randomUUID(), name: body.name.trim(), prefix: token.slice(0, 13), createdAt: Math.floor(Date.now() / 1000), lastUsedAt: null };
    await env.AUTH_DB.prepare("INSERT INTO mcp_api_keys (id, user_id, name, token_hash, prefix, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(key.id, userId, key.name, await sha256Hex(token), key.prefix, key.createdAt).run();
    return jsonResponse({ key, token }, 201);
  } catch (error) {
    if (error instanceof AuthError) return jsonError(error.code, error.message, error.status);
    if (error instanceof Error && error.message.includes("MCP_KEY_LIMIT")) return jsonError("MCP_KEY_LIMIT", "You can keep at most 10 active keys; revoke an existing key first.", 409);
    return jsonError("MCP_UNAVAILABLE", "Key management is temporarily unavailable.", 503);
  }
}
