import assert from "node:assert/strict";
import {
  TARGET_UNIT_LAYOUT,
  buildTargetUnitRollup,
  targetUnitRollupFromAgents,
} from "../src/lib/target-units.ts";

const targets = [
  ["238", 9000],
  ["338", 9000],
  ["482", 9000],
  ["503", 9000],
  ["606", 9000],
  ["346", 9000],
  ["630", 9000],
  ["602", 9000],
  ["635", 3000],
  ["632", 12000],
  ["558", 9000],
  ["631", 9000],
  ["457", 9000],
  ["619", 9000],
  ["378", 6000],
  ["292", 6000],
  ["235", 3000],
  ["597", 3000],
  ["335", 12000],
  ["319", 9000],
  ["sara.abdullah@engosoft.com", null],
].map(([employeeId, target], index) => ({
  key: `employee-${employeeId}`,
  employeeId,
  name: `Employee ${employeeId}`,
  target,
  paidRevenue: index === 0 ? 9000 : 0,
  orderRevenue: 0,
}));

const result = buildTargetUnitRollup(targets);

assert.equal(result.target, 162000, "grand target must match the approved September target");
assert.equal(result.units[0].target, 84000, "Bahaa unit target");
assert.equal(result.units[0].leaders[0].target, 63000, "Bahaa Ramadan team target");
assert.equal(result.units[0].leaders[1].target, 21000, "Ahmed Saeed team target");
assert.equal(result.units[1].target, 78000, "Asmaa unit target");
assert.equal(result.units[1].leaders[0].target, 60000, "Nader Aziz team target");
assert.equal(result.units[1].leaders[1].target, 18000, "Asmaa Fathy team target");
assert.deepEqual(result.standalone, [], "moved members are no longer standalone");
assert.equal(
  result.units[1].leaders[1].members.at(-1).employeeId,
  "sara.abdullah@engosoft.com",
  "Sara is shown inside Asmaa Fathy team",
);
assert.equal(result.units[1].leaders[1].members.at(-1).target, null, "Sara has no quota published");
assert.equal(result.unassigned.length, 0);
assert.equal(result.paidRevenue, 9000);
assert.equal(result.achievement, (9000 / 162000) * 100);

const newAsmaaIds = [
  "workbook:ahmed-salah-aboyazed",
  "workbook:abdelrahman-abdelhamid",
  "workbook:solaf-ali",
  "workbook:radwa-samah",
];
const withNewAsmaaMembers = buildTargetUnitRollup([
  ...targets,
  ...newAsmaaIds.map((employeeId) => ({
    key: `employee-${employeeId}`,
    employeeId,
    name: employeeId,
    target: 0,
    paidRevenue: 0,
    orderRevenue: 0,
  })),
]);
const asmaaMemberIds = withNewAsmaaMembers.units[1].leaders[1].members.map(
  (member) => member.employeeId,
);
for (const employeeId of newAsmaaIds)
  assert.ok(asmaaMemberIds.includes(employeeId), `${employeeId} is nested in Asmaa's team`);
assert.equal(withNewAsmaaMembers.unassigned.length, 0);
assert.equal(
  withNewAsmaaMembers.target,
  result.target,
  "zero-quota members do not change the target",
);

const withNewEmployee = buildTargetUnitRollup([
  ...targets,
  {
    key: "new",
    employeeId: "999",
    name: "New employee",
    target: 1000,
    paidRevenue: 0,
    orderRevenue: 0,
  },
]);
assert.equal(withNewEmployee.unassigned.length, 1, "new published targets must not disappear");
assert.equal(withNewEmployee.target, 163000, "unassigned targets remain in the grand total");

console.log("target unit rollup tests passed");

