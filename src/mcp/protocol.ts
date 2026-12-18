import { jsonResponse } from "../auth/http";
import { readBoundedJson } from "../http-body";

const MAX_BODY_BYTES = 64 * 1024;

export function rpcError(id: unknown, code: number, message: string, status = 200): Response {
  return jsonResponse({ jsonrpc: "2.0", id, error: { code, message } }, status);
}

export function rpcResult(id: unknown, result: unknown): Response {
  return jsonResponse({ jsonrpc: "2.0", id, result });
}

export function readMcpBody(request: Request): Promise<unknown> {
  return readBoundedJson(request, MAX_BODY_BYTES);
}
