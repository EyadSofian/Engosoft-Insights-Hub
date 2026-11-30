/**
 * Server-side filtering, field selection and sorting for a list an MCP client reads with insights_get.
 *
 * Why: on 2026-11-30 "which ads are running, with their creatives" meant reading /api/ads-creatives,
 * 2,658 rows at about 3 KB each. The slicer returns what fits in 150,000 characters, so 50 rows a
 * page: 53 calls and 59 s to find the 112 ACTIVE ads, and an agent that stopped early reported a
 * partial list. With `where`, `fields` and `sort` the same question is one call: the matching rows,
 * only the fields asked for, in order.
 */

export type RowCondition =
  | string
  | number
  | boolean
  | {
      eq?: string | number | boolean;
      ne?: string | number | boolean;
      gt?: number;
      gte?: number;
      lt?: number;
      lte?: number;
      in?: (string | number)[];
      contains?: string;
    };

export interface RowQuery {
  where?: Record<string, RowCondition>;
  fields?: string[];
  sort?: { field: string; order?: "asc" | "desc" };
}

const MAX_FIELDS = 40;

const same = (a: unknown, b: unknown) =>
  typeof a === "string" && typeof b === "string"
    ? a.trim().toLowerCase() === b.trim().toLowerCase()
    : a === b;

const asNumber = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

function matches(value: unknown, condition: RowCondition): boolean {
  if (condition === null || typeof condition !== "object") return same(value, condition);
  const c = condition;
  if (c.eq !== undefined && !same(value, c.eq)) return false;
  if (c.ne !== undefined && same(value, c.ne)) return false;
  if (c.in !== undefined && !c.in.some((x) => same(value, x))) return false;
  if (
    c.contains !== undefined &&
    !(typeof value === "string" && value.toLowerCase().includes(c.contains.toLowerCase()))
  )
    return false;
  const n = asNumber(value);
  if (c.gt !== undefined && !(n !== undefined && n > c.gt)) return false;
  if (c.gte !== undefined && !(n !== undefined && n >= c.gte)) return false;
  if (c.lt !== undefined && !(n !== undefined && n < c.lt)) return false;
  if (c.lte !== undefined && !(n !== undefined && n <= c.lte)) return false;
  return true;
}

/** Throws a message for the caller when the query is malformed; returns the rows otherwise. */
export function queryRows(rows: readonly unknown[], query: RowQuery): unknown[] {
  const where = Object.entries(query.where ?? {});
  for (const [field, condition] of where) {
    if (condition !== null && typeof condition === "object") {
      const known = ["eq", "ne", "gt", "gte", "lt", "lte", "in", "contains"];
      const unknown = Object.keys(condition).filter((k) => !known.includes(k));
      if (unknown.length)
        throw new Error(
          `where.${field}: unknown operator ${unknown.join(", ")}. Use ${known.join(", ")}.`,
        );
    }
  }
  let out = rows.filter(
    (row) =>
      row !== null &&
      typeof row === "object" &&
      where.every(([field, condition]) =>
        matches((row as Record<string, unknown>)[field], condition),
      ),
  );
  if (query.sort?.field) {
    const { field } = query.sort;
    const sign = query.sort.order === "asc" ? 1 : -1;
    // Stable: equal values keep the source order. Rows without a number go last either way.
    out = out
      .map((row, i) => ({ row, i, v: asNumber((row as Record<string, unknown>)[field]) }))
      .sort((a, b) =>
        a.v === undefined && b.v === undefined
          ? a.i - b.i
          : a.v === undefined
            ? 1
            : b.v === undefined
              ? -1
              : (a.v - b.v) * sign || a.i - b.i,
      )
      .map((x) => x.row);
  }
  if (query.fields?.length) {
    const fields = query.fields.slice(0, MAX_FIELDS);
    out = out.map((row) => {
      const o: Record<string, unknown> = {};
      for (const f of fields)
        if (f in (row as Record<string, unknown>)) o[f] = (row as Record<string, unknown>)[f];
      return o;
    });
  }
  return out;
}

/** The JSON Schema of the three inputs, for the tool's input schema. */
export const ROW_QUERY_INPUT_PROPERTIES = {
  where: {
    type: "object",
    description:
      'Keep only list items matching every condition, applied before paging. A plain value means equals (text ignores case); or an operator object: eq, ne, gt, gte, lt, lte, in, contains. E.g. {"status":"ACTIVE","spend":{"gt":0}}.',
    additionalProperties: {},
  },
  fields: {
    type: "array",
    items: { type: "string" },
    description: "Return only these fields of each item (up to 40), so more items fit in one page.",
  },
  sort: {
    type: "object",
    description:
      'Sort the list by a numeric field before paging, e.g. {"field":"spend","order":"desc"}. Items without a value go last.',
    properties: { field: { type: "string" }, order: { type: "string", enum: ["asc", "desc"] } },
    required: ["field"],
    additionalProperties: false,
  },
} as const;
