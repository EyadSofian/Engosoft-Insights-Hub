import { useQuery } from "@tanstack/react-query";
import { useFilters } from "@/lib/filter-store";

/**
 * Fetches an endpoint with the global filters appended. `path` may already carry
 * its own query string (e.g. `?grain=adset`); those params are merged rather
 * than concatenated, which would otherwise produce a second `?` and be dropped.
 */
export function useApi<T>(
  path: string,
  options: { enabled?: boolean; refetchInterval?: number } = {},
) {
  const filters = useFilters();

  const [base, own = ""] = path.split("?");
  const params = new URLSearchParams(own);
  for (const [k, v] of Object.entries(filters)) if (v) params.set(k, String(v));
  const qs = params.toString();
  const url = qs ? `${base}?${qs}` : base;

  return useQuery<T>({
    queryKey: [base, own, filters],
    // Detail dialogs pass `enabled: false` while closed. Besides avoiding work
    // the reader never asked for, this matters for expensive joins such as
    // Odoo leads + Yeastar calls: mounting a hidden dialog must not double the
    // employee page's upstream traffic.
    enabled: options.enabled ?? true,
    queryFn: async () => {
      const res = await fetch(url);
      if (res.status === 401) {
        const authError = await res
          .clone()
          .json()
          .then((body: { code?: string }) => body?.code)
          .catch(() => undefined);
        if (authError === "QODO_SESSION_REQUIRED") {
          if (typeof window !== "undefined") window.location.reload();
          throw new Error("Open Insights Hub from Qodo to resume your session.");
        }
        if (authError === "PNL_PASSWORD_REQUIRED") {
          if (typeof window !== "undefined") window.location.assign("/accounting?view=profitability");
          throw new Error("Profit and Loss requires its password.");
        }
        if (authError === "REVENUE_PASSWORD_REQUIRED") {
          // A client-side route transition can skip the document request that
          // the server middleware uses to render the password screen. Reload
          // once so the same protected URL is handled as a document request.
          if (typeof window !== "undefined") window.location.assign(window.location.href);
          throw new Error("Revenue access requires a password.");
        }
        throw new Error("Your sign-in session has ended. Reload the page to sign in again.");
      }
      if (!res.ok) {
        // Routes that fail on purpose (a missing integration, an upstream that
        // is down) send `{ error }`. Surfacing it beats "Request failed: 503",
        // which tells the reader nothing about what to fix.
        const detail = await res
          .clone()
          .json()
          .then((body: { error?: string }) => body?.error)
          .catch(() => undefined);
        throw new Error(detail || `Request failed: ${res.status}`);
      }
      return res.json();
    },
    staleTime: 30_000,
    // Revisit a tab with a fresh network read even during the 30-second
    // freshness window. The server still controls upstream sync and throttling.
    refetchOnMount: "always",
    refetchInterval: options.refetchInterval,
  });
}
