/**
 * A short-lived memory of the agent's dashboard reads.
 *
 * Why: a cold `insights_read` of the overview for a month took 20–24 s on
 * 2026-11-30 and the same read a moment later 4–8 s, because every call
 * rebuilt the page's figures from scratch. The Wakeel agent calls through a
 * proxy that gives up after 10 s, so the first question of the day about a
 * month always failed, and a ranking that pages through a board re-read the
 * whole board for every page.
 *
 * What: identical reads within `ttlMs` share one answer, and reads already in
 * flight are joined rather than repeated. Only answers the caller marks as
 * cacheable are kept (never errors or partial reads). The refresh tool clears
 * it, so "refresh the numbers" still means fresh numbers.
 */
export interface ReadCache {
  read<T>(key: string, load: () => Promise<T>, keep: (value: T) => boolean): Promise<T>;
  clear(): void;
  readonly size: number;
}

export function createReadCache(options: {
  ttlMs: number;
  max: number;
  now?: () => number;
}): ReadCache {
  const now = options.now ?? Date.now;
  const kept = new Map<string, { at: number; value: unknown }>();
  const pending = new Map<string, Promise<unknown>>();
  let generation = 0;

  return {
    get size() {
      return kept.size;
    },
    clear() {
      kept.clear();
      pending.clear();
      generation += 1;
    },
    async read<T>(key: string, load: () => Promise<T>, keep: (value: T) => boolean): Promise<T> {
      const hit = kept.get(key);
      if (hit && now() - hit.at < options.ttlMs) return hit.value as T;
      if (hit) kept.delete(key);
      const running = pending.get(key);
      if (running) return running as Promise<T>;
      const started = generation;
      const promise = load().then((value) => {
        // A refresh during the read makes this answer older than the refresh: do not keep it.
        if (started === generation && keep(value)) {
          kept.set(key, { at: now(), value });
          while (kept.size > options.max) kept.delete(kept.keys().next().value as string);
        }
        return value;
      });
      pending.set(key, promise);
      try {
        return await promise;
      } finally {
        if (pending.get(key) === promise) pending.delete(key);
      }
    },
  };
}

/** A stable key: object keys sorted, so {from,to} and {to,from} are the same read. */
export function readKey(parts: Record<string, unknown>): string {
  const sort = (value: unknown): unknown =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(
          Object.keys(value as Record<string, unknown>)
            .sort()
            .map((k) => [k, sort((value as Record<string, unknown>)[k])]),
        )
      : value;
  return JSON.stringify(sort(parts));
}

/** Cairo calendar periods the agent asks about most: this month so far, and last month. */
export function commonPeriods(at: Date): { from: string; to: string }[] {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
  const [y, m] = day.split("-").map(Number) as [number, number];
  const pad = (n: number) => String(n).padStart(2, "0");
  const prevY = m === 1 ? y - 1 : y;
  const prevM = m === 1 ? 12 : m - 1;
  const prevLast = new Date(Date.UTC(prevY, prevM, 0)).getUTCDate();
  // Yesterday in Cairo, from the calendar date (no clock arithmetic across DST).
  const [, , d] = day.split("-").map(Number) as [number, number, number];
  const yesterday = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
  return [
    { from: `${y}-${pad(m)}-01`, to: day },
    { from: `${prevY}-${pad(prevM)}-01`, to: `${prevY}-${pad(prevM)}-${pad(prevLast)}` },
    // "امبارح" and "running since yesterday" are the agent's most common short periods.
    { from: yesterday, to: yesterday },
    { from: yesterday, to: day },
  ];
}
