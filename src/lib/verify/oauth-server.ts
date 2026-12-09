import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  getOAuthSigningKey,
  oauthSigningAlgorithm,
  signEd25519,
  verifyEd25519,
} from "./oauth-keys";
import {
  consumeCodeAndIssueRefreshCredential,
  revokeRefreshCredentialFamily,
  rotateRefreshCredential,
} from "./oauth-state";
import {
  findOAuthDynamicClient,
  registerOAuthDynamicClient,
} from "./oauth-clients";
import { renderVeriflowConsentPage } from "./oauth-ui";

interface AuthorizationCodePayload {
  typ: "oauth_code";
  client_id: string;
  redirect_uri: string;
  scope: string;
  resource: string;
  code_challenge: string;
  jti: string;
  iat: number;
  exp: number;
}

function splitList(raw = ""): string[] {
  return raw
    .split(/[ ,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeNoTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function requestOrigin(req: NextRequest): string {
  const parsed = new URL(req.url);
  const proto =
    req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    parsed.protocol.replace(/:$/, "") ||
    "https";
  const host =
    req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    req.headers.get("host") ||
    parsed.host;
  return `${proto}://${host}`;
}

function publicBaseUrl(req: NextRequest): string {
  return normalizeNoTrailingSlash(
    process.env.PUBLIC_BASE_URL || requestOrigin(req)
  );
}

export function oauthIssuer(req: NextRequest): string {
  return normalizeNoTrailingSlash(
    process.env.OAUTH_ISSUER || requestOrigin(req)
  );
}

export function oauthResourceUrl(req: NextRequest): string {
  return process.env.OAUTH_RESOURCE_URL || `${publicBaseUrl(req)}/mcp`;
}

export function supportedOauthScopes(): string[] {
  return splitList(
    process.env.OAUTH_SCOPES_SUPPORTED ||
      "verify:read verify:run verify:share"
  );
}

export function normalizeRequestedOauthScope(raw: string): {
  ok: boolean;
  scope?: string;
  reason?: string;
} {
  const supported = new Set(supportedOauthScopes());
  const requested = splitList(raw || supportedOauthScopes().join(" "));
  if (requested.length === 0) {
    return { ok: false, reason: "scope is required" };
  }
  const unique = [...new Set(requested)];
  const unsupported = unique.find((scope) => !supported.has(scope));
  if (unsupported) {
    return { ok: false, reason: `unsupported scope: ${unsupported}` };
  }
  return { ok: true, scope: unique.join(" ") };
}

function allowedRedirectUris(): string[] {
  return splitList(
    process.env.OAUTH_ALLOWED_REDIRECT_URIS ||
      process.env.ALLOWED_REDIRECT_URIS ||
      ""
  );
}

function defaultClientId(): string {
  return process.env.OAUTH_CLIENT_ID || "chatgpt-purr-verify";
}

function ownerCode(): string {
  return (
    process.env.OAUTH_OWNER_CODE ||
    process.env.OAUTH_ADMIN_CODE ||
    process.env.VERIFY_TOKEN ||
    ""
  );
}

function tokenTtlSeconds(): number {
  const parsed = Number.parseInt(
    process.env.OAUTH_TOKEN_TTL_SECONDS || "900",
    10
  );
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 900;
}

function refreshTtlSeconds(): number {
  const parsed = Number.parseInt(
    process.env.OAUTH_REFRESH_TOKEN_TTL_SECONDS || "2592000",
    10
  );
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 2592000;
}

function subject(): string {
  return process.env.OAUTH_SUBJECT || "0xheycat";
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function jsonBase64url(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function sha256Base64url(value: string): string {
  return createHash("sha256").update(value).digest("base64url");
}

function signPayload(payload: Record<string, unknown>): string {
  const key = getOAuthSigningKey();
  const header = {
    alg: oauthSigningAlgorithm(),
    typ: "JWT",
    kid: key.kid,
  };
  const unsigned = `${jsonBase64url(header)}.${jsonBase64url(payload)}`;
  return `${unsigned}.${signEd25519(unsigned).toString("base64url")}`;
}

function decodeSignedPayload(token: string): {
  ok: boolean;
  reason?: string;
  payload?: Record<string, unknown>;
} {
  const parts = token.split(".");
  if (parts.length !== 3) return { ok: false, reason: "malformed_token" };
  const [encodedHeader, encodedPayload, signature] = parts;
  try {
    const header = JSON.parse(
      Buffer.from(encodedHeader, "base64url").toString("utf8")
    ) as { alg?: string; kid?: string };
    if (header.alg !== oauthSigningAlgorithm()) {
      return { ok: false, reason: "unsupported_alg" };
    }
    if (!header.kid) return { ok: false, reason: "missing_kid" };
    const valid = verifyEd25519(
      `${encodedHeader}.${encodedPayload}`,
      Buffer.from(signature, "base64url"),
      header.kid
    );
    if (!valid) {
      return { ok: false, reason: "bad_signature_or_unknown_kid" };
    }
    const payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as Record<string, unknown>;
    return { ok: true, payload };
  } catch {
    return { ok: false, reason: "invalid_token_json" };
  }
}

function signAuthorizationCode(payload: AuthorizationCodePayload): string {
  return signPayload(payload as unknown as Record<string, unknown>);
}

function verifyAuthorizationCode(code: string): {
  ok: boolean;
  reason?: string;
  payload?: AuthorizationCodePayload;
} {
  const decoded = decodeSignedPayload(code);
  if (!decoded.ok || !decoded.payload) {
    return { ok: false, reason: decoded.reason };
  }
  const payload = decoded.payload as Partial<AuthorizationCodePayload>;
  const now = Math.floor(Date.now() / 1000);
  if (payload.typ !== "oauth_code") {
    return { ok: false, reason: "wrong_code_type" };
  }
  if (typeof payload.exp !== "number" || payload.exp <= now) {
    return { ok: false, reason: "expired_code" };
  }
  if (
    !payload.client_id ||
    !payload.redirect_uri ||
    !payload.resource ||
    !payload.code_challenge ||
    !payload.jti
  ) {
    return { ok: false, reason: "malformed_code" };
  }
  return { ok: true, payload: payload as AuthorizationCodePayload };
}

export function verifyOAuthAccessToken(
  token: string,
  req: NextRequest
): { ok: boolean; reason?: string; payload?: Record<string, unknown> } {
  const decoded = decodeSignedPayload(token);
  if (!decoded.ok || !decoded.payload) return decoded;
  const payload = decoded.payload;
  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number" || payload.exp <= now) {
    return { ok: false, reason: "expired_token" };
  }
  if (payload.iss !== oauthIssuer(req)) {
    return { ok: false, reason: "bad_issuer" };
  }
  const audience = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audience.includes(oauthResourceUrl(req))) {
    return { ok: false, reason: "bad_audience" };
  }
  return { ok: true, payload };
}

function validRedirectUri(uri: string): boolean {
  try {
    const parsed = new URL(uri);
    return (
      parsed.protocol === "https:" &&
      !parsed.username &&
      !parsed.password &&
      !parsed.hash
    );
  } catch {
    return false;
  }
}

async function isRedirectAllowed(
  clientId: string,
  redirectUri: string
): Promise<boolean> {
  if (!validRedirectUri(redirectUri)) return false;
  if (clientId === defaultClientId()) {
    const allowed = allowedRedirectUris();
    if (allowed.length > 0) return allowed.includes(redirectUri);
    return redirectUri.startsWith("https://chatgpt.com/connector/oauth/");
  }
  const registered = await findOAuthDynamicClient(clientId);
  return registered?.redirectUris.includes(redirectUri) ?? false;
}

export async function validateAuthorizeParams(
  params: URLSearchParams,
  req: NextRequest
): Promise<string> {
  const responseType = params.get("response_type");
  const clientId = params.get("client_id") || "";
  const redirectUri = params.get("redirect_uri") || "";
  const codeChallenge = params.get("code_challenge") || "";
  const codeChallengeMethod = params.get("code_challenge_method") || "";
  const resource = params.get("resource") || "";
  const requestedScope = normalizeRequestedOauthScope(
    params.get("scope") || ""
  );
  if (responseType !== "code") return "response_type must be code";
  if (!clientId) return "client_id is required";
  if (!redirectUri) return "redirect_uri is required";
  if (!(await isRedirectAllowed(clientId, redirectUri))) {
    return "redirect_uri is not allowed for this client_id";
  }
  if (!codeChallenge) return "code_challenge is required";
  if (codeChallengeMethod !== "S256") {
    return "code_challenge_method must be S256";
  }
  if (!resource) return "resource is required";
  if (resource !== oauthResourceUrl(req)) {
    return "resource does not match this MCP server";
  }
  if (!requestedScope.ok) {
    return requestedScope.reason || "invalid scope";
  }
  return "";
}

function resolveApprovedScopes(
  params: URLSearchParams,
  requestedScope: string
): { ok: boolean; scope?: string; selected?: string[]; reason?: string } {
  const requestedList = splitList(requestedScope);
  const approvedValues = params.getAll("approved_scopes").map((v) => v.trim()).filter(Boolean);
  if (approvedValues.length === 0) {
    if (params.get("decision") === "approve") {
      return { ok: false, selected: [], reason: "Select at least one permission to continue." };
    }
    return { ok: true, scope: requestedList.join(" "), selected: requestedList };
  }
  const requestedSet = new Set(requestedList);
  const clamped = [...new Set(approvedValues)].filter((s) => requestedSet.has(s));
  if (clamped.length === 0) {
    return { ok: false, selected: [], reason: "Select at least one permission to continue." };
  }
  return { ok: true, scope: clamped.join(" "), selected: clamped };
}

function renderAuthorizePage(
  params: URLSearchParams,
  req: NextRequest,
  nonce: string,
  error = "",
  selectedScopes?: string[]
): string {
  const normalized = normalizeRequestedOauthScope(params.get("scope") || "");
  const requestedScopes = normalized.ok && normalized.scope
    ? splitList(normalized.scope)
    : supportedOauthScopes();
  return renderVeriflowConsentPage({
    params,
    resourceUrl: oauthResourceUrl(req),
    requestedScopes,
    selectedScopes,
    nonce,
    error,
  });
}

function html(body: string, status = 200, nonce = ""): Response {
  const csp = nonce
    ? `default-src 'none'; style-src 'nonce-${nonce}'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`
    : "default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": csp,
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}

function oauthJson(body: Record<string, unknown>, status = 200): Response {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store", Pragma: "no-cache" },
  });
}

async function readOAuthParams(req: NextRequest): Promise<URLSearchParams> {
  const raw = await req.text();
  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const json = JSON.parse(raw || "{}");
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(json)) {
      if (typeof value === "string") params.set(key, value);
    }
    return params;
  }
  return new URLSearchParams(raw);
}

