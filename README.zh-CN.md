# TTSMint for Cloudflare Workers

[English](./README.md) | 简体中文

[![hongweihao/ttsmint-cloudflare MCP server](https://glama.ai/mcp/servers/hongweihao/ttsmint-cloudflare/badges/score.svg)](https://glama.ai/mcp/servers/hongweihao/ttsmint-cloudflare)

部署在 Cloudflare Workers 上的开源文本转语音（TTS）与 MCP 服务，不需要 VPS 或 Docker。开箱即带英文网页端、OpenAI 兼容语音接口、MP3 + SRT/VTT 字幕、ChatGPT OAuth、本地账号登录和配额管理。

**免注册在线体验：** [https://ttsmint.com/](https://ttsmint.com/)

[![一键部署到 Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https%3A%2F%2Fgithub.com%2Fhongweihao%2Fttsmint-cloudflare)

<p align="center">
  <img src="./docs/images/web-ui-tts.png" alt="TTSMint 网页端生成 MP3 音频与 SRT 字幕" width="48%" />
  <img src="./docs/images/mcp-api-settings.png" alt="TTSMint 设置页（MCP、ChatGPT OAuth 与 API Key）" width="48%" />
</p>

## 核心特性

- **纯 Cloudflare Workers 运行**：用 TypeScript 实现了 Edge 在线 TTS WebSocket 协议，直接跑在 Workers + D1 + 私有 R2 上，零服务器运维。
- **OpenAI 兼容 API + 同步字幕**：支持 `POST /v1/audio/speech`、`POST /v1/audio/speech_subtitles`（MP3 + SRT/VTT）和 `GET /v1/voices`。
- **原生支持 MCP 与 ChatGPT OAuth**：通用 MCP 客户端可用 API Key 接入，ChatGPT 网页端支持 OAuth 2.1 授权，带对话内播放和 24 小时私有 R2 下载链接。
- **自带门禁，挂公网不怕被刷**：内置用户名密码登录、管理员邀请码/重置码、个人 API Key 以及全站共享的日限额与并发控制。

## 一键部署到 Cloudflare

1. **开通 R2**：登录 Cloudflare，确认已启用 `workers.dev` 子域名并在控制台[激活 R2](https://developers.cloudflare.com/r2/get-started/)（免费额度足够轻量个人使用，详见 [R2 定价](https://developers.cloudflare.com/r2/pricing/)）。
2. **点击一键部署**：点击上方的 **一键部署到 Cloudflare** 按钮，连接 GitHub/GitLab 并填一个 Worker 名称。构建命令（`npm run build`）和部署命令（`npm run deploy`）保持默认即可，向导会自动创建 D1 数据库和私有 R2 桶。
3. **填写环境变量与密钥**：在部署向导中填入以下 4 项（如果向导跳过了变量步骤，可在部署后进入 Worker 的「设置 → 变量和机密」补填并重新部署）：

| 名称 | 类型 | 填写说明 |
| --- | --- | --- |
| `PUBLIC_ORIGIN` | 变量 | 你的 Worker 访问地址，例如 `https://ttsmint-self-hosted.<你的子域名>.workers.dev`（末尾不要斜杠） |
| `LOCAL_AUTH_PEPPER` | 密钥 | 任意 32 位以上随机字符串（不含空格），**务必备份**，所有密码校验都依赖它 |
| `LOCAL_AUTH_SETUP_TOKEN` | 密钥 | 任意 32 位以上随机字符串（不含空格），用于首次创建管理员账号 |
| `MCP_DOWNLOAD_SIGNING_KEYS` | 密钥 | 任意 32 位以上随机字符串（不含空格），用于签发 24 小时音频下载链接 |

> 小提示：直接用密码管理器生成 3 个不同的随机密码填进去即可；习惯终端的话，也可以跑三次 `openssl rand -base64 32 | tr '+/' '-_' | tr -d '=\n'`。如需密钥轮换，`MCP_DOWNLOAD_SIGNING_KEYS` 也支持 JSON 密钥环格式（`{"activeKeyId":"v1","keys":{"v1":"..."}}`）。

4. **初始化管理员**：部署完成后打开 `https://<你的地址>/account/local/`，填写用户名、密码（至少 12 位）和刚设置的 `LOCAL_AUTH_SETUP_TOKEN` 即可进入使用。创建完成后可删除 `LOCAL_AUTH_SETUP_TOKEN`。

> 后续同步代码更新时，Cloudflare 会自动重新构建并只执行新增的 D1 迁移。如果绑定了自定义域名，记得同步修改 `PUBLIC_ORIGIN` 并重新授权 OAuth 客户端。

## 手动命令行部署

需要 **Node.js 22.23.4+**、已激活 R2 的 Cloudflare 账号和已启用的 `workers.dev` 子域名。

```sh
git clone https://github.com/hongweihao/ttsmint-cloudflare.git
cd ttsmint-cloudflare
npm ci
npx wrangler login
npx wrangler d1 create ttsmint-self-hosted
npx wrangler r2 bucket create ttsmint-self-hosted-mcp-outputs
```

将返回的 `database_id` 填入 `wrangler.toml`，把 `[vars]` 里的 `PUBLIC_ORIGIN` 改成你的 HTTPS 地址，然后生成密钥并部署：

```sh
(umask 077 && node scripts/generate-secrets.mjs > .dev.vars)
npm run build
npm run deploy -- --secrets-file .dev.vars
```

首次部署后打开 `https://<你的地址>/account/local/` 初始化管理员。后续升级沿用原有密钥，执行 `npm run build && npm run deploy` 即可。

## 本地开发与测试

```sh
npm ci
(umask 077 && node scripts/generate-secrets.mjs > .dev.vars)
npm run db:migrate:local
npm run build
npm run dev -- --var PUBLIC_ORIGIN:http://localhost:8787
```

浏览器打开 `http://localhost:8787/account/local/`，用 `.dev.vars` 里的 `LOCAL_AUTH_SETUP_TOKEN` 创建管理员。（ChatGPT OAuth 联调需要公网 HTTPS 地址。）

运行完整本地检查：

```sh
npm run typecheck
npm run check:site
npm run build
npm test
```

## OpenAI 兼容 API 示例

登录后在 `/account/settings/#mcp` 创建个人 API Key，同一把 Key 可同时用于 TTS API 和通用 MCP 客户端。

### 查询音色（`GET /v1/voices`）

```sh
curl -s https://<你的实例域名>/v1/voices | head -c 500
```

返回稳定的音色 ID（`ShortName`，例如 `v_fc7eb711`）和对应的 Edge 音色名（`FriendlyName`）。

### 生成 MP3（`POST /v1/audio/speech`）

```sh
curl -X POST https://<你的实例域名>/v1/audio/speech \
  -H "Authorization: Bearer <你的 API Key>" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "tts-1",
    "voice": "alloy",
    "input": "你好，这是来自 TTSMint 自建版的语音测试。",
    "response_format": "mp3",
    "speed": 1.0
  }' \
  --output speech.mp3
```

`voice` 支持 OpenAI 别名（`alloy`、`nova`、`shimmer`、`ash`、`echo`、`coral`、`sage`、`fable`、`onyx`）以及 `GET /v1/voices` 返回的任意 `ShortName`。

### 生成 MP3 + 字幕（`POST /v1/audio/speech_subtitles`）

```sh
curl -X POST https://<你的实例域名>/v1/audio/speech_subtitles \
  -H "Authorization: Bearer <你的 API Key>" \
  -H "Content-Type: application/json" \
  -d '{
    "voice": "v_fc7eb711",
    "input": "你好，这是带同步字幕的语音合成测试。",
    "subtitle_format": "srt",
    "speed": 1.0
  }'
```

返回包含 `audio_content_base64`、`subtitle_format` 和 `subtitle_content` 的 JSON。

### Python OpenAI SDK

```python
from openai import OpenAI

client = OpenAI(
    base_url="https://<你的实例域名>/v1",
    api_key="<你的 API Key>",
)

with client.audio.speech.with_streaming_response.create(
    model="tts-1",
    voice="alloy",
    input="Hello from TTSMint via the OpenAI Python SDK.",
    response_format="mp3",
) as response:
    response.stream_to_file("output.mp3")
```

## 连接 MCP 与 ChatGPT

部署前也可以先在 [Glama MCP 目录页](https://glama.ai/mcp/servers/hongweihao/ttsmint-cloudflare) 浏览该 MCP Server 的工具定义与质量评分，或通过 [MCP Inspector](https://glama.ai/mcp/inspector) 在线调试。

### 通用 MCP 客户端（Streamable HTTP）

在 `/account/settings/#mcp` 创建 API Key 后填入：

- **URL**：`https://<你的实例域名>/mcp`
- **Header**：`Authorization: Bearer <你的 API Key>`

提供 `list_voices`、`generate_speech`、`list_recent_generations` 三个工具。

### ChatGPT 网页端（OAuth）

在支持自定义 MCP 的工作区中（[官方文档](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)），添加 `https://<你的实例域名>/mcp` 并选择 **OAuth**：

1. 在 ChatGPT 选择手动配置 OAuth，复制回调 URL 并登记到实例的 `/account/settings/#oauth`。
2. 把生成的 **Client ID** 填回 ChatGPT，**Client Secret** 留空；若需选择认证方式，选 `none`。
3. 如可填 scopes，填写 `voices:read speech:generate generations:read offline_access`，在授权页用本地账号登录确认。
4. 先测 `list_voices`，再调 `generate_speech`（`delivery=download` 会返回内嵌播放器和 24 小时签名下载链接；`list_recent_generations` 可找回历史结果，不重复扣额度）。

## 配额与变量

网页端、API Key 和 ChatGPT 共用同一账号与实例额度，每天 `00:00 UTC` 重置。可在 `wrangler.toml` 的 `[vars]` 调整：

| 变量 | 默认值 | 上限 | 说明 |
| --- | --- | --- | --- |
| `MCP_FREE_MAX_INPUT_CHARACTERS` | `2000` | `5000` | 单次最大 Unicode 字符数 |
| `MCP_FREE_DAILY_REQUESTS_PER_USER` | `20` | `1000` | 每账号每日请求上限 |
| `MCP_FREE_DAILY_CHARACTERS_PER_USER` | `10000` | `1000000` | 每账号每日字符上限 |
| `MCP_FREE_DAILY_REQUESTS` | `100` | `1000` | 实例每日总请求上限 |
| `MCP_FREE_CONCURRENCY` | `2` | `10` | 实例最大并发数（单账号最多 `1`） |

## 工程文档

- [架构说明（docs/ARCHITECTURE.md）](./docs/ARCHITECTURE.md)
- [安全政策（SECURITY.md）](./SECURITY.md)
- [贡献指南（CONTRIBUTING.md）](./CONTRIBUTING.md)

## 常见问题排查

| 现象 | 检查项 |
| --- | --- |
| 登录提示来源不受信任 | 确认 `PUBLIC_ORIGIN` 与浏览器地址的 origin 完全一致（末尾无斜杠），修改后重新部署。 |
| 打不开管理员初始化表单 | 确认 D1 迁移已执行，且 `LOCAL_AUTH_PEPPER` 与 `LOCAL_AUTH_SETUP_TOKEN` 已配置。如已有管理员，请直接登录或用重置码。 |
| 升级后旧账号无法登录 | 密码校验依赖原 `LOCAL_AUTH_PEPPER`，升级时不要更换该密钥。 |
| 下载链接报错 | 确认已绑定私有 R2 桶 `MCP_OUTPUTS`，且 `MCP_DOWNLOAD_SIGNING_KEYS` 为 32 位以上随机串或合法 JSON 密钥环。 |
| ChatGPT 连不上 | 确认 `/mcp` 为公网 HTTPS 地址，且登记的回调 URL 与 ChatGPT 界面完全一致。 |

## 免责声明与许可

- **上游协议**：纯 TypeScript 实现的 Microsoft Edge 在线 TTS WebSocket 协议，派生自 [`rany2/edge-tts`](https://github.com/rany2/edge-tts)。
- **使用边界**：面向**个人与开发者自建使用**。语音合成依赖第三方在线服务，不提供企业级 SLA；使用者需自行遵守相关条款与当地法规。
- **开源协议**：GPL-3.0，详见 [LICENSE](./LICENSE)、[THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) 和 [LICENSES/edge-tts.txt](./LICENSES/edge-tts.txt)。
