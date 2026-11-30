import { describe, expect, it } from "vitest";
import { commonPeriods, createReadCache, readKey } from "@/lib/mcp-read-cache.server";

const always = () => true;

describe("mcp read cache", () => {
  it("answers a repeated read from memory within the ttl, and reloads after it", async () => {
    let t = 0;
    let loads = 0;
    const cache = createReadCache({ ttlMs: 1000, max: 10, now: () => t });
    const load = async () => ++loads;
    expect(await cache.read("a", load, always)).toBe(1);
    t = 999;
    expect(await cache.read("a", load, always)).toBe(1);
    t = 1000;
    expect(await cache.read("a", load, always)).toBe(2);
  });

  it("joins a read already in flight instead of starting a second one", async () => {
    let loads = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const cache = createReadCache({ ttlMs: 1000, max: 10 });
    const load = async () => {
      loads += 1;
      await gate;
      return "rows";
    };
    const both = Promise.all([cache.read("a", load, always), cache.read("a", load, always)]);
    release();
    expect(await both).toEqual(["rows", "rows"]);
    expect(loads).toBe(1);
  });

  it("does not keep answers the caller marks as not cacheable, or failures", async () => {
    let loads = 0;
    const cache = createReadCache({ ttlMs: 1000, max: 10 });
    await cache.read(
      "a",
      async () => ({ status: "PARTIAL", n: ++loads }),
      (r) => r.status === "OK",
    );
    await cache.read(
      "a",
      async () => ({ status: "PARTIAL", n: ++loads }),
      (r) => r.status === "OK",
    );
    expect(loads).toBe(2);
    await expect(
      cache.read("b", async () => Promise.reject(new Error("down")), always),
    ).rejects.toThrow("down");
    expect(await cache.read("b", async () => "up", always)).toBe("up");
  });

  it("forgets everything on clear, including a read that was running during the clear", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const cache = createReadCache({ ttlMs: 1000, max: 10 });
    const before = cache.read("a", async () => (await gate, "old"), always);
    cache.clear();
    release();
    expect(await before).toBe("old");
    expect(await cache.read("a", async () => "new", always)).toBe("new");
  });

  it("drops the oldest entry past max", async () => {
    const cache = createReadCache({ ttlMs: 1000, max: 2 });
    for (const k of ["a", "b", "c"]) await cache.read(k, async () => k, always);
    expect(cache.size).toBe(2);
    expect(await cache.read("a", async () => "reloaded", always)).toBe("reloaded");
  });

  it("keys ignore object key order", () => {
    expect(readKey({ p: { from: "1", to: "2" } })).toBe(readKey({ p: { to: "2", from: "1" } }));
    expect(readKey({ p: { from: "1" } })).not.toBe(readKey({ p: { from: "2" } }));
  });

  it("gives this month so far and last month in Cairo time", () => {
    // 22:30 UTC on 30 Nov is already 1 Dec in Cairo.
    expect(commonPeriods(new Date("2026-11-30T22:30:00Z"))).toEqual([
      { from: "2026-12-01", to: "2026-12-01" },
      { from: "2026-11-01", to: "2026-11-30" },
      { from: "2026-11-30", to: "2026-11-30" },
      { from: "2026-11-30", to: "2026-12-01" },
    ]);
    expect(commonPeriods(new Date("2026-01-15T10:00:00Z"))).toEqual([
      { from: "2026-01-01", to: "2026-01-15" },
      { from: "2025-12-01", to: "2025-12-31" },
      { from: "2026-01-14", to: "2026-01-14" },
      { from: "2026-01-14", to: "2026-01-15" },
    ]);
  });
});
