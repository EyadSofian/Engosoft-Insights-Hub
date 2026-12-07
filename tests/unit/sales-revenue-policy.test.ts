import { describe, expect, it } from "vitest";
import {
  isExcludedFromDashboardProduct,
  isExcludedFromSalesRevenue,
} from "@/lib/sales-revenue-policy";

describe("Sales revenue exclusion policy", () => {
  it("recognizes Odoo product 246 and its exact product name", () => {
    expect(
      isExcludedFromSalesRevenue({
        odooProductId: "246",
        product: "Professional certificate registration",
      }),
    ).toBe(true);
    expect(
      isExcludedFromSalesRevenue({
        product: "  PROFESSIONAL CERTIFICATE REGISTRATION ",
      }),
    ).toBe(true);
    expect(
      isExcludedFromSalesRevenue({
        product: "[246] CFM - Professional Certificate Registration",
      }),
    ).toBe(true);
    expect(
      isExcludedFromSalesRevenue({
        product: "CFM - Professional Certificate Registration",
      }),
    ).toBe(true);
    expect(isExcludedFromSalesRevenue({ odooProductId: "247", product: "PMP" })).toBe(false);
    expect(isExcludedFromSalesRevenue({ product: "[192] Shipping KSA Certificates" })).toBe(false);
  });

  it("does not accidentally exclude other registration or certificate products", () => {
    expect(
      isExcludedFromSalesRevenue({ product: "[247] PMP - Professional Certificate Registration" }),
    ).toBe(false);
    expect(isExcludedFromSalesRevenue({ product: "[2460] CFM - Site Management" })).toBe(false);
  });
});

describe("Dashboard product exclusion", () => {
  it.each(["1047", "1073"])("removes exact product code %s from dashboard sales data", (code) => {
    expect(isExcludedFromDashboardProduct({ productCode: code, product: "Course" })).toBe(true);
    expect(isExcludedFromDashboardProduct({ product: `[${code}] Course` })).toBe(true);
    expect(isExcludedFromDashboardProduct({ productCode: ` ${code} ` })).toBe(true);
    expect(isExcludedFromDashboardProduct({ productCode: `${code}0` })).toBe(false);
    expect(isExcludedFromDashboardProduct({ product: `[${code}0] Course` })).toBe(false);
    expect(
      isExcludedFromDashboardProduct({ productCode: "CFM", product: `[${code}] Course` }),
    ).toBe(false);
    expect(isExcludedFromDashboardProduct({ product: `Course ${code}` })).toBe(false);
  });

  it("does not remove neighboring codes or unrelated revenue exclusions", () => {
    expect(isExcludedFromDashboardProduct({ productCode: "246" })).toBe(false);
    expect(
      isExcludedFromDashboardProduct({
        product: "[1074] PMP - Professional Certificate Registration",
      }),
    ).toBe(false);
  });
});
