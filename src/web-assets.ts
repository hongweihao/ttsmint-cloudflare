import { estimateMarkdownTokens, htmlToMarkdown, prefersMarkdown } from "./agent-ready/html-to-markdown";
import { agentReadyLinkHeader, agentReadyModeFor } from "./agent-ready/routes";
import type { Env } from "./env";
import { SECURITY_HEADERS } from "./security";

function applySecurityHeaders(headers: Headers): void {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
}

function addSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  applySecurityHeaders(headers);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function appendVaryAccept(headers: Headers): void {
  const existing = headers.get("vary");
  if (!existing) {
    headers.set("vary", "Accept");
    return;
  }
  const tokens = existing.split(",").map((token) => token.trim().toLowerCase());
  if (!tokens.includes("accept")) {
    headers.set("vary", `${existing}, Accept`);
  }
}

export async function serveWebAsset(request: Request, env: Env, pathname: string): Promise<Response> {
  const localAccountPage = /^\/account\/local\/?$/u.test(pathname);
  const isPrivateAuthPage = localAccountPage || /^\/oauth\/consent\/?$/u.test(pathname);
  // Static assets are public and must remain usable when GIS/auth is down.
  // Do not let unknown write methods fall through to an HTML asset.
  if (request.method !== "GET" && request.method !== "HEAD") {
    return addSecurityHeaders(new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } }));
  }

  if (isPrivateAuthPage) {
    const asset = addSecurityHeaders(await env.ASSETS.fetch(request));
    const headers = new Headers(asset.headers);
    headers.set("cache-control", "no-store");
    headers.set("referrer-policy", "no-referrer");
    headers.set("content-security-policy", "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; script-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; form-action 'self'");
    return new Response(asset.body, { status: asset.status, statusText: asset.statusText, headers });
  }

  const wantsMarkdown = prefersMarkdown(request.headers.get("Accept"));
  const upstreamRequest = wantsMarkdown && request.method === "HEAD"
    ? new Request(request.url, { method: "GET", headers: request.headers })
    : request;
  const rawAsset = await env.ASSETS.fetch(upstreamRequest);
  const isPublicHtml = rawAsset.status === 200
    && (rawAsset.headers.get("content-type") || "").toLowerCase().includes("text/html");

  if (!isPublicHtml) {
    const headers = new Headers(rawAsset.headers);
    applySecurityHeaders(headers);
    return new Response(request.method === "HEAD" ? null : rawAsset.body, {
      status: rawAsset.status,
      statusText: rawAsset.statusText,
      headers,
    });
  }

  const headers = new Headers(rawAsset.headers);
  applySecurityHeaders(headers);
  appendVaryAccept(headers);
  headers.set("link", agentReadyLinkHeader(agentReadyModeFor(env)));

  if (wantsMarkdown) {
    const html = await rawAsset.text();
    const markdown = htmlToMarkdown(html);
    headers.set("content-type", "text/markdown; charset=utf-8");
    headers.set("x-markdown-tokens", String(estimateMarkdownTokens(markdown)));
    headers.delete("content-length");
    headers.delete("content-encoding");
    headers.delete("etag");
    return new Response(request.method === "HEAD" ? null : markdown, {
      status: 200,
      headers,
    });
  }

  return new Response(rawAsset.body, { status: rawAsset.status, statusText: rawAsset.statusText, headers });
}
