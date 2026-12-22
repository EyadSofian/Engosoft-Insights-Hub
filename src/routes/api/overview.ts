import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/overview")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const {
          getFiltered,
          computeTotals,
          computePerf,
          computeCourses,
          computeFunnel,
          computeLeadOrigin,
          bestCampaign,
          moneyLeak,
          bestCPL,
          topLeaks,
          dailyTrend,
          previousPeriod,
          isPreviousComparable,
          computeDeltas,
          execSummary,
          computeRecentCampaignActivity,
          computeRevenueLeadAttribution,
          authoritativeLostLeads,
        } = await import("@/lib/metrics.server");
        const { parseFilters, json } = await import("@/lib/api.server");
        const { getAdSpendCoverage } = await import("@/lib/ad-delivery-coverage.server");
        const { aggregateAdAccounts } = await import("@/lib/ad-account-aggregation");
        const { loadMediaPlanSource } = await import("@/lib/media-plans.server");
        const { overviewLeadTargets } = await import("@/lib/overview-lead-targets.server");

        const filters = await parseFilters(request);
        const data = await getFiltered(filters);
        const { buildLeadOwnershipAudit } = await import("@/lib/lead-ownership-audit");
        const ownershipAudit = buildLeadOwnershipAudit([
          ...data.crm.map((row) => ({
            id: row.id,
            salesperson: row.salesperson,
            status: row.isWon ? "won" : row.businessStatus,
            lossReason: row.lossReason,
          })),
          ...authoritativeLostLeads(data).map((row) => ({
            id: row.id,
            salesperson: row.salesperson,
            status: "lost",
            lossReason: row.lossReason,
          })),
        ]);
        // Same-calendar-dates-last-month window, for the delta on each KPI card. Skipped
        // entirely when that window predates the data — see isPreviousComparable.
        const prevRange = previousPeriod(filters.from, filters.to);
        const prior = async () => {
          if (!prevRange || !(await isPreviousComparable(prevRange))) return null;
          const [prevData, prevSpendCoverage] = await Promise.all([
            getFiltered({ ...filters, ...prevRange }),
            getAdSpendCoverage({
              ...prevRange,
              platform: filters.platform,
              account: filters.account,
            }),
          ]);
          return { prevData, prevSpendCoverage };
        };
        // The live campaign status collector, plans and both coverage windows
        // are independent. Don't put their network waits end to end.
        const [mediaPlan, spendCoverage, activity, previous] = await Promise.all([
          loadMediaPlanSource(),
          getAdSpendCoverage({
            from: filters.from ?? data.snapshot.adsDateMin,
            to: filters.to ?? data.snapshot.adsDateMax,
            platform: filters.platform,
            account: filters.account,
          }),
          computeRecentCampaignActivity(filters, data),
          prior(),
        ]);
        const leadTargets = overviewLeadTargets(data, filters, mediaPlan.plans, mediaPlan.error);
        const totals = computeTotals(data);
        const campaigns = computePerf(data, "campaign");
        const { prevData, prevSpendCoverage } = previous ?? {
          prevData: null,
          prevSpendCoverage: null,
        };
        const prevComparable = previous !== null;
        const deltas = prevData ? computeDeltas(totals, computeTotals(prevData)) : {};
        if (!spendCoverage.complete || prevSpendCoverage?.complete === false) {
          for (const key of [
            "spend",
            "cpl",
            "cpa",
            "cpaInvoices",
            "acos",
            "attributedAcos",
            "roas",
            "attributedRoas",
          ] as const) {
            delete deltas[key];
          }
        }
        const courses = computeCourses(data, prevData ?? undefined);
        const soldCourses = courses
          .filter(
            (course) =>
              course.course !== "Unattributed" && (course.revenue > 0 || course.crmLeads > 0),
          )
          .sort((a, b) => b.revenue - a.revenue);
        const classifiedCourseRevenue = soldCourses.reduce(
          (sum, course) => sum + course.revenue,
          0,
        );
        const courseSales = soldCourses.map((course) => {
          const attribution = computeRevenueLeadAttribution(data, prevData, course.course);
          return {
            spend:
              spendCoverage.complete &&
              !filters.company &&
              !filters.salesperson &&
              !filters.salesTeam &&
              !filters.source &&
              !filters.mainCategory
                ? course.spend
                : null,
            crmCpl:
              spendCoverage.complete &&
              !filters.company &&
              !filters.salesperson &&
              !filters.salesTeam &&
              !filters.source &&
              !filters.mainCategory &&
              course.crmLeads > 0
                ? course.spend / course.crmLeads
                : null,
            cpc:
              spendCoverage.complete &&
              !filters.company &&
              !filters.salesperson &&
              !filters.salesTeam &&
              !filters.source &&
              !filters.mainCategory
                ? course.cpc
                : null,
            course: course.course,
            mainCategory: course.mainCategory,
            revenue: course.revenue,
            contribution:
              classifiedCourseRevenue > 0 ? (course.revenue / classifiedCourseRevenue) * 100 : 0,
            paidInvoices: course.invoices,
            averageSalePrice: course.avgOrder,
            leads: course.crmLeads,
            won: course.won,
            closureRate: course.conversionRate,
            avgCloseDays: course.avgCloseDays,
            currentLeadRevenue: attribution.currentLeadRevenue,
            previousLeadRevenue: attribution.previousLeadRevenue,
            otherLeadRevenue: attribution.otherLeadRevenue,
            otherBreakdown: attribution.otherBreakdown,
            currentLeadRevenueShare: attribution.currentLeadRevenueShare,
            previousLeadRevenueShare: attribution.previousLeadRevenueShare,
            otherLeadRevenueShare: attribution.otherLeadRevenueShare,
            previousPeriodRevenue: attribution.previousPeriodRevenue,
            revenueDelta: attribution.revenueDelta,
          };
        });

        const spending = campaigns.filter((c) => c.spend >= 50);
        const health = data.snapshot.health;

        return json({
          ownershipAudit,
          totals,
          deltas,
          prevRange,
          prevComparable,
          trend: dailyTrend(data),
          funnel: computeFunnel(totals),
          origin: computeLeadOrigin(data),
          best: bestCampaign(campaigns),
          leak: moneyLeak(campaigns),
          bestCPL: bestCPL(campaigns),
          activity,
          topLeaks: topLeaks(campaigns, 5),
          topByROAS: [...spending].sort((a, b) => (b.roas ?? 0) - (a.roas ?? 0)).slice(0, 6),
          topSpend: [...campaigns].sort((a, b) => b.spend - a.spend).slice(0, 6),
          topCourses: courses.slice(0, 6),
          courseSales,
          revenueLeadAttribution: computeRevenueLeadAttribution(data, prevData),
          accounts: aggregateAdAccounts(data.ads),
          summary: execSummary(totals, campaigns, deltas, filters, health),
          appliedFilters: filters,
          spendCoverage,
          leadTargets,
          excludedLeads: data.excludedLeads,
          prevSpendCoverage,
          coverage: {
            adsDateMin: data.snapshot.adsDateMin,
            adsDateMax: data.snapshot.adsDateMax,
            crmDateMin: data.snapshot.crmDateMin,
            crmDateMax: data.snapshot.crmDateMax,
            revenueDateMin: data.snapshot.revenueDateMin,
            revenueDateMax: data.snapshot.revenueDateMax,
          },
          syncedAt: data.snapshot.syncedAt,
          health,
          fetchErrors: data.snapshot.fetchErrors,
          staleTabs: data.snapshot.staleTabs,
        });
      },
    },
  },
});
