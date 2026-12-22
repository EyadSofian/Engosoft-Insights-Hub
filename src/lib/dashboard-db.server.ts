// Server-only durable last-good storage for dashboard source datasets.
//
// Railway injects DATABASE_URL into the app service. Upstream workers post
// batches through the authenticated ingest route; they never receive direct
// database credentials. JSONB deliberately preserves the source column names
// so existing parsers can migrate away from Google Sheets without a risky
// reporting rewrite.
import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { getSharedDatabasePool, withDatasetWritePermit } from "./database-pool.server.ts";

export type DashboardDataset =
  | "meta_ads"
  | "meta_ad_creatives"
  | "snap_ads"
  | "chatgpt_ads"
  | "chatgpt_ad_creatives"
  | "accounting"
  | "accounting_legacy"
  | "ads_legacy"
  | "crm"
  | "lost"
  | "annual_crm_2024"
  | "annual_crm_2025"
  | "invoiced"
  | "website_sales"
  | "pbx_extensions"
  | "sla_calls"
  | "sales_targets"
  | "media_plans"
  /** Phone → Chatwoot conversation evidence maintained by backfill + webhook. */
  | "chatwoot_phone_evidence"
  /** Odoo's monthly operational sales report, one row per salesperson-month. */
  | "sales_summary";

export type DashboardRow = Record<string, string>;

export interface DatasetSnapshot {
  configured: boolean;
  dataset: DashboardDataset;
  rows: DashboardRow[];
  syncedAt: string;
  rowCount: number;
  status: "success" | "failed" | "never";
  error: string;
  metadata: Record<string, unknown>;
}

export type DatasetState = Omit<DatasetSnapshot, "configured" | "rows" | "metadata">;

export interface DatasetWriteResult {
  dataset: DashboardDataset;
  receivedRows: number;
  rowCount: number;
  syncedAt: string;
  /**
   * Input rows whose first-choice source id was also used by another row.
   * They are retained under disambiguated keys; this is diagnostic only.
   */
  duplicates: number;
  /** Rows sent to PostgreSQL. Zero means an identical replace was already stored. */
  writtenRows: number;
  /** True when a replace contained the same business rows already in PostgreSQL. */
  unchanged: boolean;
}

const DATASETS = new Set<DashboardDataset>([
  "meta_ads",
  "meta_ad_creatives",
  "snap_ads",
  "chatgpt_ads",
  "chatgpt_ad_creatives",
  "accounting",
  "accounting_legacy",
  "ads_legacy",
  "crm",
  "lost",
  "annual_crm_2024",
  "annual_crm_2025",
  "invoiced",
  "website_sales",
  "pbx_extensions",
  "sla_calls",
  "sales_targets",
  "media_plans",
  "chatwoot_phone_evidence",
  "sales_summary",
]);

let schemaPromise: Promise<void> | null = null;

export function databaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function isDashboardDataset(value: unknown): value is DashboardDataset {
  return typeof value === "string" && DATASETS.has(value as DashboardDataset);
}

function getPool(): Pool {
  return getSharedDatabasePool();
}

async function ensureSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = getPool()
      .query(
        `
        CREATE TABLE IF NOT EXISTS dashboard_rows (
          dataset text NOT NULL,
          stable_key text NOT NULL,
          row_data jsonb NOT NULL,
          record_date date,
          source_updated_at timestamptz,
          synced_at timestamptz NOT NULL DEFAULT now(),
          PRIMARY KEY (dataset, stable_key)
        );
        CREATE INDEX IF NOT EXISTS dashboard_rows_dataset_date_idx
          ON dashboard_rows (dataset, record_date);

        CREATE TABLE IF NOT EXISTS dashboard_sync_state (
          dataset text PRIMARY KEY,
          status text NOT NULL,
          row_count integer NOT NULL DEFAULT 0,
          synced_at timestamptz NOT NULL DEFAULT now(),
          error text NOT NULL DEFAULT '',
          metadata jsonb NOT NULL DEFAULT '{}'::jsonb
        );

        CREATE TABLE IF NOT EXISTS ad_delivery_accounts (
          dataset text NOT NULL,
          account_id text NOT NULL,
          account_name text NOT NULL,
          currency text NOT NULL,
          discovered_at timestamptz NOT NULL DEFAULT now(),
          PRIMARY KEY (dataset, account_id)
        );
        CREATE TABLE IF NOT EXISTS ad_delivery_coverage (
          dataset text NOT NULL,
          account_id text NOT NULL,
          from_date date NOT NULL,
          to_date date NOT NULL,
          expected_spend numeric NOT NULL,
          row_count integer NOT NULL,
          verified_at timestamptz NOT NULL DEFAULT now(),
          PRIMARY KEY (dataset, account_id, from_date, to_date)
        );
      `,
      )
      .then(() => undefined)
      .catch((error) => {
        schemaPromise = null;
        throw error;
      });
  }
  await schemaPromise;
}

