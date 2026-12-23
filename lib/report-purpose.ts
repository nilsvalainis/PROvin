/**
 * Dīlera datu pasūtījuma jautājums «Kāpēc pārbaudi šo auto?» (Nils 23.12.2026).
 * Jautā mūsu lapā pirms Stripe, neobligāti. Stripe `metadata.report_purpose`, ne custom field (tur ir 3 lauku robeža).
 * Klienta teksti: `messages/<valoda>/order.json` -> `Order.dealerPurpose`.
 */
export const REPORT_PURPOSE_CHOICES = ["pre_purchase", "own_car"] as const;
export type ReportPurposeChoice = (typeof REPORT_PURPOSE_CHOICES)[number];

/** `not_given` - jautājums bija, klients neizvēlējās. Pasūtījumiem pirms jautājuma vērtības nav vispār. */
export type ReportPurpose = ReportPurposeChoice | "not_given";

export const REPORT_PURPOSE_METADATA_KEY = "report_purpose";

const ADMIN_LABEL_LV: Record<ReportPurpose, string> = {
  pre_purchase: "Pirms pirkuma",
  own_car: "Mans auto",
  not_given: "nav norādīts",
};

export function parseReportPurposeChoice(raw: unknown): ReportPurposeChoice | null {
  return REPORT_PURPOSE_CHOICES.find((v) => v === raw) ?? null;
}

export function parseReportPurpose(raw: unknown): ReportPurpose | null {
  return raw === "not_given" ? raw : parseReportPurposeChoice(raw);
}

/** Tikai dīlera datiem. Nederīga vai trūkstoša izvēle pasūtījumu neaptur. */
export function reportPurposeStripeMetadata(planId: string, raw: unknown): Record<string, string> {
  if (planId !== "dealer") return {};
  return { [REPORT_PURPOSE_METADATA_KEY]: parseReportPurposeChoice(raw) ?? "not_given" };
}

export function reportPurposeAdminLabel(purpose: ReportPurpose): string {
  return ADMIN_LABEL_LV[purpose];
}
