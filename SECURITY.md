# Security Policy

## Security Architecture Summary

TTSMint Self-Hosted is designed with defense-in-depth defaults for Cloudflare Workers:

- **Password Storage**: Local passwords are protected using HMAC-SHA256 with `LOCAL_AUTH_PEPPER` followed by 600,000 iterations of PBKDF2-SHA256 and constant-time comparison (including dummy derivation on unknown usernames to prevent timing enumeration).
- **Session & CSRF Protection**: Sessions use `__Host-ttsmint_session` cookies (`HttpOnly; Secure; SameSite=Lax; Path=/`), stored as SHA-256 hashes in D1. Mutating web routes require both `X-TTSMint-Client: web` and strict `Origin` matching against `PUBLIC_ORIGIN`.
- **Token & Capability Hashing**: API keys (`tmcp_`), OAuth codes (`tmco_`), OAuth access/refresh tokens (`tmoa_`/`tmor_`), and invite/reset tokens are stored as SHA-256 digests only. R2 download capabilities are HMAC-SHA256 signed with key rotation support (`MCP_DOWNLOAD_SIGNING_KEYS`) and fail closed if the backing key or OAuth grant is revoked.
- **Content Security Policy & Transport**: HTML assets enforce a strict `default-src 'self'` CSP with `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and HTTPS `Strict-Transport-Security`.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately through **GitHub Security Advisories** on this repository (`Security` tab -> `Advisories` -> `Report a vulnerability`).

Include as much detail as possible to reproduce the issue (affected endpoint or file, reproduction steps, and potential impact). We will acknowledge reports promptly and coordinate a fix before public disclosure.
