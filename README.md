# TTSMint for Cloudflare Workers

English | [简体中文](./README.zh-CN.md)

[![hongweihao/ttsmint-cloudflare MCP server](https://glama.ai/mcp/servers/hongweihao/ttsmint-cloudflare/badges/score.svg)](https://glama.ai/mcp/servers/hongweihao/ttsmint-cloudflare)

Self-hosted, OpenAI-compatible text-to-speech and MCP server running directly on Cloudflare Workers — no VPS or Docker required. Includes an English Web UI, MP3 + SRT/VTT subtitles, ChatGPT OAuth, local accounts, and built-in usage quotas.

**Try it online (no sign-up):** [https://ttsmint.com/](https://ttsmint.com/)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https%3A%2F%2Fgithub.com%2Fhongweihao%2Fttsmint-cloudflare)

<p align="center">
  <img src="./docs/images/web-ui-tts.png" alt="TTSMint Web UI generating MP3 audio and SRT subtitles" width="48%" />
  <img src="./docs/images/mcp-api-settings.png" alt="TTSMint Settings page for MCP, ChatGPT OAuth, and API keys" width="48%" />
</p>

## Highlights

- **Pure Cloudflare Workers:** TypeScript implementation of the Edge online TTS WebSocket protocol running on Workers, D1, and private R2 — zero servers to manage.
- **OpenAI-compatible API + Subtitles:** Drop-in `POST /v1/audio/speech`, plus `POST /v1/audio/speech_subtitles` (MP3 + SRT/VTT) and `GET /v1/voices`.
- **MCP & ChatGPT OAuth:** Works with any Streamable HTTP MCP client (via API key) and ChatGPT Web (via OAuth 2.1), with inline audio playback and signed 24-hour R2 download links.
- **Private by default:** Built-in username/password login, admin invite & password-reset codes, personal API keys, and shared daily/concurrency limits so a public URL stays safe.

## One-Click Deploy to Cloudflare

1. **Enable R2 in Cloudflare:** Make sure your Cloudflare account has a `workers.dev` subdomain enabled and [R2 activated](https://developers.cloudflare.com/r2/get-started/) (the free tier covers light personal use; see [R2 pricing](https://developers.cloudflare.com/r2/pricing/)).
2. **Click Deploy:** Click the **Deploy to Cloudflare** button above, connect GitHub/GitLab, and pick a Worker name. Keep the default build (`npm run build`) and deploy (`npm run deploy`) commands — D1 and private R2 are provisioned automatically.
3. **Configure variables & secrets:** Fill in the following values during setup (or later under **Worker → Settings → Variables and Secrets**, then redeploy):

| Name | Type | Value |
| --- | --- | --- |
| `PUBLIC_ORIGIN` | Variable | Your Worker's HTTPS URL, e.g. `https://ttsmint-self-hosted.<subdomain>.workers.dev` (no trailing slash) |
| `LOCAL_AUTH_PEPPER` | Secret | Any random string (32+ chars, no spaces) — **back this up**, password verification depends on it |
| `LOCAL_AUTH_SETUP_TOKEN` | Secret | Any random string (32+ chars, no spaces) — one-time setup code to create the first admin |
| `MCP_DOWNLOAD_SIGNING_KEYS` | Secret | Any random string (32+ chars, no spaces) — signs 24-hour audio download links |

> Tip: Use your password manager to generate 3 separate random strings, or run `openssl rand -base64 32 | tr '+/' '-_' | tr -d '=\n'` three times. `MCP_DOWNLOAD_SIGNING_KEYS` also accepts a JSON key-ring (`{"activeKeyId":"v1","keys":{"v1":"..."}}`) if you need zero-downtime key rotation.

4. **Create your admin account:** Open `https://<your-worker>/account/local/`, enter a username, password (12+ chars), and your `LOCAL_AUTH_SETUP_TOKEN`. Once created, you can delete `LOCAL_AUTH_SETUP_TOKEN` from Worker secrets.

> Future updates rebuild automatically via Workers Builds and apply only new D1 migrations. If you attach a custom domain later, update `PUBLIC_ORIGIN` to match and reconnect OAuth clients.

## Manual CLI Deploy

Requires **Node.js 22.23.4+**, a Cloudflare account with R2 enabled, and a `workers.dev` subdomain.

```sh
git clone https://github.com/hongweihao/ttsmint-cloudflare.git
cd ttsmint-cloudflare
npm ci
npx wrangler login
npx wrangler d1 create ttsmint-self-hosted
npx wrangler r2 bucket create ttsmint-self-hosted-mcp-outputs
```

Paste the returned `database_id` into `wrangler.toml`, set `PUBLIC_ORIGIN` under `[vars]`, generate secrets, and deploy:

```sh
(umask 077 && node scripts/generate-secrets.mjs > .dev.vars)
npm run build
npm run deploy -- --secrets-file .dev.vars
```

Then visit `https://<your-worker>/account/local/` to create your admin account. Keep `LOCAL_AUTH_PEPPER` safe across future deployments (`npm run build && npm run deploy`).

## Local Development

```sh
npm ci
(umask 077 && node scripts/generate-secrets.mjs > .dev.vars)
npm run db:migrate:local
npm run build
npm run dev -- --var PUBLIC_ORIGIN:http://localhost:8787
```

Open `http://localhost:8787/account/local/` and use `LOCAL_AUTH_SETUP_TOKEN` from `.dev.vars` to initialize the admin account. (ChatGPT OAuth requires a public HTTPS URL.)

Run all local checks:

```sh
npm run typecheck
npm run check:site
npm run build
npm test
```

## OpenAI-Compatible API

Sign in and create an API key at `/account/settings/#mcp`. The same Bearer key works for both the TTS API and generic MCP clients.

### List voices (`GET /v1/voices`)

```sh
curl -s https://<your-worker>/v1/voices | head -c 500
```

Returns stable voice IDs (`ShortName`, e.g. `v_a7140b65`) along with Edge voice names (`FriendlyName`).

### Generate MP3 (`POST /v1/audio/speech`)

```sh
curl -X POST https://<your-worker>/v1/audio/speech \
  -H "Authorization: Bearer <your-api-key>" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "tts-1",
    "voice": "alloy",
    "input": "Hello from TTSMint.",
    "response_format": "mp3",
    "speed": 1.0
  }' \
  --output speech.mp3
```

Supports OpenAI voice aliases (`alloy`, `nova`, `shimmer`, `ash`, `echo`, `coral`, `sage`, `fable`, `onyx`) as well as any `ShortName` from `GET /v1/voices`.

### Generate MP3 + Subtitles (`POST /v1/audio/speech_subtitles`)

```sh
curl -X POST https://<your-worker>/v1/audio/speech_subtitles \
  -H "Authorization: Bearer <your-api-key>" \
  -H "Content-Type: application/json" \
  -d '{
    "voice": "v_a7140b65",
    "input": "Hello from TTSMint with synchronized subtitles.",
    "subtitle_format": "srt",
    "speed": 1.0
  }'
```

Returns JSON with `audio_content_base64`, `subtitle_format`, and `subtitle_content`.

### Python OpenAI SDK

```python
from openai import OpenAI

client = OpenAI(
    base_url="https://<your-worker>/v1",
    api_key="<your-api-key>",
)

with client.audio.speech.with_streaming_response.create(
    model="tts-1",
    voice="alloy",
    input="Hello from TTSMint via the OpenAI Python SDK.",
    response_format="mp3",
) as response:
    response.stream_to_file("output.mp3")
```

## MCP & ChatGPT Integration

Before deploying, you can browse the exposed tools, check the quality score, or test the server online with [MCP Inspector](https://glama.ai/mcp/inspector) on the [Glama MCP server listing](https://glama.ai/mcp/servers/hongweihao/ttsmint-cloudflare).

### Generic MCP clients (Streamable HTTP)

Create an API key at `/account/settings/#mcp` and configure:

- **URL:** `https://<your-worker>/mcp`
- **Header:** `Authorization: Bearer <your-api-key>`

Exposed tools: `list_voices`, `generate_speech`, and `list_recent_generations`.

### ChatGPT Web (OAuth)

In workspaces that support custom MCP connectors ([OpenAI docs](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)), add `https://<your-worker>/mcp` with **OAuth**:

1. Choose manual OAuth setup in ChatGPT, copy the callback URL, and register it at `/account/settings/#oauth`.
2. Paste the generated **Client ID** back into ChatGPT, leave **Client Secret** empty, and pick token auth method `none` if prompted.
3. If scopes are configurable, set `voices:read speech:generate generations:read offline_access`, then sign in on the consent page to authorize.
4. Test `list_voices` and `generate_speech` (`delivery=download` returns an inline player and a 24-hour signed download link; `list_recent_generations` recovers recent outputs without using quota).

## Usage Quotas

Web UI, API keys, and ChatGPT OAuth share the same per-account and instance-wide limits, reset daily at `00:00 UTC`. Adjust under `[vars]` in `wrangler.toml`:

| Variable | Default | Max | Description |
| --- | --- | --- | --- |
| `MCP_FREE_MAX_INPUT_CHARACTERS` | `2000` | `5000` | Max Unicode characters per request |
| `MCP_FREE_DAILY_REQUESTS_PER_USER` | `20` | `1000` | Daily requests per account |
| `MCP_FREE_DAILY_CHARACTERS_PER_USER` | `10000` | `1000000` | Daily characters per account |
| `MCP_FREE_DAILY_REQUESTS` | `100` | `1000` | Daily requests across the instance |
| `MCP_FREE_CONCURRENCY` | `2` | `10` | Instance concurrent generations (`1` per account) |

## Project Structure & Docs

- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — system topology, auth flow, D1 schema, R2 lifecycle, and security model
- [`SECURITY.md`](./SECURITY.md) — security model and vulnerability reporting
- [`CONTRIBUTING.md`](./CONTRIBUTING.md) — development workflow and PR checklist

## Troubleshooting

| Issue | What to check |
| --- | --- |
| Login says untrusted origin | Make sure `PUBLIC_ORIGIN` matches your browser URL's exact origin (no trailing slash) and redeploy. |
| Admin setup form not shown | Check that D1 migrations ran and `LOCAL_AUTH_PEPPER` + `LOCAL_AUTH_SETUP_TOKEN` are set. If an admin already exists, sign in or use a reset code. |
| Existing accounts fail to sign in after redeploy | Password hashes depend on `LOCAL_AUTH_PEPPER`; always keep the original value. |
| Download links fail | Verify private R2 bucket `MCP_OUTPUTS` is bound and `MCP_DOWNLOAD_SIGNING_KEYS` is set (32+ chars or valid JSON key-ring). |
| ChatGPT cannot connect | Confirm `/mcp` is reachable over public HTTPS and the registered callback URL matches ChatGPT exactly. |

## Disclaimer & License

- **Upstream protocol:** Pure TypeScript port of the Microsoft Edge online TTS WebSocket protocol, derived from [`rany2/edge-tts`](https://github.com/rany2/edge-tts).
- **Intended use:** Built for **personal and developer self-hosting**. Synthesis depends on a third-party online service with no enterprise SLA; users are responsible for complying with applicable terms and local laws.
- **License:** GPL-3.0 — see [LICENSE](./LICENSE), [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md), and [LICENSES/edge-tts.txt](./LICENSES/edge-tts.txt).
