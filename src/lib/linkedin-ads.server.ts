import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { getSharedDatabasePool } from "./database-pool.server";

export const LINKEDIN_ACCOUNT = "547302618";
export const LINKEDIN_CLIENT = "78czq4bbrfie9x";
const TOKEN_URL = "https://www.linkedin.com/oauth/v2/accessToken";
const REPORT_ORIGIN = "https://api.linkedin.com/rest";
const AAD = Buffer.from(`insights-linkedin-ads-v1:${LINKEDIN_ACCOUNT}`);
const DAY = 86_400_000;

type Credentials = {
  access: string;
  expires: number;
  refresh?: string;
  refreshExpires?: number;
};

function vaultKey() {
  const key = Buffer.from(process.env.LINKEDIN_VAULT_KEY?.trim() ?? "", "base64url");
  if (key.length !== 32) throw new Error("LinkedIn vault not configured");
  return key;
}

export function linkedInVaultReady() {
  try {
    return Boolean(process.env.DATABASE_URL?.trim() && vaultKey());
  } catch {
    return false;
  }
}

function seal(tokens: Credentials) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", vaultKey(), iv);
  cipher.setAAD(AAD);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(tokens), "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((v) => v.toString("base64url")).join(".");
}

function unseal(value: string): Credentials {
  const [iv, tag, encrypted] = value.split(".").map((v) => Buffer.from(v, "base64url"));
  const cipher = createDecipheriv("aes-256-gcm", vaultKey(), iv);
  cipher.setAAD(AAD);
  cipher.setAuthTag(tag);
  return JSON.parse(
    Buffer.concat([cipher.update(encrypted), cipher.final()]).toString("utf8"),
  ) as Credentials;
}

let initialized: Promise<unknown> | undefined;
async function vault() {
  const pool = getSharedDatabasePool();
  initialized ??= pool
    .query(
      `
    CREATE TABLE IF NOT EXISTS insights_linkedin_ads_auth (
      account_id text PRIMARY KEY,
      sealed_credentials text NOT NULL
    )
  `,
    )
    .catch((error) => {
      initialized = undefined;
      throw error;
    });
  await initialized;
  return pool;
}

function credentials(
  value: Record<string, unknown>,
  now: number,
  previous?: Credentials,
): Credentials {
  const expiresIn = Number(value.expires_in);
  if (
    typeof value.access_token !== "string" ||
    !value.access_token ||
    !Number.isFinite(expiresIn) ||
    expiresIn <= 0
  ) {
    throw new Error("Invalid LinkedIn token reply");
  }
  const refreshExpires = Number(value.refresh_token_expires_in);
  const refresh =
    typeof value.refresh_token === "string" && value.refresh_token
      ? value.refresh_token
      : previous?.refresh;
  return {
    access: value.access_token,
    expires: now + expiresIn * 1000,
    refresh,
    refreshExpires:
      Number.isFinite(refreshExpires) && refreshExpires > 0
        ? now + refreshExpires * 1000
        : previous?.refreshExpires,
  };
}

export async function storeLinkedInCredentials(value: Record<string, unknown>, now: number) {
  const pool = await vault();
  await pool.query(
    `
    INSERT INTO insights_linkedin_ads_auth (account_id, sealed_credentials) VALUES ($1, $2)
    ON CONFLICT (account_id) DO UPDATE SET sealed_credentials = EXCLUDED.sealed_credentials
  `,
    [LINKEDIN_ACCOUNT, seal(credentials(value, now))],
  );
}

let refreshJob: Promise<Credentials | null> | undefined;
async function liveCredentials(): Promise<Credentials | null> {
  const pool = await vault();
  const load = async () => {
    const { rows } = await pool.query<{ sealed_credentials: string }>(
      "SELECT sealed_credentials FROM insights_linkedin_ads_auth WHERE account_id = $1",
      [LINKEDIN_ACCOUNT],
    );
    return rows[0]?.sealed_credentials;
  };
  const original = await load();
  if (!original) return null;
  const now = Date.now();
  const saved = unseal(original);
  if (saved.expires > now + 60_000) return saved;
  const clientSecret = process.env.LINKEDIN_CLIENT_SECRET?.trim();
  if (!clientSecret || !saved.refresh || (saved.refreshExpires && saved.refreshExpires <= now)) {
    return saved.expires > now ? saved : null;
  }
  refreshJob ??= (async () => {
    const reply = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: saved.refresh!,
        client_id: LINKEDIN_CLIENT,
        client_secret: clientSecret,
      }),
      signal: AbortSignal.timeout(8000),
      redirect: "error",
    });
    if (!reply.ok) {
      if (reply.status >= 500 || reply.status === 429)
        throw new Error("LinkedIn token service unavailable");
      return saved.expires > now ? saved : null;
    }
    const updated = credentials(await reply.json(), now, saved);
    const result = await pool.query(
      "UPDATE insights_linkedin_ads_auth SET sealed_credentials = $1 WHERE account_id = $2 AND sealed_credentials = $3",
      [seal(updated), LINKEDIN_ACCOUNT, original],
    );
    if (result.rowCount) return updated;
    const latest = await load();
    return latest ? unseal(latest) : null;
  })().finally(() => {
    refreshJob = undefined;
  });
  return refreshJob;
}

