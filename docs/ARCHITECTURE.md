# Architecture

TTSMint Self-Hosted runs as a single Cloudflare Worker (`src/self-hosted.ts`) backed by static Astro assets (`ASSETS`), a Cloudflare D1 SQLite database (`AUTH_DB`), and a private Cloudflare R2 bucket (`MCP_OUTPUTS`).

## System Topology

```text
+-------------------------------------------------------------------+
|                        Client Surfaces                            |
|  Browser Web UI  |  OpenAI SDK / HTTP  |  MCP Client / ChatGPT    |
+---------+------------------+-------------------+------------------+
          | Cookie           | Bearer tmcp_...   | Bearer tmoa_...
          v                  v                   v
+-------------------------------------------------------------------+
|              Cloudflare Worker (src/self-hosted.ts)               |
|                                                                   |
|  /health, /healthz       -> Liveness probe ({ status: "ok" })     |
|  /auth/local/*, /auth/*  -> Local accounts, PBKDF2, sessions      |
|  /oauth/*, /.well-known/ -> OAuth 2.1 + PKCE for ChatGPT Web      |
|  /account/mcp-keys*      -> Per-user API key management           |
|  /mcp                    -> MCP Streamable HTTP (JSON-RPC 2.0)    |
|  /mcp/files/:id/:kind    -> Signed 24h private R2 downloads       |
|  /v1/audio/speech*       -> OpenAI-compatible MP3 + SRT/VTT API   |
|  /v1/voices              -> Voice catalog (Edge voice names)      |
|  /*                      -> Astro static assets + security headers|
+---------+------------------+-------------------+------------------+
          |                  |                   |
          v                  v                   v
   Cloudflare D1       Cloudflare R2      Upstream Edge TTS WSS
     (AUTH_DB)         (MCP_OUTPUTS)     (speech.platform.bing.com)
```

## Module Responsibilities

