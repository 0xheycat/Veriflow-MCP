<div align="center">

<img src="assets/logo.svg" alt="Veriflow MCP" width="840" />

# Veriflow MCP

**Self-hosted verification, browser QA, and VPS operator runtime for AI agents.**

[![Version](https://img.shields.io/badge/version-2.0.0-0A84FF?style=flat-square)](https://github.com/0xheycat/Purr-Verify-MCP/releases)
[![Tools](https://img.shields.io/badge/MCP_Tools-47-1C1C1E?style=flat-square&labelColor=0B0B0D)](#mcp-tools-47)
[![OAuth 2.1](https://img.shields.io/badge/OAuth_2.1-PKCE_S256_%2B_Ed25519-30D158?style=flat-square&labelColor=0B0B0D)](#oauth-21--security)
[![Runtime](https://img.shields.io/badge/runtime-Bun_1.3_%2B_Next.js_16-1C1C1E?style=flat-square&labelColor=0B0B0D)](#deploy)
[![License](https://img.shields.io/badge/license-MIT-6E6E73?style=flat-square&labelColor=0B0B0D)](LICENSE)

[Quickstart](#quickstart) · [Connect Your Agent](#connect-your-agent) · [Deploy](#deploy) · [MCP Tools](#mcp-tools-47) · [Environment](#environment)

</div>

Veriflow MCP gives coding agents a real, private execution environment: fresh GitHub clone verification, local VPS project inspection, persistent Pursr browser QA sessions, server-owned environment profiles, durable SQLite WAL job history, and redacted evidence.

Built for single-owner self-hosting—**one required environment variable (`VERIFY_TOKEN`)**, automatic Ed25519 OAuth key derivation, and an Apple macOS Sequoia consent UI with granular per-session permissions.

## Why Veriflow MCP

- **47 Production MCP Tools**: Fresh clone builds, local VPS inspection, PM2/systemd/Docker operator actions, streaming binary uploads, and persistent Playwright/Pursr browser QA.
- **Minimalist 1-Env Setup**: Set `VERIFY_TOKEN` and deploy. OAuth Ed25519 signing keys, owner passcode, issuer URLs, and timeouts configure themselves automatically (add `GITHUB_TOKEN` only for private repo clones).
- **Apple macOS Sequoia OAuth 2.1**: Frosted dark glass consent screen at `/oauth/authorize` with granular toggles (`Read & Inspect` · `Run & Operate` · `Share Links`), PKCE S256, and strict CSP headers.
- **Secrets Stay Server-Side**: Reference server secrets via `@server:<alias>` or named `VERIFY_SERVER_ENV_PROFILES` without exposing credentials to prompts, logs, or share links.

## Quickstart

```bash
git clone https://github.com/0xheycat/Purr-Verify-MCP.git
cd Purr-Verify-MCP
cp .env.example .env   # set VERIFY_TOKEN
bun install --frozen-lockfile
bun run dev
```

Verify the server is online:

```bash
curl http://localhost:3000/api/health
```

- **MCP Endpoint**: `https://your-host/mcp`
- **OAuth Discovery**: `https://your-host/.well-known/oauth-protected-resource`
- **Dashboard**: `https://your-host/`

## Connect Your Agent

<details open>
<summary><strong>ChatGPT (OAuth 2.1 Connector)</strong></summary>

1. Open **Settings → Connectors → Add Custom MCP**.
2. Enter your MCP URL: `https://your-host/mcp`.
3. Select **OAuth** and click **Connect**—Veriflow auto-discovers `/oauth/authorize` and `/oauth/exchange` via Dynamic Client Registration.
4. Approve permissions on the macOS consent sheet using your `VERIFY_TOKEN` (or `OAUTH_OWNER_CODE`).

</details>

<details>
<summary><strong>Claude Desktop / Claude Code</strong></summary>

Add to `.mcp.json` or `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "veriflow": {
      "type": "http",
      "url": "https://your-host/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_VERIFY_TOKEN"
      }
    }
  }
}
```

</details>

<details>
<summary><strong>Cursor</strong></summary>

Add to `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "veriflow": {
      "url": "https://your-host/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_VERIFY_TOKEN"
      }
    }
  }
}
```

</details>

<details>
<summary><strong>OpenAI Codex CLI</strong></summary>

Add to `~/.codex/config.toml`:

```toml
[mcp_servers.veriflow]
url = "https://your-host/mcp"
bearer_token_env_var = "VERIFY_TOKEN"
```

</details>

<details>
<summary><strong>Gemini CLI</strong></summary>

Add to `~/.gemini/settings.json`:

```json
{
  "mcpServers": {
    "veriflow": {
      "httpUrl": "https://your-host/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_VERIFY_TOKEN"
      }
    }
  }
}
```

</details>

## Deploy

| Platform | Setup | Config File |
|---|---|---|
| **Docker / VPS** | `docker build -t veriflow-mcp . && docker run -p 3000:3000 -e VERIFY_TOKEN=... veriflow-mcp` | [`Dockerfile`](Dockerfile) |
| **Railway** | Connect repo → set `VERIFY_TOKEN` → deploy | [`railway.json`](railway.json) |
| **Render** | Blueprint deploy → auto-generates `VERIFY_TOKEN` | [`render.yaml`](render.yaml) |
| **Bare Metal / PM2** | `bun install --frozen-lockfile && bun run build && bun run start` | [`package.json`](package.json) |

## Environment

Only **one** variable is required to run both MCP and OAuth 2.1 in production:

| Variable | Required | Description |
|---|---|---|
| `VERIFY_TOKEN` | **Yes** | Bearer token for MCP/REST, default OAuth passcode, and deterministic Ed25519 key seed. |
| `GITHUB_TOKEN` | No | GitHub PAT for cloning private repositories. |

<details>
<summary><strong>Optional advanced overrides</strong></summary>

| Variable | Default | Description |
|---|---|---|
| `PUBLIC_BASE_URL` | Auto-detected | Explicit public origin (e.g. `https://verify.yourdomain.com`). |
| `OAUTH_OWNER_CODE` | `VERIFY_TOKEN` | Separate passcode for the OAuth consent page. |
| `OAUTH_PRIVATE_KEY` | Derived from `VERIFY_TOKEN` | Custom Ed25519 PEM private key for JWT signing. |
| `ALLOWED_REPOS` | `*` (all repos) | Comma-separated `owner/repo` allowlist. |
| `VERIFY_SERVER_ENV_PROFILES` | `{}` | JSON map of server-owned env profiles selected by public label. |
| `VERIFY_SERVER_ENV_REF_ALLOWLIST` | *(empty)* | Comma-separated `<alias>=<ENV_KEY>` mappings for `@server:<alias>`. |
| `VERIFY_DATA_DIR` | `.verify-data` | Durable SQLite WAL history, OAuth state, and share links directory. |
| `WORKDIR_BASE` | OS temp dir | Ephemeral workspace directory for fresh repo clones. |

</details>

## MCP Tools (47)

All tool names remain 100% backward-compatible with v1 clients and prompts.

| Scope | Group | Tools |
|---|---|---|
| `verify:read` | **Guide & Diagnostics** | `read_operating_guide`, `health_check`, `list_allowed_commands`, `auth_status`, `debug_status`, `debug_last_errors` |
| `verify:read` | **History & Logs** | `list_verification_jobs`, `get_verification_job`, `search_verification_history`, `get_latest_verification`, `get_verification_summary`, `compare_verification_jobs`, `get_job_log_chunk`, `search_job_logs`, `list_share_links` |
| `verify:read` | **VPS Inspection & Env** | `purr_discover_projects`, `purr_inspect_project`, `purr_inspect_runtime`, `purr_inspect_environment`, `purr_plan_deployment`, `purr_get_job_status`, `purr_get_job_logs`, `purr_list_server_env_aliases`, `purr_list_server_env_profiles` |
| `verify:read` | **Browser QA (Read)** | `purr_browser_doctor`, `purr_work_sessions`, `purr_work_session_status`, `purr_work_session_snapshot`, `purr_work_session_screenshot`, `purr_work_session_inspect`, `purr_work_session_diagnostics`, `purr_work_session_artifacts`, `purr_work_session_operation_status` |
| `verify:run` | **Verification & Operator** | `create_verification_job`, `cancel_verification_job`, `purr_run_command`, `purr_verify_project`, `purr_upload_file`, `purr_create_deploy_snapshot`, `purr_deploy_project`, `purr_restart_service`, `purr_check_health`, `purr_rollback_deployment`, `purr_cancel_job` |
| `verify:run` | **Browser QA (Control)** | `purr_work_session_start`, `purr_work_session_act`, `purr_work_session_close`, `purr_work_session_force_close`, `purr_work_session_operation_cancel` |
| `verify:share` | **Evidence Sharing** | `create_share_link`, `revoke_share_links` |

## OAuth 2.1 & Security

- **Ed25519 (`EdDSA`) Resource-Bound JWTs**: Automatically derived from `VERIFY_TOKEN` via HKDF-SHA256 (or custom `OAUTH_PRIVATE_KEY`), with public JWKS at `/oauth/keys`.
- **Fail-Closed Scope Enforcement**: Every MCP tool on `/mcp` and `/api/mcp` is mapped to `verify:read`, `verify:run`, or `verify:share`.
- **Hardened Consent Flow**: PKCE `S256` with constant-time verification, CSP nonce headers, `X-Frame-Options: DENY`, and `Cancel` (`access_denied`) support.
- **Redacted Evidence**: Server tokens, GitHub PATs, and OAuth secrets are scrubbed from logs while preserving 40-character git commit SHAs.

## License

[MIT](LICENSE) © [0xheycat](https://github.com/0xheycat)