export function oauthAuthorizationServerMetadata(
  req: NextRequest
): Record<string, unknown> {
  const issuer = oauthIssuer(req);
  return {
    issuer,
    authorization_endpoint: `${issuer}/oauth/authorize`,
    token_endpoint: `${issuer}/oauth/exchange`,
    revocation_endpoint: `${issuer}/oauth/revoke`,
    registration_endpoint: `${issuer}/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: supportedOauthScopes(),
    resource_indicators_supported: true,
  };
}

export async function handleAuthorize(req: NextRequest): Promise<Response> {
  if (!ownerCode()) {
    return html(
      "<h1>OAuth setup required</h1><p>Set VERIFY_TOKEN or OAUTH_OWNER_CODE before using OAuth.</p>",
      500
    );
  }
  const nonce = randomBytes(16).toString("base64url");
  if (req.method === "GET") {
    const url = new URL(req.url);
    const error = await validateAuthorizeParams(url.searchParams, req);
    return html(
      renderAuthorizePage(url.searchParams, req, nonce, error),
      error ? 400 : 200,
      nonce
    );
  }
  if (req.method !== "POST") {
    return oauthJson({ error: "method_not_allowed" }, 405);
  }
  const params = await readOAuthParams(req);
  const error = await validateAuthorizeParams(params, req);
  if (error) return html(renderAuthorizePage(params, req, nonce, error), 400, nonce);

  if (params.get("decision") === "deny") {
    const denied = new URL(params.get("redirect_uri") || "");
    denied.searchParams.set("error", "access_denied");
    denied.searchParams.set("error_description", "User cancelled authorization.");
    const state = params.get("state");
    if (state) denied.searchParams.set("state", state);
    return NextResponse.redirect(denied.toString(), 303);
  }

  const normalizedScope = normalizeRequestedOauthScope(
    params.get("scope") || ""
  );
  if (!normalizedScope.ok || !normalizedScope.scope) {
    return html(
      renderAuthorizePage(
        params,
        req,
        nonce,
        normalizedScope.reason || "Invalid scope"
      ),
      400,
      nonce
    );
  }
  const approved = resolveApprovedScopes(params, normalizedScope.scope);
  if (!approved.ok || !approved.scope) {
    return html(
      renderAuthorizePage(
        params,
        req,
        nonce,
        approved.reason || "Select at least one permission to continue.",
        approved.selected
      ),
      400,
      nonce
    );
  }
  if (!safeEqual(params.get("owner_code") || "", ownerCode())) {
    return html(
      renderAuthorizePage(
        params,
        req,
        nonce,
        "Invalid passcode. Check VERIFY_TOKEN or OAUTH_OWNER_CODE.",
        approved.selected
      ),
      401,
      nonce
    );
  }
  const now = Math.floor(Date.now() / 1000);
  const code = signAuthorizationCode({
    typ: "oauth_code",
    client_id: params.get("client_id") || "",
    redirect_uri: params.get("redirect_uri") || "",
    scope: approved.scope,
    resource: params.get("resource") || "",
    code_challenge: params.get("code_challenge") || "",
    jti: randomBytes(16).toString("base64url"),
    iat: now,
    exp: now + 5 * 60,
  });
  const callback = new URL(params.get("redirect_uri") || "");
  callback.searchParams.set("code", code);
  const state = params.get("state");
  if (state) callback.searchParams.set("state", state);
  return NextResponse.redirect(callback.toString(), 303);
}

function issueAccessToken(input: {
  req: NextRequest;
  clientId: string;
  resource: string;
  scope: string;
  tokenSubject: string;
}): { accessToken: string; expiresIn: number } {
  const now = Math.floor(Date.now() / 1000);
  const expiresIn = tokenTtlSeconds();
  const accessToken = signPayload({
    iss: oauthIssuer(input.req),
    sub: input.tokenSubject,
    aud: input.resource,
    client_id: input.clientId,
    scope: input.scope,
    jti: randomBytes(16).toString("base64url"),
    iat: now,
    exp: now + expiresIn,
  });
  return { accessToken, expiresIn };
}

function tokenResponse(input: {
  accessToken: string;
  expiresIn: number;
  scope: string;
  refreshCredential: string;
}): Response {
  return oauthJson({
    access_token: input.accessToken,
    token_type: "Bearer",
    expires_in: input.expiresIn,
    scope: input.scope,
    refresh_token: input.refreshCredential,
  });
}

async function handleAuthorizationCodeGrant(
  params: URLSearchParams,
  req: NextRequest
): Promise<Response> {
  const rawCode = params.get("code") || "";
  const verifiedCode = verifyAuthorizationCode(rawCode);
  if (!verifiedCode.ok || !verifiedCode.payload) {
    return oauthJson(
      {
        error: "invalid_grant",
        error_description: verifiedCode.reason || "Invalid code",
      },
      400
    );
  }
  const entry = verifiedCode.payload;
  const requestClientId = params.get("client_id") || entry.client_id;
  const requestRedirectUri =
    params.get("redirect_uri") || entry.redirect_uri;
  if (
    requestClientId !== entry.client_id ||
    requestRedirectUri !== entry.redirect_uri
  ) {
    return oauthJson(
      {
        error: "invalid_grant",
        error_description: "Client or redirect URI mismatch",
      },
      400
    );
  }
  const verifier = params.get("code_verifier") || "";
  if (!verifier || !safeEqual(sha256Base64url(verifier), entry.code_challenge)) {
    return oauthJson(
      {
        error: "invalid_grant",
        error_description: "PKCE verification failed",
      },
      400
    );
  }
  const requestResource = params.get("resource");
  if (
    entry.resource !== oauthResourceUrl(req) ||
    (requestResource !== null && requestResource !== entry.resource)
  ) {
    return oauthJson(
      {
        error: "invalid_target",
        error_description:
          "resource must match the authorized MCP resource when supplied",
      },
      400
    );
  }
  const now = Math.floor(Date.now() / 1000);
  const refresh = await consumeCodeAndIssueRefreshCredential({
    code: rawCode,
    codeExpiresAtSeconds: entry.exp,
    clientId: entry.client_id,
    subject: subject(),
    scope: entry.scope,
    resource: entry.resource,
    refreshExpiresAtSeconds: now + refreshTtlSeconds(),
  });
  if (!refresh.ok) {
    return oauthJson(
      {
        error: "invalid_grant",
        error_description: "Authorization code has already been used",
      },
      400
    );
  }
  const access = issueAccessToken({
    req,
    clientId: entry.client_id,
    resource: entry.resource,
    scope: entry.scope,
    tokenSubject: subject(),
  });
  return tokenResponse({
    accessToken: access.accessToken,
    expiresIn: access.expiresIn,
    scope: entry.scope,
    refreshCredential: refresh.credential,
  });
}

async function handleRefreshGrant(
  params: URLSearchParams,
  req: NextRequest
): Promise<Response> {
  const refreshCredential = params.get("refresh_token") || "";
  const clientId = params.get("client_id") || "";
  if (!refreshCredential || !clientId) {
    return oauthJson(
      {
        error: "invalid_grant",
        error_description: "refresh_token and client_id are required",
      },
      400
    );
  }
  const resource = params.get("resource") || undefined;
  if (resource && resource !== oauthResourceUrl(req)) {
    return oauthJson(
      {
        error: "invalid_target",
        error_description:
          "resource must match the authorized MCP resource when supplied",
      },
      400
    );
  }

  let requestedScope: string | undefined;
  const rawScope = params.get("scope");
  if (rawScope !== null) {
    const normalized = normalizeRequestedOauthScope(rawScope);
    if (!normalized.ok || !normalized.scope) {
      return oauthJson(
        {
          error: "invalid_scope",
          error_description: normalized.reason || "Invalid scope",
        },
        400
      );
    }
    requestedScope = normalized.scope;
  }

  const now = Math.floor(Date.now() / 1000);
  const rotated = await rotateRefreshCredential({
    credential: refreshCredential,
    clientId,
    resource,
    requestedScope,
    expiresAtSeconds: now + refreshTtlSeconds(),
  });
  if (!rotated.ok) {
    return oauthJson(
      {
        error: rotated.reason === "invalid_scope" ? "invalid_scope" : "invalid_grant",
        error_description:
          rotated.description || `Refresh grant ${rotated.reason}`,
      },
      400
    );
  }

  const access = issueAccessToken({
    req,
    clientId: rotated.record.clientId,
    resource: rotated.record.resource,
    scope: rotated.record.scope,
    tokenSubject: rotated.record.subject,
  });
  return tokenResponse({
    accessToken: access.accessToken,
    expiresIn: access.expiresIn,
    scope: rotated.record.scope,
    refreshCredential: rotated.credential,
  });
}

export async function handleToken(req: NextRequest): Promise<Response> {
  if (req.method !== "POST") {
    return oauthJson({ error: "method_not_allowed" }, 405);
  }
  const params = await readOAuthParams(req);
  const grantType = params.get("grant_type");
  if (grantType === "authorization_code") {
    return handleAuthorizationCodeGrant(params, req);
  }
  if (grantType === "refresh_token") {
    return handleRefreshGrant(params, req);
  }
  return oauthJson({ error: "unsupported_grant_type" }, 400);
}

export async function handleRevoke(req: NextRequest): Promise<Response> {
  if (req.method !== "POST") {
    return oauthJson({ error: "method_not_allowed" }, 405);
  }
  const params = await readOAuthParams(req);
  const credential = params.get("token") || "";
  if (credential) await revokeRefreshCredentialFamily(credential);
  return new Response(null, {
    status: 200,
    headers: { "Cache-Control": "no-store", Pragma: "no-cache" },
  });
}

export async function handleRegister(req: NextRequest): Promise<Response> {
  if (req.method !== "POST") {
    return oauthJson({ error: "method_not_allowed" }, 405);
  }
  let body: { redirect_uris?: unknown } = {};
  try {
    body = JSON.parse(await req.text());
  } catch {
    return oauthJson({ error: "invalid_client_metadata" }, 400);
  }
  const redirectUris = Array.isArray(body.redirect_uris)
    ? [
        ...new Set(
          body.redirect_uris.filter(
            (uri): uri is string =>
              typeof uri === "string" && validRedirectUri(uri)
          )
        ),
      ]
    : [];
  if (redirectUris.length === 0) {
    return oauthJson({ error: "invalid_redirect_uri" }, 400);
  }
  const clientId = `chatgpt-${randomBytes(12).toString("base64url")}`;
  const createdAt = new Date();
  await registerOAuthDynamicClient({
    clientId,
    redirectUris,
    createdAt: createdAt.toISOString(),
  });
  return NextResponse.json(
    {
      client_id: clientId,
      client_id_issued_at: Math.floor(createdAt.getTime() / 1000),
      redirect_uris: redirectUris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
