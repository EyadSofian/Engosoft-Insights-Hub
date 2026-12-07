import type { AccountingRow } from "./types";

/** Products that should not contribute to Sales revenue or quota achievement. */
export const SALES_REVENUE_EXCLUDED_PRODUCT_IDS = new Set(["246"]);

const normalizeProductName = (value: string | undefined) =>
  (value ?? "").trim().toLocaleLowerCase("en");
const excludedProductNames = new Set([
  "professional certificate registration",
  "cfm - professional certificate registration",
]);

export function isExcludedFromSalesRevenue(
  row: Pick<AccountingRow, "odooProductId" | "product">,
): boolean {
  const productId = (row.odooProductId ?? "").trim();
  const productName = normalizeProductName(row.product);
  // The paid-invoice export often omits __odoo_product_id and instead embeds
  // the Odoo product code in the display name: "[246] CFM - ...".
  const displayedProductId = /^\[(\d+)\](?:\s|$)/.exec(productName)?.[1] ?? "";
  const unprefixedName = productName.replace(/^\[\d+\]\s*/, "");
  return (
    SALES_REVENUE_EXCLUDED_PRODUCT_IDS.has(productId) ||
    SALES_REVENUE_EXCLUDED_PRODUCT_IDS.has(displayedProductId) ||
    excludedProductNames.has(unprefixedName)
  );
}

/** Exact Odoo internal references, not database record IDs. */
export const DASHBOARD_SALES_EXCLUDED_PRODUCT_CODES = ["1047", "1073"] as const;
const excludedProductCodes = new Set<string>(DASHBOARD_SALES_EXCLUDED_PRODUCT_CODES);

/** Exclude these products from dashboard sales populations, not from Odoo. */
export function isExcludedFromDashboardProduct(row: {
  product?: string;
  productCode?: string;
}): boolean {
  const code = (row.productCode ?? "").trim();
  if (code) return excludedProductCodes.has(code);
  const displayedCode = /^\[\s*([^\]]+)\s*\]/.exec((row.product ?? "").trim())?.[1]?.trim() ?? "";
  return excludedProductCodes.has(displayedCode);
}
