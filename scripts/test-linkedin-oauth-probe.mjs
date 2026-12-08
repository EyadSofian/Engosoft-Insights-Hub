import assert from "node:assert/strict";
import {
  finishLinkedInProbe,
  LINKEDIN_PROBE_ORIGIN as origin,
  LINKEDIN_PROBE_PATH as path,
  makeProbeLink,
  startLinkedInProbe,
} from "../src/lib/linkedin-oauth-probe.server.ts";

process.env.DASHBOARD_ADMIN_SECRET = "test-probe-signing-key";
delete process.env.LINKEDIN_CLIENT_SECRET;
const now = Date.parse("2026-12-08T12:00:00Z");
assert.throws(() => makeProbeLink(now), /not configured/);
process.env.LINKEDIN_CLIENT_SECRET = "test-linkedin-credential";
const link = makeProbeLink(now);
assert.equal(startLinkedInProbe(new Request(link + "a"), now).status, 403);
assert.equal(startLinkedInProbe(new Request(link), now + 600_000).status, 403);

const start = startLinkedInProbe(new Request(link), now);
assert.equal(start.status, 303);
assert.equal(start.headers.get("referrer-policy"), "no-referrer");
const auth = new URL(start.headers.get("location"));
const callback = origin + path + "/callback";
assert.equal(auth.origin, "https://www.linkedin.com");
assert.equal(auth.searchParams.get("redirect_uri"), callback);
assert.equal(auth.searchParams.get("scope"), "r_ads r_ads_reporting");
const state = auth.searchParams.get("state");
const cookie = start.headers.get("set-cookie");
assert.match(cookie, /HttpOnly; Secure; SameSite=Lax/);
const withCookie = { headers: { cookie: cookie.split(";")[0] } };
const failIfFetched = () => assert.fail("Invalid callbacks must not reach LinkedIn");
assert.equal((await finishLinkedInProbe(new Request(callback), now, failIfFetched)).status, 403);
const altered = new Request(`${callback}?state=${state}x&code=test-code`, withCookie);
assert.equal((await finishLinkedInProbe(altered, now, failIfFetched)).status, 403);
const valid = new Request(`${callback}?state=${state}&code=test-code`, withCookie);
assert.equal((await finishLinkedInProbe(valid, now + 600_000, failIfFetched)).status, 403);
const denied = new Request(`${callback}?state=${state}&error=access_denied`, withCookie);
assert.equal((await finishLinkedInProbe(denied, now, failIfFetched)).status, 400);
const calls = [];
const mock = (reportStatus) => async (url, init) => {
  calls.push(url);
  assert.equal(init.redirect, "error");
  if (url.endsWith("accessToken")) {
    assert.equal(init.method, "POST");
    assert.equal(init.body.get("redirect_uri"), callback);
    assert.equal(init.body.get("code"), "test-code");
    return Response.json({ access_token: "test-token" });
  }
  assert.equal(new URL(url).hostname, "api.linkedin.com");
  assert.equal(init.headers.authorization, "Bearer test-token");
  assert.equal(init.method, undefined); // LinkedIn Ads endpoints are read-only.
  if (url.includes("adAccounts/")) return Response.json({ id: 547302618 });
  assert.match(url, /accounts=List\(urn%3Ali%3AsponsoredAccount%3A547302618\)/);
  return Response.json({ elements: [{ impressions: 12_345 }] }, { status: reportStatus });
};
const success = await finishLinkedInProbe(valid, now, mock(200));
assert.equal(success.status, 200);
assert.match(success.headers.get("set-cookie"), /Max-Age=0/);
assert.equal(calls.length, 3);
assert.doesNotMatch(await success.text(), /test-token|12345|test-code/);
const failed = await finishLinkedInProbe(valid, now, mock(403));
assert.equal(failed.status, 502);
assert.match(await failed.text(), /reporting failed \(HTTP 403\)/);
console.log("LinkedIn OAuth probe checks passed.");
