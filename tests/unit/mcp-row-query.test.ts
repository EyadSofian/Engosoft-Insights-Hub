import { afterEach, describe, expect, it, vi } from "vitest";
import { queryRows } from "@/lib/mcp-row-query";
import { INSIGHTS_MCP } from "@/lib/nod-mcp-tools.server";

const ads = [
  {
    ad: "PMP-AD2",
    status: "ACTIVE",
    spend: 89.07,
    crmLeads: 20,
    thumbnailUrl: "https://x.test/a.jpg",
    body: "long".repeat(500),
  },
  {
    ad: "CFM-AD3",
    status: "active",
    spend: 87.7,
    crmLeads: 5,
    thumbnailUrl: "https://x.test/b.jpg",
    body: "long",
  },
  { ad: "Old", status: "CAMPAIGN_PAUSED", spend: 0, crmLeads: 0 },
  { ad: "NoSpend", status: "ACTIVE", crmLeads: 2 },
  { ad: "تصميم داخلي", status: "ACTIVE", spend: 120.5, crmLeads: 9 },
];

describe("queryRows", () => {
  it("keeps the rows matching every condition, text ignoring case", () => {
    expect(
      queryRows(ads, { where: { status: "ACTIVE" } }).map((r) => (r as { ad: string }).ad),
    ).toEqual(["PMP-AD2", "CFM-AD3", "NoSpend", "تصميم داخلي"]);
    expect(queryRows(ads, { where: { status: "ACTIVE", spend: { gt: 0 } } })).toHaveLength(3);
    expect(queryRows(ads, { where: { ad: { contains: "ad" } } })).toHaveLength(2);
    expect(
      queryRows(ads, { where: { status: { in: ["ACTIVE", "CAMPAIGN_PAUSED"] } } }),
    ).toHaveLength(5);
  });

  it("sorts by a number, rows without one last, ties in source order", () => {
    const out = queryRows(ads, { sort: { field: "spend", order: "desc" } }).map(
      (r) => (r as { ad: string }).ad,
    );
    expect(out).toEqual(["تصميم داخلي", "PMP-AD2", "CFM-AD3", "Old", "NoSpend"]);
  });

  it("returns only the fields asked for", () => {
    const [first] = queryRows(ads, {
      where: { ad: "PMP-AD2" },
      fields: ["ad", "spend", "thumbnailUrl", "missing"],
    });
    expect(first).toEqual({ ad: "PMP-AD2", spend: 89.07, thumbnailUrl: "https://x.test/a.jpg" });
  });

  it("names an unknown operator instead of ignoring it", () => {
    expect(() => queryRows(ads, { where: { spend: { above: 1 } as never } })).toThrow(
      "unknown operator above",
    );
  });
});

describe("insights_get with where, fields and sort", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("answers 'running ads by spend' in one call, with matched and the requested path", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => Response.json({ rows: ads })),
    );
    const tool = INSIGHTS_MCP.tools.find((t) => t.name === "insights_get")!;
    const result = (await tool.run(
      {
        endpoint: "/api/ads-creatives",
        params: { from: "2026-11-29", to: "2026-11-29" },
        path: "rows",
        where: { status: "ACTIVE", spend: { gt: 0 } },
        fields: ["ad", "spend", "crmLeads", "thumbnailUrl"],
        sort: { field: "spend", order: "desc" },
        limit: 2,
      },
      { request: new Request("https://example.test/api/mcp") },
    )) as { data: { ad: string }[]; matched: number; path: string; nextOffset?: number };
    expect(result.matched).toBe(3);
    expect(result.path).toBe("rows");
    expect(result.data.map((r) => r.ad)).toEqual(["تصميم داخلي", "PMP-AD2"]);
    expect(result.data[1]).toEqual({
      ad: "PMP-AD2",
      spend: 89.07,
      crmLeads: 20,
      thumbnailUrl: "https://x.test/a.jpg",
    });
    expect(result.nextOffset).toBe(2);
  });
});
