import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  query: vi.fn(),
  release: vi.fn(),
}));

vi.mock("@/lib/database-pool.server", () => ({
  getSharedDatabasePool: () => ({
    query: async () => ({}),
    connect: async () => db,
  }),
  withDatasetWritePermit: <T>(write: () => Promise<T>) => write(),
}));

import { writeDashboardDataset } from "@/lib/dashboard-db.server";

describe("migration initialization under the durable dataset lock", () => {
  beforeEach(() => {
    db.query.mockReset();
  });

  it("preserves a live snapshot even when the caller saw an empty or failed read", async () => {
    db.query.mockImplementation(async (sql: string) => ({
      rows: sql.includes("max(synced_at)")
        ? [{ count: "9000", synced_at: new Date("2026-12-21T12:00:00Z") }]
        : [],
    }));
    const result = await writeDashboardDataset(
      "accounting",
      [{ __odoo_id: "1", "Payment Date": "2026-08-11" }],
      { mode: "initialize" },
    );
    expect(result).toMatchObject({ rowCount: 9000, writtenRows: 0, unchanged: true });
    const statements = db.query.mock.calls.map(([sql]) => sql as string);
    expect(statements).toHaveLength(4);
    expect(statements[1]).toContain("pg_advisory_xact_lock");
    expect(statements[2]).toContain("FROM dashboard_rows");
    expect(statements[3]).toBe("COMMIT");
  });

  it("writes migration data on a truly empty dataset without issuing DELETE", async () => {
    db.query.mockImplementation(async (sql: string) => ({
      rows: sql.includes("max(synced_at)")
        ? [{ count: "0", synced_at: null }]
        : sql.includes("count(*)")
          ? [{ count: "1" }]
          : [],
    }));
    const result = await writeDashboardDataset(
      "accounting",
      [{ __odoo_id: "1", "Payment Date": "2026-08-11" }],
      { mode: "initialize" },
    );
    expect(result).toMatchObject({ rowCount: 1, writtenRows: 1, unchanged: false });
    const statements = db.query.mock.calls.map(([sql]) => sql as string);
    expect(statements.some((sql) => sql.includes("INSERT INTO dashboard_rows"))).toBe(true);
    expect(statements.some((sql) => sql.includes("DELETE"))).toBe(false);
  });
});
