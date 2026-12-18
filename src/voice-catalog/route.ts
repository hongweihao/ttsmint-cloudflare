import type { Env } from "../env";
import { jsonError } from "../auth/http";
import { getVoices } from "../voices";
import { CATALOG_REVISION } from "./public";

export function handleVoiceCatalog(request: Request, env: Env, pathname: string): Response | null {
  if ((request.method === "GET" || request.method === "HEAD") && pathname === "/v1/voices") {
    try {
      const v2Enabled = env.VOICE_CATALOG_V2_ENABLED === "true";
      const previewsEnabled = !env.DEPLOYMENT_PROFILE || Boolean(env.VOICE_PREVIEWS);
      const useEdgeNames = env.DEPLOYMENT_PROFILE === "self-hosted";
      const voices = getVoices(v2Enabled, previewsEnabled, useEdgeNames);
      const body = JSON.stringify(voices);
      const projection = v2Enabled ? previewsEnabled ? "v2" : "v2-no-previews" : "rollback";
      const etag = `\"voices-${CATALOG_REVISION}-${projection}${useEdgeNames ? "-edge-names" : ""}\"`;
      const headers = new Headers({ "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300, stale-while-revalidate=86400", etag, "x-content-type-options": "nosniff", "vary": "Accept-Encoding" });
      if (request.headers.get("If-None-Match") === etag) return new Response(null, { status: 304, headers });
      return new Response(request.method === "HEAD" ? null : body, { headers });
    } catch {
      return jsonError("CATALOG_UNAVAILABLE", "Voice catalog is temporarily unavailable", 503);
    }
  }
  return null;
}
