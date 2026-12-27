import { describe, expect, it } from "vitest";
import {
  decemberChatwootTargetOwner,
  decemberOdooTargetOwner,
  decemberYeastarTargetOwner,
  isDecemberTargetWindow,
} from "@/lib/december-target-identity";
import { targetIndexForMonth } from "@/lib/sales-targets";
import { normalizePersonName } from "@/lib/person-name";

describe("verified December target account identities", () => {
  const { byName } = targetIndexForMonth("2026-12");
  const target = (name: string | undefined) => byName.get(normalizePersonName(name ?? ""));

  it("keeps the reused Odoo name separate from Dalia's Chatwoot account", () => {
    expect(target(decemberOdooTargetOwner("Dalia Mohamed"))).toMatchObject({
      employeeId: "292",
      target: 4000,
      teamLeader: "Asmaa Fathy - Resale",
    });
    expect(target(decemberChatwootTargetOwner("dalia.mohamed@engosoft.com"))).toMatchObject({
      employeeId: "558",
      target: 8000,
      teamLeader: "Nader Aziz",
    });
  });

  it("matches the other verified aliases to their existing quotas and teams", () => {
    expect(decemberOdooTargetOwner("Hazem Talat")).toBe("Hazem Talaat");
    expect(target(decemberChatwootTargetOwner("hazem.taalat@engosoft.com"))).toMatchObject({
      employeeId: "619",
      target: 8000,
      teamLeader: "Nader Aziz",
    });
    expect(target(decemberChatwootTargetOwner("eslam.khaled@engosoft.com"))).toMatchObject({
      employeeId: "606",
      target: 8000,
      teamLeader: "Bahaa Ramadan",
    });
    expect(target(decemberChatwootTargetOwner("Solaf.Ali@engosoft.com"))).toMatchObject({
      employeeId: "workbook:solaf-ali",
      target: 2666,
      teamLeader: "Asmaa Fathy - Resale",
    });
    expect(decemberChatwootTargetOwner("eslam.khaled@example.com")).toBeUndefined();
    expect(decemberOdooTargetOwner("Dalia Mohamed Abdelfattah Ibrahim")).toBe(
      "Dalia Mohamed Abdelfattah Ibrahim",
    );
  });

  it("routes the verified Yeastar extension to Dalia rather than the reused Odoo alias", () => {
    expect(target(decemberYeastarTargetOwner("3053", "Dalia Mohamed"))).toMatchObject({
      employeeId: "558",
      target: 8000,
    });
    expect(decemberYeastarTargetOwner("3054", "Dalia Mohamed")).toBeUndefined();
    expect(decemberYeastarTargetOwner("3053", "Ahmed Shaaban")).toBeUndefined();
  });

  it("does not reinterpret earlier, later or mixed-period account names", () => {
    expect(isDecemberTargetWindow("2026-12-01", "2026-12-27")).toBe(true);
    expect(isDecemberTargetWindow("2026-11-01", "2026-12-27")).toBe(false);
    expect(isDecemberTargetWindow("2027-01-01", "2027-01-15")).toBe(false);
  });
});
