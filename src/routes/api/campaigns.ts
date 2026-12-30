import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/campaigns")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const {
          getFiltered,
          computePerf,
          computeTotals,
          computeRecentCampaignActivity,
          UNKNOWN_ADSET_KEY,
        } = await import("@/lib/metrics.server");
        const { parseFilters, json } = await import("@/lib/api.server");

        const params = new URL(request.url).searchParams;
        const raw = params.get("grain");
        const grain = raw === "adset" || raw === "ad" ? raw : "campaign";

        const filters = await parseFilters(request);
        const data = await getFiltered(filters);
        // Live platform status is optional for the report. Keep the original
        // combined response for existing consumers that don't specify a section.
        const section = params.get("section");
        if (section === "activity") {
          return json(await computeRecentCampaignActivity(filters, data));
        }
        const activity =
          section === "performance" ? undefined : await computeRecentCampaignActivity(filters, data);

        return json({
          grain,
          rows: computePerf(data, grain),
          totals: computeTotals(data),
          activity,
          unknownAdsetKey: UNKNOWN_ADSET_KEY,
          health: data.snapshot.health,
          appliedFilters: filters,
        });
      },
    },
  },
});
