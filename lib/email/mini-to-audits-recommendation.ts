/**
 * MINI → AUDITS ieteikuma e-pasta melnraksts (Nils apstiprinātais teksts).
 * Tīri stringi: der arī klienta komponentei, bez server-only.
 */
import {
  MINI_TO_AUDITS_APPROVED_TEXT,
  MINI_TO_AUDITS_CAR_PLACEHOLDER,
  MINI_TO_AUDITS_NAME_PLACEHOLDER,
  MINI_TO_AUDITS_PAYMENT_LINK_PLACEHOLDER,
  MINI_TO_AUDITS_SIGN_OFF_PLACEHOLDER,
  miniToAuditsApprovedText,
} from "@/lib/email/mini-to-audits-approved-text";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import { clientMessageSignOff } from "@/lib/email/report-ready-copy";
import { renderTemplateById } from "@/lib/messages/render-template-id";
import { MINI_TO_AUDITS_MESSAGE_TEMPLATE_ID } from "@/lib/messages/template-aliases";
import { miniToAuditsSubject, miniToAuditsVarsFromDraftInput, reportReadyVinVar } from "@/lib/messages/template-vars";
import type { MessageTemplatesDoc } from "@/lib/messages/types";

export const MINI_TO_AUDITS_RECOMMENDATION_LABEL = "MINI → AUDITS ieteikums";

export {
  MINI_TO_AUDITS_APPROVED_TEXT,
  MINI_TO_AUDITS_CAR_PLACEHOLDER,
  MINI_TO_AUDITS_NAME_PLACEHOLDER,
  MINI_TO_AUDITS_PAYMENT_LINK_PLACEHOLDER,
};

export type MiniToAuditsRecommendationInput = {
  lang?: ClientReportLang;
  customerName?: string | null;
  vin?: string | null;
  /** Marka/modelis, ja zināms (piem. no CSDD). */
  car?: string | null;
  paymentUrl?: string | null;
  miniPrice?: string;
  auditsPrice?: string;
  differencePrice: string;
  dealerAddonPrice?: string;
};

export type MiniToAuditsRecommendationDraft = {
  subject: string;
  emailText: string;
  whatsappText: string;
};

/** Vokatīvs no vārda (pirmais tokens). Jānis → Jāni, Anna paliek Anna. */
export function latvianVocativeFirstName(fullName?: string | null): string {
  const first = (fullName ?? "").trim().split(/\s+/)[0] ?? "";
  if (!first) return "";
  if (/us$/i.test(first)) {
    return `${first.slice(0, -2)}${first.endsWith("US") ? "U" : "u"}`;
  }
  if (/is$/i.test(first) || /[sš]$/i.test(first)) {
    return first.slice(0, -1);
  }
  return first;
}

export function miniToAuditsGreeting(customerName?: string | null): string {
  const vocative = latvianVocativeFirstName(customerName);
  return `Labdien, ${vocative || MINI_TO_AUDITS_NAME_PLACEHOLDER}!`;
}

function amountWithoutEuro(price: string): string {
  return price.replace(/\s*€\s*$/u, "").trim();
}

/**
 * Prefillēts klienta e-pasts: Nilsa apstiprinātais MINI → AUDITS ieteikums.
 */
export function buildMiniToAuditsRecommendationDraft(
  opts: MiniToAuditsRecommendationInput,
  templatesDoc?: MessageTemplatesDoc | null,
): MiniToAuditsRecommendationDraft {
  const lang = opts.lang ?? "lv";
  const vars = miniToAuditsVarsFromDraftInput({
    customerName: opts.customerName,
    vin: opts.vin,
    car: opts.car,
    paymentUrl: opts.paymentUrl,
    differencePrice: opts.differencePrice,
  });
  const emailRendered = renderTemplateById(MINI_TO_AUDITS_MESSAGE_TEMPLATE_ID, vars, templatesDoc, { lang });
  const waRendered = renderTemplateById(MINI_TO_AUDITS_MESSAGE_TEMPLATE_ID, vars, templatesDoc, { lang });
  if (emailRendered?.subject && emailRendered.text && waRendered?.text) {
    return { subject: emailRendered.subject, emailText: emailRendered.text, whatsappText: waRendered.text };
  }

  const vards = latvianVocativeFirstName(opts.customerName) || MINI_TO_AUDITS_NAME_PLACEHOLDER;
  const auto = (opts.car ?? "").trim().replace(/\s+/g, " ") || MINI_TO_AUDITS_CAR_PLACEHOLDER;
  const pay = (opts.paymentUrl ?? "").trim() || MINI_TO_AUDITS_PAYMENT_LINK_PLACEHOLDER;
  const starpiba = amountWithoutEuro(opts.differencePrice);
  const vin = reportReadyVinVar(opts.vin);
  const signOff = lang === "lv" ? clientMessageSignOff("lv") : clientMessageSignOff(lang);
  const text = miniToAuditsApprovedText(lang)
    .replaceAll("({auto})", `({auto}${vin ? `, VIN ${vin}` : ""})`)
    .replaceAll("{vards}", vards)
    .replaceAll("{auto}", auto)
    .replaceAll("{starpiba}", starpiba)
    .replaceAll("{maksajuma_saite}", pay)
    .replaceAll(MINI_TO_AUDITS_SIGN_OFF_PLACEHOLDER, signOff);
  const carForSubject = (opts.car ?? "").trim().replace(/\s+/g, " ");
  const subject = miniToAuditsSubject(carForSubject, opts.vin);

  return {
    subject,
    emailText: text,
    whatsappText: text,
  };
}
