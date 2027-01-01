/** Klienta saišu lapas (/s/, /b/, atskaite, piemaksa, izvēle): kontakti un «ko saņemsi» rindas no sākumlapas tekstiem. Tīrs modulis. */
import type { ClientLinkProduct } from "@/lib/client-link";
import { normalizeClientLinkLang } from "@/lib/client-link-i18n";
import { getHomeV6HeroCopy } from "@/lib/home-hero-v6-copy";
import {
  TP5_AUDITS_SAMPLE_REPORT_HREF,
  TP5_BUSINESS_SAMPLE_REPORT_HREF,
  TP5_DEALER_SAMPLE_REPORT_HREF,
} from "@/lib/test-pricing-5-ui-copy";

export const CLIENT_CONTACT_EMAIL = "info@provin.lv";
export const CLIENT_CONTACT_PHONE = "+371 29 502 039";
export const CLIENT_CONTACT_PHONE_HREF = "tel:+37129502039";

export type ClientProductPitch = {
  lead: string;
  /** Produkta rindas paraksts zem nosaukuma. */
  sub: string;
  points: string[];
  sampleHref: string;
  sampleLabel: string;
};

/**
 * Operatora brīvi ierakstītam produkta nosaukumam, kas nav audits, neko nesolām (null) - rāda tikai nosaukumu un cenu.
 */
export function clientProductPitch(
  product: ClientLinkProduct | "business" | undefined,
  productName: string,
  lang: unknown,
): ClientProductPitch | null {
  const h = getHomeV6HeroCopy(normalizeClientLinkLang(lang));
  if (product === "dealer") {
    return {
      lead: h.dealerLeadFirst,
      sub: h.options.dealer?.sub ?? "",
      points: [...h.dealerFeatures, h.guaranteeShort],
      sampleHref: TP5_DEALER_SAMPLE_REPORT_HREF,
      sampleLabel: h.samplePill,
    };
  }
  if (product === "business") {
    return { lead: "", sub: "", points: [], sampleHref: TP5_BUSINESS_SAMPLE_REPORT_HREF, sampleLabel: h.samplePill };
  }
  if (!/audit|аудит/i.test(productName)) return null;
  const { cards } = h.coverage;
  return {
    lead: h.leadFirst,
    sub: h.options.audits?.sub ?? "",
    points: [cards[1]?.title, cards[2]?.title, cards[5]?.title, h.promises.items[1]?.title].filter((x): x is string => Boolean(x)),
    sampleHref: TP5_AUDITS_SAMPLE_REPORT_HREF,
    sampleLabel: h.samplePill,
  };
}
