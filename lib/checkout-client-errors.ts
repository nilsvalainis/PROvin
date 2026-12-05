/**
 * Kopīgi klienta apmaksas / Business link checkout kļūdu teksti (LV, identiski visur).
 * Avots: `client-link-i18n` (vienots ar `/s/[token]`).
 */
import type { ClientReportLang } from "@/lib/client-report-i18n";
import { clientLinkCopy } from "@/lib/client-link-i18n";

export type CheckoutClientFaultKey = "stripe_config" | "session_failed" | "network";

const LV = clientLinkCopy("lv");

/** LV Business link / partner lapas (bez tulkošanas slāņa). */
export const CHECKOUT_CLIENT_FAULT_LV: Record<CheckoutClientFaultKey, string> = {
  stripe_config: LV.errors.stripe_config,
  session_failed: LV.errors.session_failed,
  network: LV.errors.network,
};

export function checkoutClientFaultMessage(key: CheckoutClientFaultKey, lang: ClientReportLang = "lv"): string {
  return clientLinkCopy(lang).errors[key];
}