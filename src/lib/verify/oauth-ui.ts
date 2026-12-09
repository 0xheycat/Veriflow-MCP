// Apple macOS Sequoia frosted-glass OAuth consent sheet for Veriflow MCP.
// Pure zero-dependency HTML + CSS (CSP-nonce safe, no external assets or scripts).

export interface ScopeMeta {
  id: string;
  label: string;
  summary: string;
  tools: string[];
}

export const VERIFLOW_SCOPE_CATALOG: ScopeMeta[] = [
  {
    id: "verify:read",
    label: "Read & Inspect",
    summary: "View job status, logs, history, projects, runtime health, and browser snapshots.",
    tools: [
      "health_check",
      "list_allowed_commands",
      "list_verification_jobs",
      "get_verification_job",
      "search_verification_history",
      "get_latest_verification",
      "get_verification_summary",
      "compare_verification_jobs",
      "get_job_log_chunk",
      "search_job_logs",
      "list_share_links",
      "purr_discover_projects",
      "purr_inspect_project",
      "purr_inspect_runtime",
      "purr_inspect_environment",
      "purr_plan_deployment",
      "purr_get_job_status",
      "purr_get_job_logs",
      "purr_browser_doctor",
      "purr_work_sessions",
      "purr_work_session_status",
      "purr_work_session_snapshot",
      "purr_work_session_screenshot",
      "purr_work_session_inspect",
      "purr_work_session_diagnostics",
      "purr_work_session_artifacts",
      "purr_work_session_operation_status",
      "purr_list_server_env_aliases",
      "purr_list_server_env_profiles",
    ],
  },
  {
    id: "verify:run",
    label: "Run & Operate",
    summary: "Run verifications, operator commands, deployments, uploads, and browser sessions.",
    tools: [
      "create_verification_job",
      "cancel_verification_job",
      "purr_run_command",
      "purr_upload_file",
      "purr_verify_project",
      "purr_create_deploy_snapshot",
      "purr_deploy_project",
      "purr_restart_service",
      "purr_check_health",
      "purr_rollback_deployment",
      "purr_cancel_job",
      "purr_work_session_start",
      "purr_work_session_act",
      "purr_work_session_close",
      "purr_work_session_force_close",
      "purr_work_session_operation_cancel",
    ],
  },
  {
    id: "verify:share",
    label: "Share Links",
    summary: "Create and revoke temporary read-only links for verification evidence.",
    tools: ["create_share_link", "revoke_share_links"],
  },
];

