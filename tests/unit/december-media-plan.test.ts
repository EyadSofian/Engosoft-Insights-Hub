import { describe, expect, it } from "vitest";
import {
  DECEMBER_2026_SOURCE,
  matchMediaPlanCourse,
  mediaPlanBudgetSummary,
  mediaPlanForMonth,
  normalizeMonthlyMediaPlan,
  plannedCourseBudget,
} from "@/lib/media-plan";

describe("December 2026 media plan PDF", () => {
  const plan = normalizeMonthlyMediaPlan(mediaPlanForMonth());
  const source = DECEMBER_2026_SOURCE;

  it("publishes the latest approved plan with exact course targets and allocations", () => {
    expect(plan).toMatchObject({
      month: "2026-12",
      status: "approved",
      leadTarget: 3240,
      paidLeadTarget: 3240,
      organicWebinarLeadTarget: 0,
      leadGenerationBudgetUsd: 19350,
      overallMarketingBudgetUsd: 21550,
      salesTargetUsd: 127000,
    });
    expect(
      plan.courses.map((row) => [
        row.key,
        row.targetLeads,
        row.targetCpl,
        plannedCourseBudget(row),
      ]),
    ).toEqual([
      ["cfm", 540, 10, 5400],
      ["pmp", 500, 7, 3500],
      ["rmp", 100, 7, 700],
      ["cmrp", 450, 6, 2700],
      ["interior", 600, 6, 3600],
      ["bim", 450, 5, 2250],
      ["automotive", 600, 2, 1200],
    ]);
    expect(plan.courses.every((row) => !row.owners.length)).toBe(true);
    expect(plan.courses.reduce((total, row) => total + row.targetLeads, 0)).toBe(plan.leadTarget);
    expect(plan.leadGenerationBudgetUsd / plan.paidLeadTarget).toBeCloseTo(5.97);
    expect(matchMediaPlanCourse(plan.courses, "RMP December")?.key).toBe("rmp");
    expect(matchMediaPlanCourse(plan.courses, "CMRP December")?.key).toBe("cmrp");
    expect(matchMediaPlanCourse(plan.courses, "CAPM")).toBeNull();
  });

  it("keeps supplementary goals separate without double counting any allocations", () => {
    const activities = Object.fromEntries(plan.additionalActivities.map((row) => [row.key, row]));
    expect(activities.website).toMatchObject({ budgetUsd: 1500, target: 10000, unit: "USD sales" });
    expect(activities.youtube).toMatchObject({ budgetUsd: 500, target: 100, unit: "leads" });
    expect(activities.branding.budgetUsd).toBe(200);
    expect(activities.website.reportedActual).toBeUndefined();
    expect(activities.youtube.reportedActual).toBeUndefined();
    expect(mediaPlanBudgetSummary(plan)).toMatchObject({
      allocated: 21550,
      total: 21550,
      unallocated: 0,
      sharedOrUnassigned: 21550,
    });
    expect(source.youtubeTargets.reduce((sum, row) => sum + row.leads, 0)).toBe(
      activities.youtube.target,
    );
    expect(source.brandingAllocations.reduce((sum, row) => sum + row.budgetUsd, 0)).toBe(
      activities.branding.budgetUsd,
    );
    expect(source.markets.reduce((sum, row) => sum + row.budgetUsd, 0)).toBe(
      plan.leadGenerationBudgetUsd,
    );
    expect(source.markets.reduce((sum, row) => sum + row.share, 0)).toBe(100);
    expect(
      source.qualityTests
        .filter((row) => row.allocation === "youtube")
        .reduce((sum, row) => sum + row.budgetUsd, 0),
    ).toBe(activities.youtube.budgetUsd);
    expect(source.courseChannels.map((row) => row.key)).toEqual(plan.courses.map((row) => row.key));
  });
});
