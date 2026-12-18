/// <reference types="@cloudflare/workers-types" />

/** Runtime bindings for the self-hosted TTSMint Cloudflare Worker. */
export interface Env {
  DEPLOYMENT_PROFILE?: "self-hosted";
  LOCAL_AUTH_ENABLED?: string;
  LOCAL_AUTH_SETUP_TOKEN?: string;
  LOCAL_AUTH_PEPPER?: string;
  PUBLIC_ORIGIN?: string;
  AUTH_DB?: D1Database;
  MCP_OAUTH_ENABLED?: string;
  MCP_DOWNLOAD_ENABLED?: string;
  MCP_FREE_ENABLED?: string;
  MCP_FREE_MAX_INPUT_CHARACTERS?: string;
  MCP_FREE_DAILY_REQUESTS_PER_USER?: string;
  MCP_FREE_DAILY_CHARACTERS_PER_USER?: string;
  MCP_FREE_DAILY_REQUESTS?: string;
  MCP_FREE_CONCURRENCY?: string;
  MCP_OUTPUTS?: R2Bucket;
  MCP_DOWNLOAD_SIGNING_KEYS?: string;
  ASSETS: Fetcher;
  TTS_KV?: KVNamespace;
  ANON_USAGE_PEPPER?: string;
  VOICE_PREVIEWS?: R2Bucket;
  VOICE_CATALOG_V2_ENABLED?: string;
  VOICE_PREVIEW_LAZY_ENABLED?: string;
  LEGACY_VOICE_SUNSET_AT?: string;
}
