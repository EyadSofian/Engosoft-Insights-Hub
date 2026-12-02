import { describe, expect, it } from "vitest";
import { SALES_TARGETS, targetIndexForMonth, targetsByPerson } from "@/lib/sales-targets";
import { DECEMBER_WORKBOOK_PUBLISHED_AT, isCurrentTargetOverride } from "@/lib/target-overrides";
import { buildTargetUnitRollup, includeTargetRoster } from "@/lib/target-units";

const december = SALES_TARGETS["2026-12"];
const roster = december.flatMap((row) =>
  row.target === null ? [] : [{ ...row, target: row.target }],
);
const byId = new Map(december.map((row) => [row.employeeId, row]));

describe("December Plan - Mahfouz", () => {
  it("reconciles the published employee rows, teams, units and company even with no activity", () => {
    const result = buildTargetUnitRollup(includeTargetRoster([], roster));
    expect(roster).toHaveLength(24);
    expect(roster.filter((row) => row.target > 0)).toHaveLength(20);
    expect(result.units.map((unit) => [unit.key, unit.target])).toEqual([
      ["bahaa", 70500],
      ["asmaa", 56500],
    ]);
    expect(
      result.units.flatMap((unit) =>
        unit.leaders.map((team) => [team.key, team.target, team.members.length]),
      ),
    ).toEqual([
      ["bahaa-ramadan", 44500, 6],
      ["ahmed-saeed", 26000, 5],
      ["nader-aziz", 52000, 8],
      ["asmaa-fathy", 4500, 5],
    ]);
    expect(result.target).toBe(127000);
    expect(result.unassigned).toEqual([]);
    expect(result.standalone).toEqual([]);
  });
  it("keeps the source's moves and exact employee attribution without copying old quotas", () => {
    expect(targetIndexForMonth("2026-12").duplicates).toEqual([]);
    expect(targetsByPerson().duplicates).toEqual([]);
    for (const id of ["602", "630", "635", "sara.abdullah@engosoft.com", "workbook:radwa-samah"])
      expect(byId.get(id)?.teamLeader).toBe("Ahmed Saeed");
    expect(byId.get("workbook:solaf-ali")).toMatchObject({
      target: 4500,
      teamLeader: "Asmaa Fathy",
      supervisor: "Asmaa Fathy",
    });
    expect(byId.get("workbook:solaf-ali")?.note).toContain("تصحيح إداري");
    for (const id of ["235", "597", "292", "378"])
      expect(byId.get(id)).toMatchObject({ target: 4500, teamLeader: "Nader Aziz" });
    expect(byId.get("632")).toMatchObject({ target: 10000, teamLeader: "Nader Aziz" });
    expect(
      targetIndexForMonth("2026-12").byName.get("mahmoud hassan elsayed amer website")?.employeeId,
    ).toBe("632");
    for (const id of ["335", "4290", "642", "workbook:ahmed-salah-aboyazed"])
      expect(byId.get(id)).toMatchObject({ target: 0, teamLeader: "Asmaa Fathy" });
    expect(byId.get("workbook:abdelrahman-abdelhamid")).toMatchObject({
      target: null,
      teamLeader: "",
    });
    expect(
      SALES_TARGETS["2026-11"].find((row) => row.employeeId === "workbook:solaf-ali"),
    ).toMatchObject({ target: 2000, teamLeader: "Asmaa Fathy" });
  });
  it("supersedes old December edits but allows subsequent edits to the new publication", () => {
    const old = {
      employeeId: "335",
      month: "2026-12",
      target: 999,
      note: "",
      updatedBy: "test",
      updatedAt: "2026-12-01T18:03:56.085Z",
    };
    expect(isCurrentTargetOverride(old)).toBe(false);
    expect(isCurrentTargetOverride({ ...old, updatedAt: DECEMBER_WORKBOOK_PUBLISHED_AT })).toBe(
      true,
    );
    expect(isCurrentTargetOverride({ ...old, month: "2026-11" })).toBe(true);
  });
});
