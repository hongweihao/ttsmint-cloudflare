# Contributing

Thank you for contributing to TTSMint Self-Hosted!

## Prerequisites

- **Node.js 22.23.4+** (see `.node-version`)
- **npm** (comes with Node.js)

## Local Development Setup

```sh
npm ci
(umask 077 && node scripts/generate-secrets.mjs > .dev.vars)
npm run db:migrate:local
npm run build
npm run dev -- --var PUBLIC_ORIGIN:http://localhost:8787
```

Never commit `.dev.vars`, `.env*`, or any real secrets, API keys, or account IDs.

## Running Checks & Tests

Before opening a pull request, verify that every local check passes:

```sh
npm run typecheck
npm run check:site
npm run build
npm test
```

## Code & Pull Request Guidelines

- Keep TypeScript `strict: true` clean with zero unused locals or parameters.
- Add or update Vitest coverage under `test/` for any behavioral, protocol, or security change.
- Keep commits focused and descriptive (for example, `feat: ...`, `fix: ...`, `docs: ...`).
- Avoid adding third-party analytics, tracking scripts, or external runtime dependencies that weaken the self-hosted security headers.
- All contributions are licensed under **GPL-3.0** (see [LICENSE](./LICENSE)).