export function linkedInReportPeriod(from: string | null, to: string | null, now = Date.now()) {
  const iso = (n: number) => new Date(n).toISOString().slice(0, 10);
  const today = iso(now);
  const start = from || today.slice(0, 7) + "-01";
  const end = to || today;
  const valid = (s: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && iso(Date.parse(s)) === s;
  if (
    !valid(start) ||
    !valid(end) ||
    start > end ||
    end > today ||
    Date.parse(end) - Date.parse(start) > 366 * DAY
  )
    return null;
  return { from: start, to: end };
}

type Daily = { date: string; spend: number; impressions: number; clicks: number };
const metric = (n: unknown) => {
  const amount = Number(n ?? 0);
  if (!Number.isFinite(amount)) throw new Error("Invalid LinkedIn metric");
  return amount;
};
export async function readLinkedInAds(from: string, to: string) {
  if (!linkedInVaultReady()) return { state: "not-connected" } as const;
  const auth = await liveCredentials();
  if (!auth) return { state: "not-connected" } as const;
  const headers = {
    authorization: `Bearer ${auth.access}`,
    "linkedin-version": "202610",
    "x-restli-protocol-version": "2.0.0",
  };
  const options = () => ({
    headers,
    signal: AbortSignal.timeout(12000),
    redirect: "error" as const,
  });
  const date = (val: string) => {
    const [y, m, d] = val.split("-").map(Number);
    return `(year:${y},month:${m},day:${d})`;
  };
  const urn = encodeURIComponent(`urn:li:sponsoredAccount:${LINKEDIN_ACCOUNT}`);
  const path = `adAnalytics?q=analytics&dateRange=(start:${date(from)},end:${date(to)})&timeGranularity=DAILY&accounts=List(${urn})&pivot=ACCOUNT&fields=dateRange,costInLocalCurrency,impressions,clicks`;
  const [account, report] = await Promise.all([
    fetch(`${REPORT_ORIGIN}/adAccounts/${LINKEDIN_ACCOUNT}`, options()),
    fetch(`${REPORT_ORIGIN}/${path}`, options()),
  ]);
  if ([account.status, report.status].includes(401)) return { state: "not-connected" } as const;
  if (!account.ok || !report.ok) throw new Error("LinkedIn reporting request failed");
  const [metadata, payload] = await Promise.all([account.json(), report.json()]);
  if (
    String(metadata?.id) !== LINKEDIN_ACCOUNT ||
    !/^[A-Z]{3}$/.test(metadata?.currency ?? "") ||
    !Array.isArray(payload?.elements) ||
    payload.paging?.links?.some((l: { rel?: string }) => l.rel === "next")
  ) {
    throw new Error("Incomplete LinkedIn report");
  }
  const rows: Daily[] = payload.elements
    .map(
      (row: {
        dateRange?: { start?: { year?: number; month?: number; day?: number } };
        costInLocalCurrency?: string;
        impressions?: number;
        clicks?: number;
      }) => {
        const d = row.dateRange?.start;
        if (!d?.year || !d.month || !d.day)
          throw new Error("LinkedIn returned a row without its date");
        const key = `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
        return {
          date: key,
          spend: metric(row.costInLocalCurrency),
          impressions: metric(row.impressions),
          clicks: metric(row.clicks),
        };
      },
    )
    .sort((a: Daily, b: Daily) => b.date.localeCompare(a.date));
  if (new Set(rows.map((row) => row.date)).size !== rows.length)
    throw new Error("Duplicate LinkedIn report date");
  const totals = rows.reduce(
    (all, row) => ({
      spend: all.spend + row.spend,
      impressions: all.impressions + row.impressions,
      clicks: all.clicks + row.clicks,
    }),
    { spend: 0, impressions: 0, clicks: 0 },
  );
  return {
    state: "connected",
    currency: metadata.currency as string,
    from,
    to,
    rows,
    totals,
  } as const;
}