| Path | Responsibility |
| --- | --- |
| `src/self-hosted.ts` | Worker `fetch` router, `/health`/`/healthz`, HSTS, top-level error boundary, and `scheduled` cron dispatcher. |
| `src/env.ts` | Typed Cloudflare Worker bindings (`AUTH_DB`, `MCP_OUTPUTS`, `ASSETS`, secrets, quota vars). |
| `src/security.ts` & `src/web-assets.ts` | Strict self-hosted CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options`, and `ASSETS` proxy. |
| `src/auth/*` | Local username/password auth, PBKDF2-SHA256 hashing, invite/reset tokens, rate limiting, cookies, and D1 sessions. |
| `src/oauth/*` | OAuth 2.1 + PKCE (`S256`) authorization server, consent API, access/refresh token rotation with replay protection. |
| `src/mcp/*` & `src/mcp-files/*` | MCP Streamable HTTP tools (`list_voices`, `generate_speech`, `list_recent_generations`), atomic D1 free-quota leases, and HMAC-signed 24h R2 downloads. |
| `src/speech/*` & `src/validate.ts` | OpenAI-compatible request parsing, policy validation, and synthesis orchestration. |
| `src/communicate.ts`, `src/drm.ts`, `src/ssml.ts`, `src/subtitles.ts` | Pure TypeScript Edge TTS WebSocket client, `Sec-MS-GEC` v2 token generation, UTF-8 SSML chunking, and CBR-compensated SRT/VTT subtitles. |
| `src/voice-catalog/*` & `src/voice-previews/*` | Voice registry, resolver, and optional R2-backed preview serving. |
| `site/` | Static Astro frontend for Web TTS composer, local account management, `/account/settings/`, and `/oauth/consent/`. |

## Request Authentication & Authorization

1. **Web UI (`/v1/audio/speech*`, `/account/*`, `/oauth/consent`)**:
   - Uses `__Host-ttsmint_session` (`HttpOnly; Secure; SameSite=Lax; Path=/`) stored as a SHA-256 digest in `sessions`.
   - Mutating routes require both the `X-TTSMint-Client: web` custom header and an exact `Origin === PUBLIC_ORIGIN` match.
2. **OpenAI-Compatible API & Generic MCP (`/v1/audio/speech*`, `/mcp`)**:
   - Uses per-user `tmcp_<token>` Bearer keys stored as SHA-256 digests in `mcp_api_keys`.
3. **ChatGPT Web OAuth (`/mcp`)**:
   - Uses OAuth 2.1 Authorization Code + PKCE (`S256`), issuing `tmoa_` access tokens (2h) and rotating `tmor_` refresh tokens (15d max grant lifetime).
   - Refresh token replay automatically revokes the entire grant family.

## D1 Schema & Migrations

Applied in order via `wrangler d1 migrations apply AUTH_DB`:

- `0001_accounts.sql`: `users` and `sessions` tables.
- `0006_mcp_api_keys.sql`: `mcp_api_keys` (max 10 active keys per user enforced by trigger).
- `0007_chatgpt_oauth.sql` & `0014_oauth_renewal_consent.sql`: `oauth_clients` (max 5 active clients per user), `oauth_requests`, `oauth_codes`, `oauth_grants`, `oauth_tokens`.
- `0015_local_accounts.sql`: `local_passwords` (single admin enforced by partial unique index), `local_account_tokens` (one-time invite/reset), `local_auth_attempts`, and session-revocation trigger on password change.
- `0016_mcp_free_quota.sql`: `mcp_generations` (24h download metadata and lease tracking) and `mcp_free_attempts` (atomic daily and concurrency quota leases).

## R2 Private Storage & 24-Hour Cleanup

- When MCP clients call `generate_speech` with `delivery="download"`, audio and optional subtitles are written to the private `MCP_OUTPUTS` R2 bucket under `mcp-generations/<generation_id>/`.
- Download links point to `/mcp/files/<generation_id>/<audio|subtitle>?cap=<hmac_token>`, signed with `MCP_DOWNLOAD_SIGNING_KEYS` (supports either a single plain secret string of at least 32 non-whitespace characters, or a JSON key-ring `{"activeKeyId":"...","keys":{...}}` for key rotation). The Worker verifies the HMAC signature, expiration timestamp, and active credential status in D1 before streaming bytes (supporting HTTP `Range` / `206`).
- Two cron triggers defined in `wrangler.toml` keep state clean:
  - `* * * * *`: `reconcileMcpGenerations` (recovers stalled leases, marks expired files, deletes R2 objects before removing D1 rows) and `cleanupOAuth`.
  - `0 3 * * *`: Cleans up expired sessions, local invite/reset/attempt records, and aged quota rows.

## Security Model & Upstream Maintenance

- **Secrets & Passwords**: `LOCAL_AUTH_PEPPER`, `LOCAL_AUTH_SETUP_TOKEN`, and plain `MCP_DOWNLOAD_SIGNING_KEYS` accept any random secret string of at least 32 characters without whitespace (as well as 32-byte base64url strings from `scripts/generate-secrets.mjs`; `MCP_DOWNLOAD_SIGNING_KEYS` also accepts a JSON key-ring). Passwords are stretched with HMAC-SHA256 (`LOCAL_AUTH_PEPPER`) followed by 600,000-iteration PBKDF2-SHA256 with per-user random salts and constant-time verification.
- **No Raw IP or Input Storage**: Rate limiting uses daily/windowed HMAC digests (`CF-Connecting-IP`); request inputs and generated audio are never logged or stored in D1.
- **Upstream Protocol**: `src/constants.ts`, `src/drm.ts`, and `src/communicate.ts` implement the Microsoft Edge online TTS WebSocket protocol derived from `rany2/edge-tts`. If upstream synthesis fails after an Edge protocol update, check `TRUSTED_CLIENT_TOKEN`, `SEC_MS_GEC_VERSION`, and `Sec-MS-GEC` token generation first.
