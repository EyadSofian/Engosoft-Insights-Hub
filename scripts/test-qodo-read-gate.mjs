import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { issueSessionCookie } from "../src/lib/admin-auth.server.ts";
import { qodoGate, safeReturnPath } from "../src/lib/dashboard-auth.server.ts";

process.env.DASHBOARD_READ_AUTH = "qodo";
process.env.ENGOSOFT_HUB_ORIGIN = "https://workspace.example";
process.env.ENGOSOFT_SSO_SECRET = "test-specific-workspace-secret";
process.env.INTERNAL_API_SECRET = "test-internal-api-secret";
process.env.DASHBOARD_ADMIN_SECRET = "test-dashboard-admin-secret";
const url = "https://insights.example";
const req = (path, options) => new Request(url + path, options);

const redirected = qodoGate(req("/courses?view=sales"));
assert.equal(redirected.status, 303);
const next = new URL(redirected.headers.get("location"));
assert.equal(next.origin, "https://workspace.example");
assert.equal(next.pathname, "/sso/insights");
assert.equal(next.searchParams.get("next"), "/courses?view=sales");
assert.equal(safeReturnPath("/\\other.example"), "/");
assert.equal(safeReturnPath("//other.example"), "/");
assert.equal(safeReturnPath("/x/../api/accounting"), "/");
assert.equal(qodoGate(req("/api/accounting")).status, 401);
assert.equal(qodoGate(req("/api/media-plan/source")).status, 401);
assert.equal(qodoGate(req("/api/health?details=1")).status, 401);
assert.equal(qodoGate(req("/api/health")), null);
assert.equal(qodoGate(req("/api/chatwoot/webhook", { method: "POST" })), null);
assert.equal(qodoGate(req("/api/mcp", { method: "POST" })), null);
assert.equal(qodoGate(req("/api/linkedin/oauth/callback")), null);
assert.equal(qodoGate(req("/api/linkedin/connect", { method: "POST" })).status, 401);
const workspace = issueSessionCookie({
  id: "test-user",
  name: "Test",
  email: "test@engosoft.invalid",
  role: "member",
}).split(";")[0];
const session = { cookie: workspace };
assert.equal(qodoGate(req("/api/linkedin/report", { headers: session })), null);
assert.equal(qodoGate(req("/courses", { headers: session })), null);
process.env.RAILWAY_PUBLIC_DOMAIN = "insights.example";
const proxied = (origin, forwarded = "") =>
  new Request("http://insights.example/api/linkedin/connect", {
    method: "POST",
    headers: { ...session, origin, "x-forwarded-host": forwarded },
  });
assert.equal(qodoGate(proxied("https://insights.example")), null);
assert.equal(qodoGate(proxied("https://foreign.example", "foreign.example")).status, 403);
assert.equal(qodoGate(proxied("null")).status, 403);
assert.equal(
  qodoGate(req("/api/linkedin/connect", { method: "POST", headers: session })).status,
  403,
);
delete process.env.RAILWAY_PUBLIC_DOMAIN;
assert.equal(
  qodoGate(
    req("/api/refresh", {
      method: "POST",
      headers: { ...session, origin: "https://foreign.example" },
    }),
  ).status,
  403,
);

const machine = { "x-service-secret": process.env.INTERNAL_API_SECRET };
assert.equal(qodoGate(req("/api/teams", { headers: machine })), null);
assert.equal(qodoGate(req("/api/linkedin/report", { headers: machine })).status, 401);
const bridge = createHmac("sha256", process.env.ENGOSOFT_SSO_SECRET)
  .update("qodo-insights-service-v1")
  .digest("hex");
const headers = { "x-qodo-insights-service": bridge };
assert.equal(qodoGate(req("/api/accounting", { headers })), null);
assert.equal(qodoGate(req("/api/refresh", { method: "POST", headers })), null);
assert.equal(qodoGate(req("/api/linkedin/report", { headers })).status, 401);
assert.equal(qodoGate(req("/api/targets", { method: "POST", headers })).status, 401);
console.log("Qodo access boundary checks passed.");
