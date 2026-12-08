import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readWorkspaceSession } from "./admin-auth.server.ts";

export const LINKEDIN_PROBE_ORIGIN = "https://engosoft-insights-hub-production.up.railway.app";
export const LINKEDIN_PROBE_PATH = "/api/linkedin/oauth";
const CALLBACK = LINKEDIN_PROBE_ORIGIN + LINKEDIN_PROBE_PATH + "/callback";
const OAUTH = "https://www.linkedin.com/oauth/v2";
const ACCOUNT_ID = "547302618";
const CLIENT_ID = "78czq4bbrfie9x";
const SCOPES = "r_ads r_ads_reporting";
const COOKIE = "__Host-engosoft_linkedin_probe";
const TTL = 600;

function key() {
  return process.env.DASHBOARD_ADMIN_SECRET?.trim() ?? "";
}

function equal(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function sign(kind: string, value: string) {
  return createHmac("sha256", key())
    .update(`linkedin-oauth-probe:${kind}:${value}`)
    .digest("base64url");
}

function isAdmin(request: Request) {
  const user = readWorkspaceSession(request);
  return Boolean(user && ["owner", "admin", "super_admin"].includes(user.role));
}

export function makeProbeLink(now = Date.now(), mode: "test" | "connect" = "test") {
  if (!key() || !process.env.LINKEDIN_CLIENT_SECRET?.trim()) {
    throw new Error("Probe secrets are not configured.");
  }
  const value = `${Math.floor(now / 1000) + TTL}.${randomBytes(24).toString("base64url")}.${mode}`;
  return `${LINKEDIN_PROBE_ORIGIN}${LINKEDIN_PROBE_PATH}/start?ticket=${value}.${sign("ticket", value)}`;
}

function validTicket(ticket: string, now: number) {
  if (!key() || !/^\d{10}\.[\w-]{32}\.(?:test|connect)\.[\w-]{43}$/.test(ticket)) return false;
  const [expires, nonce, mode, signature] = ticket.split(".");
  const seconds = Math.floor(now / 1000);
  return (
    Number(expires) > seconds &&
    Number(expires) <= seconds + TTL &&
    equal(signature, sign("ticket", `${expires}.${nonce}.${mode}`))
  );
}

function cookie(value: string, age: number) {
  return `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
}

function response(message: string, status: number, extra: Record<string, string> = {}) {
  return new Response(message, {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
      ...extra,
    },
  });
}

export function startLinkedInProbe(request: Request, now = Date.now()) {
  const ticket = new URL(request.url).searchParams.get("ticket") ?? "";
  if (!validTicket(ticket, now)) return response("Invalid or expired probe link.", 403);
  if (!process.env.LINKEDIN_CLIENT_SECRET?.trim()) return response("Probe is not configured.", 503);
  const mode = ticket.split(".")[2];
  if (mode === "connect" && !isAdmin(request))
    return response("Open LinkedIn setup from Qodo as an administrator.", 403);

  const state = randomBytes(32).toString("base64url");
  const expires = Math.floor(now / 1000) + TTL;
  const uri = new URL(OAUTH + "/authorization");
  uri.search = new URLSearchParams({
    response_type: "code",
    client_id: CLIENT_ID,
    redirect_uri: CALLBACK,
    state,
    scope: SCOPES,
  }).toString();
  return response("", 303, {
    location: uri.href,
    "set-cookie": cookie(
      `${state}.${expires}.${mode}.${sign("state", `${state}.${expires}.${mode}`)}`,
      TTL,
    ),
  });
}

export async function finishLinkedInProbe(request: Request, now = Date.now(), send = fetch) {
  const params = new URL(request.url).searchParams;
  const state = params.get("state") ?? "";
  const stored = (request.headers.get("cookie") ?? "")
    .split(/;\s*/)
    .find((entry) => entry.startsWith(COOKIE + "="))
    ?.slice(COOKIE.length + 1);
  const done = (message: string, status: number) =>
    response(message, status, { "set-cookie": cookie("", 0) });
  const [savedState, expires, mode, signature] = (stored ?? "").split(".");
  const seconds = Math.floor(now / 1000);
  if (
    !key() ||
    !/^[\w-]{43}$/.test(state) ||
    !equal(state, savedState ?? "") ||
    !/^\d{10}$/.test(expires ?? "") ||
    Number(expires) <= seconds ||
    Number(expires) > seconds + TTL ||
    !["test", "connect"].includes(mode) ||
    !equal(signature ?? "", sign("state", `${state}.${expires}.${mode}`))
  ) {
    return response("OAuth state missing, invalid or expired. Start a new probe.", 403);
  }
  if (mode === "connect" && !isAdmin(request))
    return done("Return through Qodo as an administrator and start again.", 403);
  if (params.has("error")) {
    return done(
      params.get("error") === "access_denied"
        ? "LinkedIn authorization was declined."
        : "LinkedIn refused the requested authorization.",
      400,
    );
  }
  const code = params.get("code");
  const clientSecret = process.env.LINKEDIN_CLIENT_SECRET?.trim();
  if (!code || code.length > 4096) return done("No valid authorization code was returned.", 400);
  if (!clientSecret) return done("Probe is not configured.", 503);

  // Use only fixed LinkedIn hosts and don't forward the code/secret across redirects.
  const options = () => ({ redirect: "error" as const, signal: AbortSignal.timeout(8000) });
  let step = "token exchange";
  try {
    const tokenReply = await send(OAUTH + "/accessToken", {
      ...options(),
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: CALLBACK,
        client_id: CLIENT_ID,
        client_secret: clientSecret,
      }),
    });
    if (!tokenReply.ok)
      return done(`LinkedIn token exchange failed (HTTP ${tokenReply.status}).`, 502);
    const granted = await tokenReply.json();
    const token = granted?.access_token;
    if (typeof token !== "string" || !token) return done("LinkedIn did not return a token.", 502);

    step = "advertising account";
    const headers = {
      authorization: `Bearer ${token}`,
      "linkedin-version": "202610",
      "x-restli-protocol-version": "2.0.0",
    };
    const base = "https://api.linkedin.com/rest/";
    const account = await send(base + `adAccounts/${ACCOUNT_ID}`, { ...options(), headers });
    if (!account.ok) return done(`LinkedIn ad account read failed (HTTP ${account.status}).`, 502);
    if (String((await account.json())?.id) !== ACCOUNT_ID) {
      return done("LinkedIn did not return the expected advertising account.", 502);
    }

    step = "ads reporting";
    const date = (daysAgo: number) => {
      const day = new Date(now - daysAgo * 86_400_000);
      return `(year:${day.getUTCFullYear()},month:${day.getUTCMonth() + 1},day:${day.getUTCDate()})`;
    };
    const urn = encodeURIComponent(`urn:li:sponsoredAccount:${ACCOUNT_ID}`);
    const reportUrl =
      `${base}adAnalytics?q=analytics&dateRange=(start:${date(7)},end:${date(1)})` +
      `&timeGranularity=DAILY&accounts=List(${urn})&pivot=ACCOUNT&fields=impressions`;
    const report = await send(reportUrl, { ...options(), headers });
    if (!report.ok) return done(`LinkedIn ads reporting failed (HTTP ${report.status}).`, 502);
    if (!Array.isArray((await report.json())?.elements)) {
      return done("LinkedIn returned an unexpected reporting response.", 502);
    }
    if (mode === "connect") {
      step = "encrypted credential storage";
      const { storeLinkedInCredentials } = await import("./linkedin-ads.server");
      await storeLinkedInCredentials(granted, now);
      return response("", 303, { location: "/linkedin-ads", "set-cookie": cookie("", 0) });
    }
    // The diagnostic flow still never persists or exposes credentials.
    return done("LinkedIn OAuth and Ads reporting read checks passed. No token was saved.", 200);
  } catch {
    return done(`Could not complete the LinkedIn ${step} check.`, 502);
  }
}
