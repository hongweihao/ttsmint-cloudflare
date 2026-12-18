import { OAuthError } from "./types";

/** 固定 PUBLIC_ORIGIN 决定 issuer，本地测试仅允许回环 HTTP 地址。 */
export function oauthOrigin(env: { PUBLIC_ORIGIN?: string }): string {
  const configured = env.PUBLIC_ORIGIN?.trim();
  if (!configured || configured.length > 2048) {
    throw new OAuthError("server_error", "The OAuth server has no fixed site origin configured.", 503);
  }
  let parsed: URL;
  try {
    parsed = new URL(configured);
  } catch {
    throw new OAuthError("server_error", "The OAuth server has no fixed site origin configured.", 503);
  }
  if (
    (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname))) ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    parsed.pathname !== "/"
  ) {
    throw new OAuthError("server_error", "The OAuth site origin configuration is invalid.", 503);
  }
  return parsed.origin;
}
