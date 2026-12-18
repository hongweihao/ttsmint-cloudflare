# TTSMint 自建版

[English](./README.md) | 简体中文

**零 VPS 部署到 Cloudflare Workers 的开源 TTS 与 MCP 服务。** 内置干净的英文网页界面、OpenAI 兼容语音接口、MP3 与 SRT/VTT 字幕生成、MCP Streamable HTTP 与 ChatGPT OAuth 接入、本地账号体系及原子配额控制。

- **开源仓库：** [https://github.com/hongweihao/ttsmint-cloudflare](https://github.com/hongweihao/ttsmint-cloudflare)
- **免注册在线体验：** [https://ttsmint.com/](https://ttsmint.com/)

[![一键部署到 Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https%3A%2F%2Fgithub.com%2Fhongweihao%2Fttsmint-cloudflare)

<p align="center">
  <img src="./docs/images/web-ui-tts.png" alt="TTSMint 自建版网页界面生成 MP3 音频与 SRT 字幕" width="48%" />
  <img src="./docs/images/mcp-api-settings.png" alt="TTSMint 自建版设置页（MCP、ChatGPT OAuth 与 API Key）" width="48%" />
</p>

## 为什么选择 TTSMint 自建版？

1. **零 VPS，纯 Cloudflare Workers 运行** — 基于纯 TypeScript 实现 Edge 在线 TTS WebSocket 协议，直接运行在 Cloudflare Workers、D1 与私有 R2 上，无需维护服务器或 Docker 容器。
2. **OpenAI 兼容 TTS API + 字幕输出** — 提供 `POST /v1/audio/speech`、`POST /v1/audio/speech_subtitles`、`GET /v1/voices` 与 `GET /health`（`/healthz`），支持流式 MP3 以及 Base64 音频 + 同步 SRT/VTT 字幕。
3. **原生 MCP Streamable HTTP + ChatGPT OAuth** — 通用 MCP 客户端可通过个人 API Key 直接调用，ChatGPT 网页端支持 OAuth 2.1 授权接入，自带内联播放器、24 小时有效私有 R2 签名下载链接及 `list_recent_generations` 任务找回。
4. **内置安全认证与配额体系** — 内置用户名密码登录、管理员签发一次性邀请码与密码重置码、个人 API Key 管理、严格 CSP/HSTS 安全头，以及网页/API/MCP 共享的 D1 日限额与并发控制。

## 一键部署到 Cloudflare

1. 登录 Cloudflare，在 **Workers 和 Pages** 开通自己的 `workers.dev` 子域名，并在控制台激活 **R2**。Cloudflare 免费额度可覆盖轻量个人使用，R2 超额部分按平台费率计费（[开通 R2](https://developers.cloudflare.com/r2/get-started/) · [R2 定价](https://developers.cloudflare.com/r2/pricing/)）。
2. 准备 **3 个独立的随机密钥**（无需克隆仓库、无需安装 Node.js、无需命令行）：
   - **推荐方式（零命令行）：** 直接使用密码管理器生成 **3 个互不相同的随机密钥**（每个**至少 32 位**、**不含空格**；填写纯字符串作为 `MCP_DOWNLOAD_SIGNING_KEYS` 时请不要以 `{` 开头）。同时，`MCP_DOWNLOAD_SIGNING_KEYS` 也完全兼容 JSON 密钥环格式（`{"activeKeyId":"v1","keys":{"v1":"<43位base64url>"}}`），方便高级用户后续轮换密钥。
   - **可选终端一行命令（免 clone、免 Node）：** 喜欢命令行的用户可执行三次 `openssl rand -base64 32 | tr '+/' '-_' | tr -d '=\n'` 生成三个独立的 43 位随机密钥。
3. 点击上方的**一键部署到 Cloudflare** 按钮，连接 GitHub 或 GitLab，选择你的 Cloudflare 账户和 Worker 名称。向导会自动创建 D1 数据库与私有 R2 桶。保持默认构建命令（`npm run build`）和部署命令（`npm run deploy`），部署命令会在发布前自动执行 D1 迁移（[Cloudflare 部署按钮文档](https://developers.cloudflare.com/workers/platform/deploy-buttons/)）。
4. 将 `PUBLIC_ORIGIN` 设为最终 Worker 的 HTTPS 地址（如 `https://<Worker名>.<你的子域名>.workers.dev`，末尾不要加斜杠），并将第 2 步准备的三个密钥分别填入同名 **Secret** 字段（`LOCAL_AUTH_PEPPER`、`LOCAL_AUTH_SETUP_TOKEN`、`MCP_DOWNLOAD_SIGNING_KEYS`）。如果向导跳过了环境变量设置，可在生成仓库的 `wrangler.toml` 中修改 `PUBLIC_ORIGIN`，并在 Worker「设置 → 变量和机密」添加三个 Secret 后重新部署。R2 桶保持私有即可。
5. 打开部署地址的 `/account/local/`。首次访问会显示 **Create administrator account**，填写用户名、至少 12 位密码以及初始化码（即 `LOCAL_AUTH_SETUP_TOKEN` 的值）。管理员创建成功后可删除 `LOCAL_AUTH_SETUP_TOKEN`。后续管理员可在 **Manage account** 中生成邀请码和重置码。

后续同步上游代码更新时，Workers Builds 会自动重新构建，`npm run deploy` 仅执行尚未应用的新迁移。若绑定自定义域名，请同步更新 `PUBLIC_ORIGIN` 并用新域名重新授权 OAuth 客户端。

## 从源码手动部署

在本地准备 **Node.js 22.23.4+**、已激活 **R2** 的 Cloudflare 账户和已启用的 `workers.dev` 子域名。以下示例沿用 `wrangler.toml` 中的默认资源名，可按需修改。

```sh
git clone https://github.com/hongweihao/ttsmint-cloudflare.git
cd ttsmint-cloudflare
npm ci
npx wrangler login
npx wrangler d1 create ttsmint-self-hosted
npx wrangler r2 bucket create ttsmint-self-hosted-mcp-outputs
```

将 D1 命令返回的 `database_id` 填入 `wrangler.toml` 的 `[[d1_databases]]`，并将 `[vars]` 中的 `PUBLIC_ORIGIN` 改为你的 HTTPS 地址（末尾无斜杠）。如果更改了资源名称，同步修改配置中的 `name`、`database_name` 或 `bucket_name`。

```sh
(umask 077 && node scripts/generate-secrets.mjs > .dev.vars)
npm run build
npm run deploy -- --secrets-file .dev.vars
```

请妥善保管 `LOCAL_AUTH_PEPPER`，已有账号的密码校验依赖它。后续更新部署时沿用原有 Secret，执行 `npm run build && npm run deploy` 即可。首次远程部署后访问 `/account/local/` 初始化管理员账号。

## 本地开发与验证

```sh
npm ci
(umask 077 && node scripts/generate-secrets.mjs > .dev.vars)
npm run db:migrate:local
npm run build
npm run dev -- --var PUBLIC_ORIGIN:http://localhost:8787
```

在浏览器打开 `http://localhost:8787/account/local/`，使用 `.dev.vars` 中 `LOCAL_AUTH_SETUP_TOKEN` 的值作为初始化码。如需测试 ChatGPT 网页端接入，需使用公网可访问的 HTTPS 部署地址。

提交变更前可执行完整本地门禁校验：

```sh
npm run typecheck
npm run check:site
npm run build
npm test
```

## 目录结构与工程文档

```text
.
├── .github/workflows/ci.yml  # GitHub Actions CI（typecheck / astro check / build / vitest）
├── docs/ARCHITECTURE.md      # 英文架构文档（系统拓扑、鉴权链路、D1/R2 模型与安全设计）
├── migrations/               # D1 SQLite 迁移脚本（0001..0016）
├── scripts/                  # 本地密钥生成脚本
├── site/                     # Astro 静态前端与客户端脚本
├── src/                      # Cloudflare Worker 核心逻辑（auth / oauth / mcp / speech / voices）
├── test/                     # 独立 Vitest 单测与 SQLite 集成测试
├── CONTRIBUTING.md           # 本地开发与 PR 贡献指南
├── SECURITY.md               # 安全架构与漏洞反馈流程
└── wrangler.toml             # Worker、D1、R2 与定时清理配置
```

- [架构说明（docs/ARCHITECTURE.md）](./docs/ARCHITECTURE.md)
- [安全政策（SECURITY.md）](./SECURITY.md)
- [贡献指南（CONTRIBUTING.md）](./CONTRIBUTING.md)

## OpenAI 兼容 API 示例

登录自建实例后，在 `/account/settings/#mcp` 创建个人 API Key。同一把 Key 可用于 OpenAI 兼容语音接口和通用 MCP 客户端。

### 1. 查询可用音色（`GET /v1/voices`）

```sh
curl -s https://<你的实例域名>/v1/voices | head -c 500
```

接口返回稳定的 `ShortName` 音色 ID（如 `v_a7140b65` 对应 `en-US-AvaMultilingualNeural`，`v_fc7eb711` 对应 `zh-CN-XiaoxiaoNeural`）以及 `FriendlyName`（自建模式下展示 Edge 原始音色名）。

### 2. 生成 MP3 音频（`POST /v1/audio/speech`）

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

`voice` 支持标准 OpenAI 别名（`alloy`、`nova`、`shimmer`、`ash`、`echo`、`coral`、`sage`、`fable`、`onyx`），也支持 `GET /v1/voices` 返回的任意 `ShortName`。

### 3. 生成 MP3 + SRT/VTT 字幕（`POST /v1/audio/speech_subtitles`）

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

返回包含 `audio_content_base64`、`subtitle_format` 和 `subtitle_content` 的 JSON 响应。

### 4. Python OpenAI SDK 示例

```python
from openai import OpenAI

client = OpenAI(
    base_url="https://<你的实例域名>/v1",
    api_key="<你的 API Key>",
)

with client.audio.speech.with_streaming_response.create(
    model="tts-1",
    voice="alloy",
    input="Hello from TTSMint self-hosted via the OpenAI Python SDK.",
    response_format="mp3",
) as response:
    response.stream_to_file("output.mp3")
```

## 连接 MCP 客户端与 ChatGPT 网页端（OAuth）

**通用 MCP 客户端**使用 Streamable HTTP。登录实例并在 `/account/settings/#mcp` 创建 API Key 后配置：

- **Server URL：** `https://<你的实例域名>/mcp`
- **Authorization Header：** `Authorization: Bearer <你的 API Key>`

可用工具包括 `list_voices`、`generate_speech` 与 `list_recent_generations`。

**ChatGPT 网页端（OAuth）**需在允许添加自定义 MCP 服务器的工作区中使用（[ChatGPT 自定义 MCP 文档](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)）。连接地址填写 `https://<你的实例域名>/mcp`，认证方式选择 **OAuth**：

1. 在 ChatGPT 选择手动配置 OAuth 客户端，复制界面给出的回调 URL，并在实例的 `/account/settings/#oauth` 页面完成登记。
2. 将实例生成的 **Client ID** 填回 ChatGPT，**Client Secret** 留空；如界面要求选择令牌端点认证方式，请选择 `none`。
3. 如支持配置 scopes，请填写 `voices:read speech:generate generations:read offline_access`。在弹出的授权页用本地用户名和密码登录确认授权。
4. 先测试 `list_voices`，再使用 `generate_speech`（设置 `delivery=download`）获取对话内嵌播放器与 24 小时有效的私有 R2 下载链接；如需找回历史结果可调用 `list_recent_generations`。

## 免费额度与变量配置

网页端、个人 API Key 与 ChatGPT OAuth 共用同一账号与实例配额，每日 `00:00 UTC` 重置；读取已有下载结果不消耗生成额度。可在 `wrangler.toml` 的 `[vars]` 中按需调整：

| 变量名 | 默认值 | 上限 | 用途 |
| --- | --- | --- | --- |
| `MCP_FREE_MAX_INPUT_CHARACTERS` | `2000` | `5000` | 单次输入最大 Unicode 字符数 |
| `MCP_FREE_DAILY_REQUESTS_PER_USER` | `20` | `1000` | 每账号每日生成尝试次数上限 |
| `MCP_FREE_DAILY_CHARACTERS_PER_USER` | `10000` | `1000000` | 每账号每日输入字符数上限 |
| `MCP_FREE_DAILY_REQUESTS` | `100` | `1000` | 全实例每日生成尝试次数上限 |
| `MCP_FREE_CONCURRENCY` | `2` | `10` | 全实例最大并发合成数（单账号最多 `1`） |

语音合成依赖上游在线语音服务，请遵守适用使用条款，并在收到限流响应时按 `Retry-After` 等待。

## 部署排查

| 现象 | 检查项 |
| --- | --- |
| 构建成功，登录提示来源不受信任 | 确认 `PUBLIC_ORIGIN` 与浏览器访问地址的 origin（协议、域名、端口，无末尾斜杠）完全一致，并重新部署 Worker。 |
| 初始化管理员入口不可用 | 确认 D1 迁移已成功执行，且 `LOCAL_AUTH_PEPPER` 与 `LOCAL_AUTH_SETUP_TOKEN` 已配置。若已存在管理员，请使用登录或密码重置码。 |
| 已有账号后更换 Secret 导致无法登录 | 密码校验依赖原 `LOCAL_AUTH_PEPPER`，升级或重新部署时务必沿用原值。 |
| MCP 下载链接失效或报错 | 确认已绑定私有 R2 桶 `MCP_OUTPUTS`，且 `MCP_DOWNLOAD_SIGNING_KEYS` 为至少 32 位不含空白的随机字符串或合法的 JSON 密钥环（例如 `scripts/generate-secrets.mjs` 的输出）。 |
| ChatGPT 找不到工具或 OAuth 回调失败 | 确认使用公网可访问的 HTTPS `/mcp` 地址、实例登记的回调 URL 与 ChatGPT 界面完全一致，且工作区允许自定义 MCP 服务器。 |

## 上游协议、免责声明与开源许可

- **协议与上游归属：** 本项目以纯 TypeScript 实现 Microsoft Edge 在线 TTS WebSocket 协议，语音核心派生自 [`rany2/edge-tts`](https://github.com/rany2/edge-tts)。
- **定位与免责声明：** 本项目面向**个人与开发者自建使用**。由于语音合成依赖第三方在线端点，其可用性与上游策略可能随时变更，本项目**不提供企业级 SLA**。使用者需自行遵守适用第三方条款、内容合规规范及所在地区法律法规。
- **开源许可：** 遵循 **GPL-3.0** 协议发布，完整文本见 [LICENSE](./LICENSE) 与 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)（上游 `edge-tts` 许可保留在 [LICENSES/edge-tts.txt](./LICENSES/edge-tts.txt)）。
