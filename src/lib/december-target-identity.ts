import { normalizePersonName } from "./person-name.ts";

const MONTH = "2026-12";

export function isDecemberTargetWindow(from?: string, to?: string): boolean {
  return from?.slice(0, 7) === MONTH && to?.slice(0, 7) === MONTH;
}

// Odoo HR links its account currently labelled “Dalia Mohamed” to Ahmed
// Shaaban, not to the separate Dalia employee. Use this only for Odoo facts
// in December. The same name from Chatwoot must be resolved independently.
const odooOwners = new Map([
  ["dalia mohamed", "Ahmed El-Shiekh"],
  ["hazem talat", "Hazem Talaat"],
]);

export function decemberOdooTargetOwner(name: string): string {
  return odooOwners.get(normalizePersonName(name)) ?? name;
}

// Verified against the Chatwoot account and the Odoo employee directory.
const chatwootOwners = new Map([
  ["dalia.mohamed@engosoft.com", "Dalia Mohamed Abdelfattah Ibrahim"],
  ["eslam.khaled@engosoft.com", "Eslam Khaled Abdelmonem"],
  ["hazem.taalat@engosoft.com", "Hazem Talaat"],
  ["solaf.ali@engosoft.com", "Solaf Ali Mostafa Kamal"],
]);

export function decemberChatwootTargetOwner(email?: string): string | undefined {
  return chatwootOwners.get(email?.trim().toLowerCase() ?? "");
}

const daliaPbxOwner = "Dalia Mohamed Abdelfattah Ibrahim";

// Yeastar's directory assigns extension 3053 to Dalia. Its short name must
// never resolve to the Odoo account with the same label.
export function decemberYeastarTargetOwner(extension: string, name: string): string | undefined {
  if (extension !== "3053") return undefined;
  const key = normalizePersonName(name);
  return key === "dalia mohamed" || key === normalizePersonName(daliaPbxOwner)
    ? daliaPbxOwner
    : undefined;
}