// /api/teams returns the same rollup as the screen: one function, built from the agent rows.
{
  // The API sends each person's published team leader and supervisor by name.
  const LEADER = {
    "bahaa-ramadan": "Bahaa Ramadan",
    "ahmed-saeed": "Ahmed Saeed",
    "nader-aziz": "Nader Aziz",
    "asmaa-fathy": "Asmaa Fathy",
  };
  const placement = new Map(
    TARGET_UNIT_LAYOUT.flatMap((unit) =>
      unit.leaders.flatMap((leader) =>
        leader.employeeIds.map((id) => [
          id,
          {
            teamLeader: LEADER[leader.key],
            supervisor: unit.key === "bahaa" ? "Bahaa Ramadan" : "Asmaa Fathy",
          },
        ]),
      ),
    ),
  );
  const placed = targets.map((member) => ({
    ...member,
    ...(placement.get(member.employeeId) ?? { teamLeader: "", supervisor: "" }),
  }));
  const agents = placed.map((member) => ({
    key: member.key,
    displayName: member.name,
    paidRevenue: member.paidRevenue,
    orderRevenue: member.orderRevenue,
    target: {
      employeeId: member.employeeId,
      target: member.target,
      teamLeader: member.teamLeader,
      supervisor: member.supervisor,
    },
  }));
  // Someone selling with no published quota and no unit is not part of the board.
  agents.push({
    key: "walk-in",
    displayName: "Walk-in seller",
    paidRevenue: 500,
    orderRevenue: 500,
    target: { employeeId: "999999", target: null, teamLeader: "", supervisor: "" },
  });
  agents.push({
    key: "no-target-row",
    displayName: "No target row",
    paidRevenue: 700,
    orderRevenue: 700,
    target: null,
  });
  const fromAgents = targetUnitRollupFromAgents(agents);
  const direct = buildTargetUnitRollup(
    placed.filter((member) => member.target !== null || member.teamLeader !== ""),
  );
  assert.equal(fromAgents.target, 162000, "same grand target from the API rows");
  assert.equal(
    fromAgents.units[0].leaders[0].target,
    63000,
    "Bahaa Ramadan team target, from the API rows",
  );
  assert.deepEqual(
    fromAgents.units.map((unit) =>
      unit.leaders.map((leader) => [leader.key, leader.target, leader.paidRevenue]),
    ),
    direct.units.map((unit) =>
      unit.leaders.map((leader) => [leader.key, leader.target, leader.paidRevenue]),
    ),
    "every team identical to the screen's rollup",
  );
  assert.equal(fromAgents.units[0].leaders[0].paidRevenue, 9000, "team collection");
  assert.equal(fromAgents.paidRevenue, direct.paidRevenue, "same company collection");
  assert.ok(
    !JSON.stringify(fromAgents).includes("Walk-in seller"),
    "untargeted sellers outside the units stay off the board",
  );

  // A leader's approved personal sales count once, in their team, under the contribution's numbers.
  const withContribution = targetUnitRollupFromAgents([
    ...agents.slice(0, 3),
    {
      key: "leader",
      displayName: "Team leader",
      paidRevenue: 100,
      orderRevenue: 100,
      target: {
        employeeId: "leader-1",
        target: null,
        teamLeader: "Bahaa Ramadan",
        supervisor: "Bahaa Ramadan",
        teamContribution: {
          month: "2026-12",
          teamLeader: "Bahaa Ramadan",
          supervisor: "Bahaa Ramadan",
          paidRevenue: 2500,
          orderRevenue: 2500,
        },
      },
    },
  ]);
  const leaderRow = withContribution.units
    .flatMap((unit) => unit.leaders)
    .flatMap((leader) => leader.members)
    .find((member) => member.key === "leader");
  assert.ok(leaderRow, "the leader's personal sales are on the board");
  assert.equal(
    leaderRow.paidRevenue,
    2500,
    "counted at the approved contribution, not the raw row",
  );
  assert.equal(leaderRow.leaderPersonalSales, true);

  // A published quota with no activity stays visible (roster), with zero collected.
  const withRoster = targetUnitRollupFromAgents(agents.slice(1), [
    {
      employeeId: "238",
      name: "Employee 238",
      teamLeader: "Bahaa Ramadan",
      supervisor: "Bahaa Ramadan",
      target: 9000,
    },
  ]);
  assert.equal(withRoster.target, 162000, "roster-only quota kept");
  assert.equal(withRoster.paidRevenue, 0);
}

console.log("target units: API rollup matches the screen");
