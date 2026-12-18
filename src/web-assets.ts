import type { Env } from "./env";
import { SECURITY_HEADERS } from "./security";

function addSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export async function serveWebAsset(request: Request, env: Env, pathname: string): Promise<Response> {
  const localAccountPage = /^\/account\/local\/?$/u.test(pathname);
  // Static assets are public and must remain usable when GIS/auth is down.
  // Do not let unknown write methods fall through to an HTML asset.
  if (request.method !== "GET" && request.method !== "HEAD") {
    return addSecurityHeaders(new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } }));
  }
  const asset = addSecurityHeaders(await env.ASSETS.fetch(request));
  if (localAccountPage || /^\/oauth\/consent\/?$/.test(pathname)) {
    const headers = new Headers(asset.headers);
    headers.set("cache-control", "no-store");
    headers.set("referrer-policy", "no-referrer");
    headers.set("content-security-policy", "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; script-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; form-action 'self'");
    return new Response(asset.body, { status: asset.status, statusText: asset.statusText, headers });
  }
  return asset;
}