export interface RenderConsentOptions {
  params: URLSearchParams;
  resourceUrl: string;
  requestedScopes: string[];
  selectedScopes?: string[];
  nonce: string;
  error?: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function hostOf(rawUrl: string): string {
  try {
    return new URL(rawUrl).host;
  } catch {
    return rawUrl;
  }
}

export function renderVeriflowConsentPage(opts: RenderConsentOptions): string {
  const { params, resourceUrl, requestedScopes, selectedScopes, nonce, error = "" } = opts;
  const activeSet = new Set(
    selectedScopes && selectedScopes.length > 0 ? selectedScopes : requestedScopes
  );
  const requestedSet = new Set(requestedScopes);

  const hiddenFields = [
    "response_type",
    "client_id",
    "redirect_uri",
    "scope",
    "state",
    "code_challenge",
    "code_challenge_method",
    "resource",
  ]
    .map(
      (key) =>
        `<input type="hidden" name="${key}" value="${escapeHtml(params.get(key) || "")}">`
    )
    .join("");

  const clientId = params.get("client_id") || "Connected App";
  const redirectHost = hostOf(params.get("redirect_uri") || "");
  const resourceHost = hostOf(resourceUrl);

  const scopeItems = VERIFLOW_SCOPE_CATALOG.filter((s) => requestedSet.has(s.id));
  const extraScopes = requestedScopes
    .filter((id) => !VERIFLOW_SCOPE_CATALOG.some((s) => s.id === id))
    .map((id) => ({
      id,
      label: id,
      summary: "Additional requested permission.",
      tools: [],
    }));
  const visibleScopes = [...scopeItems, ...extraScopes];

  const rowsHtml = visibleScopes
    .map((item) => {
      const checked = activeSet.has(item.id) ? "checked" : "";
      const toolCount = item.tools.length;
      const toolList =
        toolCount > 0
          ? `<details class="tools"><summary>${toolCount} capabilities</summary><div class="chips">${item.tools
              .map((t) => `<span>${escapeHtml(t)}</span>`)
              .join("")}</div></details>`
          : "";
      return `
      <div class="row">
        <div class="row-top">
          <div class="row-meta">
            <div class="row-title">${escapeHtml(item.label)}</div>
            <div class="row-desc">${escapeHtml(item.summary)}</div>
          </div>
          <label class="switch" aria-label="${escapeHtml(item.label)}">
            <input type="checkbox" name="approved_scopes" value="${escapeHtml(item.id)}" ${checked}>
            <span class="slider"></span>
          </label>
        </div>
        ${toolList}
      </div>`;
    })
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Veriflow MCP — Sign In</title>
<style nonce="${escapeHtml(nonce)}">
  :root{color-scheme:dark;--bg:#0B0B0D;--surface:rgba(28,28,30,.82);--panel:rgba(44,44,46,.56);--border:rgba(255,255,255,.10);--border-strong:rgba(255,255,255,.16);--text:#F5F5F7;--muted:#98989D;--blue:#0A84FF;--blue-hover:#1E90FF;--green:#30D158;--red:#FF453A}
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(900px 520px at 50% -12%,rgba(10,132,255,.11),transparent 62%),var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","SF Pro Text","Helvetica Neue",sans-serif;-webkit-font-smoothing:antialiased}
  .window{width:min(452px,100%);background:var(--surface);backdrop-filter:blur(28px) saturate(180%);-webkit-backdrop-filter:blur(28px) saturate(180%);border:1px solid var(--border);border-radius:20px;box-shadow:0 32px 80px rgba(0,0,0,.62),inset 0 1px 0 rgba(255,255,255,.08);overflow:hidden}
  .titlebar{display:flex;align-items:center;justify-content:space-between;padding:13px 16px;border-bottom:1px solid var(--border);background:rgba(255,255,255,.02)}
  .lights{display:flex;gap:7px}
  .lights span{width:11px;height:11px;border-radius:50%;display:block}
  .l-red{background:#FF5F57}.l-yel{background:#FEBC2E}.l-grn{background:#28C840}
  .win-title{font-size:12px;font-weight:500;color:var(--muted);letter-spacing:.01em}
  .spacer{width:47px}
  .body{padding:24px}
  .hero{display:flex;align-items:center;gap:14px;margin-bottom:20px}
  .app-icon{width:46px;height:46px;border-radius:12px;background:linear-gradient(180deg,#2C2C2E,#1C1C1E);border:1px solid var(--border-strong);display:grid;place-items:center;flex-shrink:0;box-shadow:0 6px 18px rgba(0,0,0,.38),inset 0 1px 0 rgba(255,255,255,.12)}
  .hero h1{margin:0;font-size:19px;font-weight:600;letter-spacing:-.02em}
  .hero p{margin:3px 0 0;font-size:13px;color:var(--muted);line-height:1.4}
  .hero strong{color:var(--text);font-weight:500}
  .err{margin:0 0 16px;padding:11px 13px;border-radius:11px;background:rgba(255,69,58,.12);border:1px solid rgba(255,69,58,.32);color:#FF9A94;font-size:13px;line-height:1.4}
  .section-label{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin:0 0 8px 4px}
  .group{background:var(--panel);border:1px solid var(--border);border-radius:14px;overflow:hidden;margin-bottom:18px}
  .row{padding:12px 14px;border-bottom:1px solid var(--border)}
  .row:last-child{border-bottom:0}
  .row-top{display:flex;align-items:center;justify-content:space-between;gap:14px}
  .row-title{font-size:14px;font-weight:500;color:var(--text)}
  .row-desc{font-size:12px;color:var(--muted);margin-top:2px;line-height:1.38}
  .switch{position:relative;display:inline-block;width:40px;height:24px;flex-shrink:0;cursor:pointer}
  .switch input{opacity:0;width:0;height:0;position:absolute}
  .slider{position:absolute;inset:0;border-radius:999px;background:rgba(120,120,128,.36);transition:background .18s ease}
  .slider:before{content:"";position:absolute;width:20px;height:20px;left:2px;top:2px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.35);transition:transform .18s ease}
  .switch input:checked + .slider{background:var(--blue)}
  .switch input:checked + .slider:before{transform:translateX(16px)}
  .switch input:focus-visible + .slider{outline:2px solid var(--blue);outline-offset:2px}
  details.tools{margin-top:8px}
  details.tools summary{font-size:11.5px;color:var(--muted);cursor:pointer;user-select:none;list-style:none}
  details.tools summary::-webkit-details-marker{display:none}
  details.tools summary:hover{color:var(--text)}
  .chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}
  .chips span{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10.5px;color:#D1D1D6;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.07);padding:2px 7px;border-radius:6px}
  .field{margin-bottom:14px}
  .field label{display:block;font-size:12.5px;font-weight:500;color:var(--text);margin:0 0 6px 2px}
  .field input{width:100%;padding:10px 12px;border-radius:10px;border:1px solid var(--border-strong);background:rgba(11,11,13,.68);color:var(--text);font-size:14px;outline:none;transition:border-color .15s ease,box-shadow .15s ease}
  .field input:focus{border-color:var(--blue);box-shadow:0 0 0 3px rgba(10,132,255,.22)}
  details.conn{margin:4px 0 18px;font-size:12px;color:var(--muted)}
  details.conn summary{cursor:pointer;user-select:none;padding:4px 2px}
  details.conn summary:hover{color:var(--text)}
  .conn-box{margin-top:8px;padding:10px 12px;border-radius:10px;background:rgba(0,0,0,.28);border:1px solid var(--border);display:grid;gap:6px}
  .conn-line{display:flex;justify-content:space-between;gap:12px;font-size:11.5px}
  .conn-line span:last-child{color:var(--text);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;text-align:right;word-break:break-all}
  .actions{display:grid;grid-template-columns:1fr 1.35fr;gap:10px}
  button{appearance:none;border:0;border-radius:11px;padding:10px 14px;font-size:14px;font-weight:500;cursor:pointer;transition:background .15s ease,transform .08s ease}
  button:active{transform:scale(.99)}
  .btn-cancel{background:rgba(255,255,255,.09);color:var(--text);border:1px solid var(--border)}
  .btn-cancel:hover{background:rgba(255,255,255,.14)}
  .btn-primary{background:var(--blue);color:#fff}
  .btn-primary:hover{background:var(--blue-hover)}
</style>
</head>
<body>
  <main class="window">
    <header class="titlebar">
      <div class="lights" aria-hidden="true"><span class="l-red"></span><span class="l-yel"></span><span class="l-grn"></span></div>
      <div class="win-title">Veriflow MCP</div>
      <div class="spacer"></div>
    </header>
    <div class="body">
      <div class="hero">
        <div class="app-icon" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path d="M5 12.5L9.5 17L19 7.5" stroke="#0A84FF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="19" cy="7.5" r="2" fill="#F5F5F7"/>
          </svg>
        </div>
        <div>
          <h1>Connect to Veriflow</h1>
          <p><strong>${escapeHtml(clientId)}</strong> wants access to <strong>${escapeHtml(resourceHost)}</strong>.</p>
        </div>
      </div>

      ${error ? `<div class="err" role="alert">${escapeHtml(error)}</div>` : ""}

      <form method="post" action="/oauth/authorize">
        ${hiddenFields}

        <div class="section-label">Permissions</div>
        <div class="group">${rowsHtml}</div>

        <div class="field">
          <label for="owner_code">Passcode</label>
          <input id="owner_code" type="password" name="owner_code" autocomplete="current-password" placeholder="Enter your passcode" required autofocus>
        </div>

        <details class="conn">
          <summary>Connection details</summary>
          <div class="conn-box">
            <div class="conn-line"><span>Client</span><span>${escapeHtml(clientId)}</span></div>
            <div class="conn-line"><span>Endpoint</span><span>${escapeHtml(resourceUrl)}</span></div>
            <div class="conn-line"><span>Callback</span><span>${escapeHtml(redirectHost || "verified")}</span></div>
          </div>
        </details>

        <div class="actions">
          <button type="submit" name="decision" value="deny" formnovalidate class="btn-cancel">Cancel</button>
          <button type="submit" name="decision" value="approve" class="btn-primary">Continue</button>
        </div>
      </form>
    </div>
  </main>
</body>
</html>`;
}
