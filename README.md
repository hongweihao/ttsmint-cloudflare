# TTSMint Self-Hosted

English | [简体中文](./README.zh-CN.md)

**Deploy your own OpenAI-compatible TTS & MCP server on Cloudflare Workers (zero VPS).** Includes a clean English Web UI, MP3 + SRT/VTT subtitles, MCP Streamable HTTP & ChatGPT OAuth, local username/password authentication, and shared usage quotas.

- **Repository:** [https://github.com/hongweihao/ttsmint-cloudflare](https://github.com/hongweihao/ttsmint-cloudflare)
- **Try online (no sign-up required):** [https://ttsmint.com/](https://ttsmint.com/)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https%3A%2F%2Fgithub.com%2Fhongweihao%2Fttsmint-cloudflare)

<p align="center">
  <img src="./docs/images/web-ui-tts.png" alt="TTSMint Self-Hosted Web UI generating MP3 audio and SRT subtitles" width="48%" />
  <img src="./docs/images/mcp-api-settings.png" alt="TTSMint Self-Hosted Settings page for MCP, ChatGPT OAuth, and API keys" width="48%" />
</p>

## Why TTSMint Self-Hosted?

1. **Zero-VPS Cloudflare Workers** — Pure TypeScript implementation of the Edge online TTS WebSocket protocol running directly on Cloudflare Workers, D1, and private R2 with no Docker container or VPS to maintain.
2. **OpenAI-Compatible TTS API + Subtitles** — Exposes `POST /v1/audio/speech`, `POST /v1/audio/speech_subtitles`, `GET /v1/voices`, and `GET /health` (`/healthz`), returning streamed MP3 audio or base64 MP3 with synchronized SRT/VTT subtitles.
3. **Native MCP Streamable HTTP + ChatGPT OAuth** — Supports generic MCP clients via Bearer API keys and ChatGPT Web via OAuth 2.1, including inline audio playback, signed 24-hour private R2 download links, and `list_recent_generations` recovery.
4. **Built-in Security & Quotas** — Includes local username/password authentication, admin-issued one-time invite and password reset tokens, per-user API keys, strict CSP/HSTS headers, and atomic D1 daily/concurrency limits shared across Web UI, API, and MCP.

## One-Click Deploy to Cloudflare

1. Sign in to Cloudflare, enable a `workers.dev` subdomain under **Workers & Pages**, and activate **R2** in the Cloudflare dashboard. Cloudflare's free tier covers light personal usage; R2 usage beyond free allowances is billed at platform rates ([R2 Getting Started](https://developers.cloudflare.com/r2/get-started/) · [R2 Pricing](https://developers.cloudflare.com/r2/pricing/)).
2. Prepare **3 independent random secrets** (no cloning, no Node.js, and no CLI required):
   - **Recommended (zero CLI):** Generate **3 separate random passwords/secrets** in your password manager (each **at least 32 characters**, **no spaces**, and for `MCP_DOWNLOAD_SIGNING_KEYS`, avoid starting a plain string with `{` unless using the JSON key-ring format). Advanced users who need key rotation can still pass the JSON key-ring format `{"activeKeyId":"v1","keys":{"v1":"<43-char-base64url>"}}` for `MCP_DOWNLOAD_SIGNING_KEYS`.
   - **Optional terminal one-liner (no clone, no Node.js):** Run `openssl rand -base64 32 | tr '+/' '-_' | tr -d '=\n'` three times to generate three independent 43-character secrets.
3. Click the **Deploy to Cloudflare** button above, connect your GitHub or GitLab account, and choose your Cloudflare account and Worker name. The wizard provisions a D1 database and a private R2 bucket automatically. Keep the default build command (`npm run build`) and deploy command (`npm run deploy`), which runs D1 migrations before deploying ([Cloudflare Deploy Buttons Docs](https://developers.cloudflare.com/workers/platform/deploy-buttons/)).
4. Set `PUBLIC_ORIGIN` to your Worker's HTTPS origin (for example `https://<worker-name>.<your-subdomain>.workers.dev`, with no trailing slash), and enter the three secrets from Step 2 (`LOCAL_AUTH_PEPPER`, `LOCAL_AUTH_SETUP_TOKEN`, `MCP_DOWNLOAD_SIGNING_KEYS`) in the **Secret** fields. If the wizard skips variables, update `PUBLIC_ORIGIN` in `wrangler.toml` of your forked repository, add the three secrets under **Worker → Settings → Variables and Secrets**, and redeploy. Keep the R2 bucket private.
5. Open `https://<your-worker>/account/local/`. On first visit you will see **Create administrator account**. Enter a username, a password of at least 12 characters, and the setup code (`LOCAL_AUTH_SETUP_TOKEN`). Once the admin account is created, you may remove `LOCAL_AUTH_SETUP_TOKEN` from your Worker secrets. Admins can issue one-time invite codes and password reset codes from **Manage account**.

When updating the repository later, Cloudflare Workers Builds rebuilds the static site and `npm run deploy` applies only new D1 migrations. If you bind a custom domain, update `PUBLIC_ORIGIN` to match and reconnect any OAuth clients using the new origin.

## Manual CLI Deploy

Prepare **Node.js 22.23.4+**, a Cloudflare account with **R2** activated, and an enabled `workers.dev` subdomain. The commands below use the default resource names from `wrangler.toml`—adjust them if desired.

```sh
git clone https://github.com/hongweihao/ttsmint-cloudflare.git
cd ttsmint-cloudflare
npm ci
npx wrangler login
npx wrangler d1 create ttsmint-self-hosted
npx wrangler r2 bucket create ttsmint-self-hosted-mcp-outputs
```

Copy the returned `database_id` into `[[d1_databases]]` in `wrangler.toml`, and set `PUBLIC_ORIGIN` under `[vars]` to your HTTPS origin (without a trailing slash). If you renamed the Worker, D1 database, or R2 bucket, update `name`, `database_name`, or `bucket_name` accordingly.

```sh
(umask 077 && node scripts/generate-secrets.mjs > .dev.vars)
npm run build
npm run deploy -- --secrets-file .dev.vars
```

Keep `LOCAL_AUTH_PEPPER` safe—existing password hashes depend on it. On subsequent updates, reuse the same secrets and run `npm run build && npm run deploy`. After the first remote deploy, visit `/account/local/` to create your administrator account.

## Local Development & Verification

```sh
npm ci
(umask 077 && node scripts/generate-secrets.mjs > .dev.vars)
npm run db:migrate:local
npm run build
npm run dev -- --var PUBLIC_ORIGIN:http://localhost:8787
```

Open `http://localhost:8787/account/local/` in your browser and use the `LOCAL_AUTH_SETUP_TOKEN` value from `.dev.vars` to initialize the administrator account. Note that connecting ChatGPT Web requires a publicly reachable HTTPS deployment.

Run the full verification suite locally before opening a pull request:

```sh
npm run typecheck
npm run check:site
npm run build
npm test
```

## Project Structure & Documentation

```text
.
├── .github/workflows/ci.yml  # CI: typecheck, astro check, build, vitest
├── docs/ARCHITECTURE.md      # System topology, auth, D1, R2 & security design
├── migrations/               # D1 SQLite migrations (0001..0016)
├── scripts/                  # Secret generator helper
├── site/                     # Astro static Web UI & client modules
├── src/                      # Cloudflare Worker (auth, oauth, mcp, speech, voices)
├── test/                     # Standalone Vitest unit & SQLite integration tests
├── CONTRIBUTING.md           # Contribution workflow & standards
├── SECURITY.md               # Security architecture & vulnerability reporting
└── wrangler.toml             # Worker, D1, R2, and cron configuration
```

- [Architecture Guide](./docs/ARCHITECTURE.md)
- [Security Policy](./SECURITY.md)
- [Contributing Guide](./CONTRIBUTING.md)

## OpenAI-Compatible API Examples

Sign in to your instance and create a personal API key under `/account/settings/#mcp`. The same key works for both the OpenAI-compatible speech API and generic MCP clients.

### 1. List available voices (`GET /v1/voices`)

```sh
curl -s https://<your-worker>/v1/voices | head -c 500
```

Each entry returns a stable `ShortName` ID (e.g. `v_a7140b65` for `en-US-AvaMultilingualNeural`, `v_fc7eb711` for `zh-CN-XiaoxiaoNeural`) and `FriendlyName` (Edge voice name in self-hosted mode).

### 2. Generate MP3 audio (`POST /v1/audio/speech`)

```sh
curl -X POST https://<your-worker>/v1/audio/speech \
  -H "Authorization: Bearer <your-api-key>" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "tts-1",
    "voice": "alloy",
    "input": "Hello from TTSMint self-hosted.",
    "response_format": "mp3",
    "speed": 1.0
  }' \
  --output speech.mp3
```

You can pass standard OpenAI voice aliases (`alloy`, `nova`, `shimmer`, `ash`, `echo`, `coral`, `sage`, `fable`, `onyx`) or any `ShortName` returned by `GET /v1/voices`.

### 3. Generate MP3 + SRT/VTT subtitles (`POST /v1/audio/speech_subtitles`)

```sh
curl -X POST https://<your-worker>/v1/audio/speech_subtitles \
  -H "Authorization: Bearer <your-api-key>" \
  -H "Content-Type: application/json" \
  -d '{
    "voice": "v_a7140b65",
    "input": "Hello from TTSMint self-hosted with synchronized subtitles.",
    "subtitle_format": "srt",
    "speed": 1.0
  }'
```

Returns JSON containing `audio_content_base64`, `subtitle_format`, and `subtitle_content`.

### 4. Python OpenAI SDK

```python
from openai import OpenAI

client = OpenAI(
    base_url="https://<your-worker>/v1",
    api_key="<your-api-key>",
)

with client.audio.speech.with_streaming_response.create(
    model="tts-1",
    voice="alloy",
    input="Hello from TTSMint self-hosted via the OpenAI Python SDK.",
    response_format="mp3",
) as response:
    response.stream_to_file("output.mp3")
```

## Connecting MCP Clients & ChatGPT Web (OAuth)

**Generic MCP Clients** use Streamable HTTP. Sign in and create an API key at `/account/settings/#mcp`, then configure:

- **Server URL:** `https://<your-worker>/mcp`
- **Authorization Header:** `Authorization: Bearer <your-api-key>`

Available tools include `list_voices`, `generate_speech`, and `list_recent_generations`.

**ChatGPT Web (OAuth)** works in workspaces that allow custom MCP connectors ([OpenAI Custom MCP Docs](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)). Configure your connector URL as `https://<your-worker>/mcp` with **OAuth**:

1. Choose manual OAuth client setup in ChatGPT and copy the redirect/callback URL shown in the UI. Register that callback URL in your instance at `/account/settings/#oauth`.
2. Paste the generated **Client ID** back into ChatGPT and leave **Client Secret** empty. If prompted for a token endpoint authentication method, select `none`.
3. If scopes are configurable, set `voices:read speech:generate generations:read offline_access`. Sign in with your local username and password on the consent page to authorize.
4. Test `list_voices`, then call `generate_speech` with `delivery=download` for inline player widgets and signed 24-hour R2 download links. Use `list_recent_generations` to recover recent outputs without re-generating.

## Free Quotas & Configuration

Web UI, API keys, and ChatGPT OAuth share the same per-account and instance-wide quotas, reset daily at `00:00 UTC`. Reading existing download results does not consume generation quota. Configure limits in `wrangler.toml` under `[vars]`:

| Variable | Default | Upper Bound | Description |
| --- | --- | --- | --- |
| `MCP_FREE_MAX_INPUT_CHARACTERS` | `2000` | `5000` | Maximum Unicode characters per request |
| `MCP_FREE_DAILY_REQUESTS_PER_USER` | `20` | `1000` | Daily generation attempts per account |
| `MCP_FREE_DAILY_CHARACTERS_PER_USER` | `10000` | `1000000` | Daily input characters per account |
| `MCP_FREE_DAILY_REQUESTS` | `100` | `1000` | Daily generation attempts across the instance |
| `MCP_FREE_CONCURRENCY` | `2` | `10` | Instance concurrent syntheses (max `1` per account) |

Synthesis relies on the upstream speech service; follow applicable terms and honor `Retry-After` headers when rate-limited.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Build succeeds, login reports untrusted origin | Ensure `PUBLIC_ORIGIN` exactly matches your browser's origin (scheme, host, and port, no trailing slash) and redeploy the Worker. |
| Admin setup form unavailable | Confirm D1 migrations succeeded and `LOCAL_AUTH_PEPPER` + `LOCAL_AUTH_SETUP_TOKEN` are set. If an admin already exists, sign in or use a password reset code. |
| Rotating secrets after accounts exist | Existing password hashes depend on `LOCAL_AUTH_PEPPER`; always preserve and reuse the original value across upgrades. |
| MCP download links fail | Verify private R2 bucket `MCP_OUTPUTS` is bound and `MCP_DOWNLOAD_SIGNING_KEYS` is a valid secret (at least 32 characters without whitespace, or a valid JSON key-ring such as the output from `scripts/generate-secrets.mjs`). |
| ChatGPT cannot find tools or OAuth callback fails | Confirm `/mcp` is served over public HTTPS, the registered callback URL matches ChatGPT's UI character-for-character, and your workspace permits custom MCP servers. |

## Upstream, Disclaimer & License

- **Protocol & Upstream Attribution:** TTSMint Self-Hosted implements the Microsoft Edge online TTS WebSocket protocol in pure TypeScript, ported from [`rany2/edge-tts`](https://github.com/rany2/edge-tts).
- **Intended Use & Disclaimer:** Designed for **personal and developer self-hosting**. Because synthesis depends on a third-party online endpoint whose availability and policies may change without notice, this software is provided **without an enterprise SLA**. Users remain solely responsible for complying with applicable third-party terms, content policies, and local laws.
- **Licenses:** Licensed under **GPL-3.0**—see [LICENSE](./LICENSE) and [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) (upstream `edge-tts` notices are preserved in [LICENSES/edge-tts.txt](./LICENSES/edge-tts.txt)).
