import { publicAuditsPlanCtaUrl } from "@/lib/public-audits-cta-url";
import { getClientReportLegalFooterBlocks } from "@/lib/report-pdf-standards";

/** Kanoniskā AUDITS CTA (www + `/{locale}?plan=audits`). */
export const DEALER_NO_DATA_AUDIT_CTA_URL = publicAuditsPlanCtaUrl();

export const GOOGLE_REVIEW_URL = "https://g.page/r/CamRaT51IPQ_EBM/review";
export const CLIENT_MESSAGE_SIGN_OFF_LINES = ["Ar cieņu,", "PROVIN.LV"] as const;

export const BLOCK_SIGN_OFF_ID = "block.sign_off";
export const BLOCK_GOOGLE_REVIEW_ID = "block.google_review";
export const BLOCK_AUDITS_CTA_ID = "block.audits_cta";
export const BLOCK_REFUND_NOTE_ID = "block.refund_bank_note";
export const BLOCK_EMAIL_FOOTER_ID = "block.email_footer_plain";

export function defaultSignOffBlock(): string {
  return CLIENT_MESSAGE_SIGN_OFF_LINES.join("\n");
}

export function defaultGoogleReviewBlock(): string {
  return `Ja mūsu darbs Jums noderēja, būsim pateicīgi par īsu atsauksmi Google: ${GOOGLE_REVIEW_URL}`;
}

export function defaultAuditsCtaBlock(): string {
  return [
    "Ja auto vēl tikai plānojat pirkt, iesakām PROVIN AUDITU: padziļinātu vēstures pārbaudi ar nobraukuma, bojājumu un risku analīzi.",
    "",
    `Pasūtīt: ${publicAuditsPlanCtaUrl()}`,
  ].join("\n");
}

export function defaultRefundBankNote(): string {
  return "Nauda kontā parasti ir redzama 1-7 dienu laikā (atkarībā no bankas), bieži jau tajā pašā dienā.";
}

export function defaultEmailFooterPlain(): string {
  const b = getClientReportLegalFooterBlocks();
  return [
    "Šis e-pasts nosūtīts automātiski.",
    b.disclaimer,
    b.gdprLine,
  ].join("\n");
}

/** Paraugs priekšskatījumam. */
export const SHARED_BLOCK_SAMPLES: Record<string, string> = {
  paraksts: defaultSignOffBlock(),
  google_atsauksme: defaultGoogleReviewBlock(),
  audits_cta: defaultAuditsCtaBlock(),
  refund_piezime: defaultRefundBankNote(),
};