function stringRow(row: Record<string, unknown>): DashboardRow {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key,
      value === null || value === undefined
        ? ""
        : typeof value === "object"
          ? JSON.stringify(value)
          : String(value),
    ]),
  );
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, child]) => `${JSON.stringify(key)}:${canonicalJson(child)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

const SYNC_ONLY_FIELDS = new Set(["__synced_at", "syncedAt", "Synced At"]);

/** A row's business content, excluding timestamps added by the sync transport. */
function canonicalBusinessRow(row: DashboardRow): string {
  return canonicalJson(
    Object.fromEntries(Object.entries(row).filter(([key]) => !SYNC_ONLY_FIELDS.has(key))),
  );
}

function first(row: DashboardRow, keys: string[]): string {
  for (const key of keys) {
    const value = row[key]?.trim();
    if (value) return value;
  }
  return "";
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/**
 * Pick the best source identity available for this dataset.
 *
 * A global key list cannot be correct here: `Order ID` identifies an order in
 * the invoiced dataset but a row in some other exports. Prefer line ids for
 * line-grain facts and use a composite only when the source omitted one.
 */
function baseStableKey(dataset: DashboardDataset, row: DashboardRow): string {
  const universal = first(row, ["__meta_key", "__stable_key"]);
  if (universal) return `${dataset}:${universal}`;

  const candidates: Partial<Record<DashboardDataset, string[]>> = {
    accounting: ["__odoo_line_id", "Invoice Line ID", "Move Line ID", "__odoo_id"],
    accounting_legacy: ["__odoo_line_id", "Invoice Line ID", "Move Line ID", "__odoo_id"],
    invoiced: ["__odoo_line_id", "Invoice Line ID", "Order Line ID", "__odoo_id"],
    website_sales: ["__odoo_line_id", "Order Line ID", "__odoo_id"],
    crm: ["__odoo_id", "id", "ID"],
    lost: ["__odoo_id", "id", "ID"],
    pbx_extensions: ["extension"],
    sla_calls: ["call_id", "id", "ID"],
    sales_targets: ["employeeId"],
    media_plans: ["month"],
    chatwoot_phone_evidence: ["phoneKey"],
    sales_summary: ["__odoo_id", "id", "ID"],
  };
  const explicit = first(row, candidates[dataset] ?? []);
  if (explicit) return `${dataset}:${explicit}`;

  if (["meta_ads", "snap_ads", "chatgpt_ads", "ads_legacy"].includes(dataset)) {
    const parts = [
      first(row, ["Date", "date", "التاريخ"]),
      first(row, ["__account_id", "Account ID", "accountId"]),
      first(row, ["__campaign_id", "Campaign ID", "campaignId"]),
      first(row, ["__adset_id", "Ad Set ID", "adsetId"]),
      first(row, ["__ad_id", "Ad ID", "adId"]),
    ];
    if (parts.some(Boolean)) return `${dataset}:fact:${parts.join("\u001f")}`;
  }

  if (dataset === "chatgpt_ad_creatives" || dataset === "meta_ad_creatives") {
    const adId = first(row, ["adId", "Ad ID", "__ad_id"]);
    const accountId = first(row, ["accountId", "Account ID", "__account_id"]);
    if (adId) return `${dataset}:creative:${accountId}\u001f${adId}`;
  }

  // Order references and invoice moves are deliberately not used alone. They
  // identify a parent document, not one of its product lines.
  return `${dataset}:sha256:${hash(canonicalBusinessRow(row))}`;
}

export interface PreparedDashboardRow {
  key: string;
  row: DashboardRow;
  canonical: string;
}

/**
 * Give every input row a unique key without dropping line items.
 *
 * The previous fix collapsed colliding keys with `Map.set(..., row)`. That made
 * PostgreSQL accept the statement by silently replacing every earlier product
 * line from the same order with the last one. A successful sync could therefore
 * be less complete than a failed one.
 *
 * Collisions now keep every row. Different business rows get a content-hash
 * suffix; byte-identical rows get an occurrence suffix as well. The latter is
 * necessary because two equal product lines can be legitimate and `replace`
 * semantics promise to preserve the payload exactly.
 */
export function prepareDashboardRows(
  dataset: DashboardDataset,
  rows: DashboardRow[],
): { rows: PreparedDashboardRow[]; duplicates: number } {
  const baseCounts = new Map<string, number>();
  const canonicalCounts = new Map<string, number>();
  let duplicates = 0;

  const prepared = rows.map((row) => {
    const base = baseStableKey(dataset, row);
    const canonical = canonicalBusinessRow(row);
    const contentKey = `${base}:row:${hash(canonical)}`;
    const contentSeen = canonicalCounts.get(contentKey) ?? 0;
    canonicalCounts.set(contentKey, contentSeen + 1);
    const baseSeen = baseCounts.get(base) ?? 0;
    baseCounts.set(base, baseSeen + 1);
    if (baseSeen === 0) return { key: base, row, canonical };

    duplicates += 1;
    return {
      key: contentSeen === 0 ? contentKey : `${contentKey}:occurrence:${contentSeen + 1}`,
      row,
      canonical,
    };
  });

  // A later colliding row may hash to the first row's unsuffixed key. Move the
  // first row onto the same collision-safe scheme so keys do not depend on which
  // line happened to arrive first.
  for (const [base, count] of baseCounts) {
    if (count < 2) continue;
    for (const item of prepared) {
      if (item.key !== base) continue;
      item.key = `${base}:row:${hash(item.canonical)}`;
    }
  }
  return { rows: prepared, duplicates };
}

/** Compatibility export retained for the ingest diagnostics added previously. */
export function dedupeByStableKey(
  dataset: DashboardDataset,
  rows: DashboardRow[],
): { rows: DashboardRow[]; duplicates: number } {
  const prepared = prepareDashboardRows(dataset, rows);
  return { rows: prepared.rows.map(({ row }) => row), duplicates: prepared.duplicates };
}

export function dashboardRowsContentHash(rows: PreparedDashboardRow[]): string {
  const digest = createHash("sha256");
  for (const item of [...rows].sort((a, b) => a.key.localeCompare(b.key))) {
    digest.update(item.key);
    digest.update("\u0000");
    digest.update(item.canonical);
    digest.update("\u0000");
  }
  return digest.digest("hex");
}

function recordDate(row: DashboardRow): string | null {
  const raw = first(row, [
    "Date",
    "Date ",
    "date",
    "Payment Date",
    "Order Date",
    "Creation Date",
    "Create Date",
    "__date",
    "started_at",
    "Started At",
  ]);
  const iso = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const slash = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (!slash) return null;
  const month = Number(slash[1]);
  const day = Number(slash[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${slash[3]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function sourceUpdatedAt(row: DashboardRow): string | null {
  const raw = first(row, ["__odoo_write_date", "__source_updated_at", "updated_at"]);
  if (!raw) return null;
  const normalized = raw.includes("T") ? raw : raw.replace(" ", "T") + "Z";
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

/**
 * Columns bound per row by `upsertChunk`. Changing the INSERT changes this.
 */
const BIND_PARAMS_PER_ROW = 6;

/**
 * PostgreSQL's hard ceiling on bind parameters in one statement.
 * Exceeding it fails the whole sync with `bind message has N parameter formats`.
 */
export const POSTGRES_MAX_BIND_PARAMS = 65_535;

/**
 * Rows per INSERT.
 *
 * Was 500, briefly 5,000, now 1,000. The jump to 5,000 was a mistake worth
 * recording: it was meant to cut round trips, but every row added to a batch
 * raises the chance that two rows sharing a `stable_key` land in the same
 * statement — and PostgreSQL rejects the whole command when that happens (see
 * `dedupeByStableKey`). Batching wider made a latent duplicate bug easier to
 * hit, not harder.
 *
 * With colliding source ids disambiguated before batching that hazard is gone, so the
 * size is chosen on cost alone: 1,000 rows is 6,000 of PostgreSQL's 65,535
 * bind parameters and turns a 6,650-row dataset into seven round trips instead
 * of fourteen, without building a ten-megabyte statement or holding it whole in
 * memory the way 5,000 did.
 */
export const INSERT_CHUNK_ROWS = Math.min(
  1_000,
  Math.floor(POSTGRES_MAX_BIND_PARAMS / BIND_PARAMS_PER_ROW),
);

async function upsertChunk(
  client: PoolClient,
  dataset: DashboardDataset,
  rows: PreparedDashboardRow[],
  syncedAt: string,
): Promise<void> {
  if (!rows.length) return;
  const values: unknown[] = [];
  const tuples = rows.map((item, index) => {
    const offset = index * 6;
    const { row } = item;
    values.push(
      dataset,
      item.key,
      JSON.stringify(row),
      recordDate(row),
      sourceUpdatedAt(row),
      syncedAt,
    );
    return `($${offset + 1}, $${offset + 2}, $${offset + 3}::jsonb, $${offset + 4}::date, $${offset + 5}::timestamptz, $${offset + 6}::timestamptz)`;
  });
  await client.query(
    `INSERT INTO dashboard_rows
      (dataset, stable_key, row_data, record_date, source_updated_at, synced_at)
     VALUES ${tuples.join(",")}
     ON CONFLICT (dataset, stable_key) DO UPDATE SET
       row_data = EXCLUDED.row_data,
       record_date = EXCLUDED.record_date,
       source_updated_at = EXCLUDED.source_updated_at,
       synced_at = EXCLUDED.synced_at`,
    values,
  );
}

function emptySnapshot(dataset: DashboardDataset, configured: boolean): DatasetSnapshot {
  return {
    configured,
    dataset,
    rows: [],
    syncedAt: "",
    rowCount: 0,
    status: "never",
    error: "",
    metadata: {},
  };
}

/** Read several whole datasets with two queries rather than two per dataset. */
export async function readDashboardDatasets(
  datasets: readonly DashboardDataset[],
): Promise<DatasetSnapshot[]> {
  const unique = [...new Set(datasets)];
  if (!databaseConfigured()) return unique.map((dataset) => emptySnapshot(dataset, false));
  if (!unique.length) return [];

  await ensureSchema();
  const db = getPool();
  const [rowsResult, stateResult] = await Promise.all([
    db.query<{ dataset: DashboardDataset; row_data: Record<string, unknown> }>(
      `SELECT dataset, row_data
         FROM dashboard_rows
        WHERE dataset = ANY($1::text[])
        ORDER BY dataset, record_date NULLS LAST, stable_key`,
      [unique],
    ),
    db.query<{
      dataset: DashboardDataset;
      status: "success" | "failed";
      row_count: number;
      synced_at: Date;
      error: string;
      metadata: Record<string, unknown>;
    }>(
      `SELECT dataset, status, row_count, synced_at, error, metadata
         FROM dashboard_sync_state
        WHERE dataset = ANY($1::text[])`,
      [unique],
    ),
  ]);

  const rowsByDataset = new Map<DashboardDataset, DashboardRow[]>();
  for (const { dataset, row_data } of rowsResult.rows) {
    const bucket = rowsByDataset.get(dataset) ?? [];
    bucket.push(stringRow(row_data));
    rowsByDataset.set(dataset, bucket);
  }
  const states = new Map(stateResult.rows.map((state) => [state.dataset, state]));

  return unique.map((dataset) => {
    const rows = rowsByDataset.get(dataset) ?? [];
    const state = states.get(dataset);
    return {
      configured: true,
      dataset,
      rows,
      syncedAt: state?.synced_at ? new Date(state.synced_at).toISOString() : "",
      rowCount: state?.row_count ?? rows.length,
      status: state?.status ?? "never",
      error: state?.error ?? "",
      metadata: state?.metadata ?? {},
    };
  });
}

/** Lightweight sync metadata for health/operations; never reads `row_data`. */
export async function readDashboardDatasetStates(
  datasets: readonly DashboardDataset[],
): Promise<DatasetState[]> {
  const unique = [...new Set(datasets)];
  if (!databaseConfigured() || !unique.length) return [];
  await ensureSchema();
  const result = await getPool().query<{
    dataset: DashboardDataset;
    status: "success" | "failed";
    row_count: number;
    synced_at: Date;
    error: string;
  }>(
    `SELECT dataset, status, row_count, synced_at, error
       FROM dashboard_sync_state
      WHERE dataset = ANY($1::text[])`,
    [unique],
  );
  const states = new Map(result.rows.map((state) => [state.dataset, state]));
  return unique.map((dataset) => {
    const state = states.get(dataset);
    return {
      dataset,
      rowCount: state?.row_count ?? 0,
      syncedAt: state?.synced_at ? new Date(state.synced_at).toISOString() : "",
      status: state?.status ?? "never",
      error: state?.error ?? "",
    };
  });
}

export async function readDashboardDataset(dataset: DashboardDataset): Promise<DatasetSnapshot> {
  if (!databaseConfigured()) {
    return emptySnapshot(dataset, false);
  }
  return (await readDashboardDatasets([dataset]))[0];
}

/** Ignore ordinary batches and any completion claim from the wrong workflow. */
export function completedAdCoverageClaim(
  dataset: DashboardDataset,
  metadata: Record<string, unknown>,
): { from: string; to: string; accounts: { id: string; name: string }[] } | null {
  const workflows: Partial<Record<DashboardDataset, string>> = {
    meta_ads: "imS2VrWslYHhnFNn",
    snap_ads: "x9iHWEw7cE3ELqOp",
  };
  const expectedWorkflow = workflows[dataset];
  if (!expectedWorkflow || metadata.workflowId !== expectedWorkflow || metadata.completed !== true)
    return null;
  const from = metadata.since;
  const to = metadata.until;
  const accounts = metadata.accounts;
  if (
    typeof from !== "string" ||
    typeof to !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(from) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(to) ||
    from > to ||
    !Array.isArray(accounts) ||
    accounts.length < 1 ||
    accounts.length > 100 ||
    Number(metadata.accountCount) !== accounts.length
  )
    return null;
  const parsed = accounts.map((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const account = value as Record<string, unknown>;
    const id = typeof account.id === "string" ? account.id.trim() : "";
    const name = typeof account.name === "string" ? account.name.trim() : id;
    const validId = dataset === "meta_ads" ? /^act_\d+$/.test(id) : /^[0-9a-f-]{36}$/i.test(id);
    return validId && name && account.currency === "USD" ? { id, name } : null;
  });
  if (
    parsed.some((account) => !account) ||
    new Set(parsed.map((account) => account!.id)).size !== parsed.length
  )
    return null;
  return {
    from,
    to,
    accounts: parsed.filter((account): account is { id: string; name: string } => !!account),
  };
}

/** Persist the exact account/date window only after the source workflow finishes. */
async function recordCompletedAdCoverage(
  client: PoolClient,
  dataset: DashboardDataset,
  metadata: Record<string, unknown>,
): Promise<void> {
  const claim = completedAdCoverageClaim(dataset, metadata);
  if (!claim) return;
  const { from, to } = claim;
  for (const account of claim.accounts) {
    await client.query(
      `INSERT INTO ad_delivery_accounts (dataset, account_id, account_name, currency)
       VALUES ($1, $2, $3, 'USD')
       ON CONFLICT (dataset, account_id) DO UPDATE SET
         account_name = CASE
           WHEN EXCLUDED.account_name = EXCLUDED.account_id
             THEN ad_delivery_accounts.account_name
           ELSE EXCLUDED.account_name END,
         discovered_at = now()`,
      [dataset, account.id, account.name],
    );
    const {
      rows: [totals],
    } = await client.query<{ row_count: number; spend: string }>(
      `SELECT count(*)::integer AS row_count,
         coalesce(sum(nullif(row_data->>'Spend (Cost)', '')::numeric), 0)::text AS spend
       FROM dashboard_rows WHERE dataset = $1 AND row_data->>'__account_id' = $2
         AND record_date BETWEEN $3::date AND $4::date`,
      [dataset, account.id, from, to],
    );
    await client.query(
      `INSERT INTO ad_delivery_coverage
         (dataset, account_id, from_date, to_date, expected_spend, row_count)
       VALUES ($1, $2, $3::date, $4::date, $5::numeric, $6)
       ON CONFLICT (dataset, account_id, from_date, to_date) DO UPDATE SET
         expected_spend = EXCLUDED.expected_spend,
         row_count = EXCLUDED.row_count, verified_at = now()`,
      [dataset, account.id, from, to, totals?.spend ?? "0", totals?.row_count ?? 0],
    );
  }
}

export async function writeDashboardDataset(
  dataset: DashboardDataset,
  inputRows: Record<string, unknown>[],
  options: {
    mode?: "upsert" | "replace" | "initialize";
    syncedAt?: string;
    metadata?: Record<string, unknown>;
  } = {},
): Promise<DatasetWriteResult> {
  return withDatasetWritePermit(async () => {
    await ensureSchema();
    const { rows, duplicates } = prepareDashboardRows(dataset, inputRows.map(stringRow));
    const contentHash = dashboardRowsContentHash(rows);
    const syncedAtRaw = options.syncedAt?.trim();
    const syncedAt =
      syncedAtRaw && Number.isFinite(Date.parse(syncedAtRaw))
        ? new Date(syncedAtRaw).toISOString()
        : new Date().toISOString();
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      // A dataset replace is one logical write. Serialise competing writers for
      // this dataset so two n8n runs cannot interleave DELETE/INSERT operations.
      await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [dataset]);

      const metadata = { ...(options.metadata ?? {}), contentHash };
      if (options.mode === "initialize") {
        // A caller may have observed an empty dataset before a live ingest (or
        // mistaken an unavailable read for an empty one). Check the actual
        // rows under the same lock as the live writer; migration data must
        // never overwrite any part of the durable source.
        const {
          rows: [existing],
        } = await client.query<{ count: string; synced_at: Date | null }>(
          `SELECT count(*)::text AS count, max(synced_at) AS synced_at
             FROM dashboard_rows WHERE dataset = $1`,
          [dataset],
        );
        if (existing && Number(existing.count) > 0) {
          await client.query("COMMIT");
          return {
            dataset,
            receivedRows: inputRows.length,
            rowCount: Number(existing.count),
            syncedAt: existing.synced_at?.toISOString() ?? syncedAt,
            duplicates,
            writtenRows: 0,
            unchanged: true,
          };
        }
      }
      if (options.mode === "replace") {
        const existing = await client.query<{ row_count: number; content_hash: string }>(
          `SELECT row_count, metadata->>'contentHash' AS content_hash
           FROM dashboard_sync_state
          WHERE dataset = $1`,
          [dataset],
        );
        const state = existing.rows[0];
        if (state?.content_hash === contentHash && state.row_count === rows.length) {
          await client.query(
            `UPDATE dashboard_sync_state
              SET status = 'success', synced_at = $2::timestamptz, error = '', metadata = $3::jsonb
            WHERE dataset = $1`,
            [dataset, syncedAt, JSON.stringify(metadata)],
          );
          await client.query("COMMIT");
          return {
            dataset,
            receivedRows: inputRows.length,
            rowCount: rows.length,
            syncedAt,
            duplicates,
            writtenRows: 0,
            unchanged: true,
          };
        }
        await client.query(`DELETE FROM dashboard_rows WHERE dataset = $1`, [dataset]);
      }
      for (let index = 0; index < rows.length; index += INSERT_CHUNK_ROWS) {
        await upsertChunk(client, dataset, rows.slice(index, index + INSERT_CHUNK_ROWS), syncedAt);
      }
      const rowCount =
        options.mode === "replace"
          ? rows.length
          : Number(
              (
                await client.query<{ count: string }>(
                  `SELECT count(*)::text AS count FROM dashboard_rows WHERE dataset = $1`,
                  [dataset],
                )
              ).rows[0]?.count ?? 0,
            );
      await client.query(
        `INSERT INTO dashboard_sync_state
         (dataset, status, row_count, synced_at, error, metadata)
       VALUES ($1, 'success', $2, $3::timestamptz, '', $4::jsonb)
       ON CONFLICT (dataset) DO UPDATE SET
         status = EXCLUDED.status,
         row_count = EXCLUDED.row_count,
         synced_at = EXCLUDED.synced_at,
         error = EXCLUDED.error,
         metadata = EXCLUDED.metadata`,
        [dataset, rowCount, syncedAt, JSON.stringify(metadata)],
      );
      await recordCompletedAdCoverage(client, dataset, metadata);
      await client.query("COMMIT");
      return {
        dataset,
        receivedRows: inputRows.length,
        rowCount,
        syncedAt,
        duplicates,
        writtenRows: rows.length,
        unchanged: false,
      };
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  });
}

/**
 * One row by its natural key, for hot paths (webhooks) that must not read a
 * whole dataset. The key is the same one `writeDashboardDataset` stores.
 */
export async function readDashboardRow(
  dataset: DashboardDataset,
  identity: DashboardRow,
): Promise<{ row: DashboardRow; syncedAt: string } | null> {
  if (!databaseConfigured()) return null;
  await ensureSchema();
  const key = baseStableKey(dataset, stringRow(identity));
  const result = await getPool().query<{ row_data: Record<string, unknown>; synced_at: Date }>(
    `SELECT row_data, synced_at FROM dashboard_rows WHERE dataset = $1 AND stable_key = $2`,
    [dataset, key],
  );
  const found = result.rows[0];
  return found
    ? { row: stringRow(found.row_data), syncedAt: new Date(found.synced_at).toISOString() }
    : null;
}

/**
 * Upsert a single keyed row without the dataset-wide advisory lock or a full
 * count: one statement for the row and one for the sync state. Concurrent
 * writers of the same key must be serialised by the caller.
 */
export async function upsertDashboardRow(
  dataset: DashboardDataset,
  input: Record<string, unknown>,
  syncedAtInput?: string,
): Promise<{ inserted: boolean }> {
  if (!databaseConfigured()) return { inserted: false };
  await ensureSchema();
  const row = stringRow(input);
  const key = baseStableKey(dataset, row);
  const syncedAt =
    syncedAtInput && Number.isFinite(Date.parse(syncedAtInput))
      ? new Date(syncedAtInput).toISOString()
      : new Date().toISOString();
  const db = getPool();
  const result = await db.query<{ inserted: boolean }>(
    `INSERT INTO dashboard_rows
      (dataset, stable_key, row_data, record_date, source_updated_at, synced_at)
     VALUES ($1, $2, $3::jsonb, $4::date, $5::timestamptz, $6::timestamptz)
     ON CONFLICT (dataset, stable_key) DO UPDATE SET
       row_data = EXCLUDED.row_data,
       record_date = EXCLUDED.record_date,
       source_updated_at = EXCLUDED.source_updated_at,
       synced_at = EXCLUDED.synced_at
     RETURNING (xmax = 0) AS inserted`,
    [dataset, key, JSON.stringify(row), recordDate(row), sourceUpdatedAt(row), syncedAt],
  );
  const inserted = Boolean(result.rows[0]?.inserted);
  await db.query(
    `INSERT INTO dashboard_sync_state (dataset, status, row_count, synced_at, error)
     VALUES ($1, 'success', 1, $2::timestamptz, '')
     ON CONFLICT (dataset) DO UPDATE SET
       status = 'success',
       error = '',
       synced_at = GREATEST(dashboard_sync_state.synced_at, EXCLUDED.synced_at),
       row_count = dashboard_sync_state.row_count + $3`,
    [dataset, syncedAt, inserted ? 1 : 0],
  );
  return { inserted };
}

export async function markDashboardDatasetFailed(
  dataset: DashboardDataset,
  message: string,
): Promise<void> {
  if (!databaseConfigured()) return;
  await ensureSchema();
  await getPool().query(
    `INSERT INTO dashboard_sync_state (dataset, status, row_count, synced_at, error)
     VALUES ($1, 'failed', 0, now(), $2)
     ON CONFLICT (dataset) DO UPDATE SET
       status = EXCLUDED.status,
       error = EXCLUDED.error`,
    [dataset, message.slice(0, 500)],
  );
}
