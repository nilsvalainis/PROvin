/**
 * Dīlera dati «Sūtīt klientam» logs: teksts no šablonu reģistra (labojams adminā «Šabloni»).
 * Tīra loģika - der klienta komponentei un testiem.
 */
import type { ClientReportLang } from "@/lib/client-report-i18n";
import { applyB2bSignature } from "@/lib/messages/localized-templates";
import { renderTemplateById } from "@/lib/messages/render-template-id";
import { GOOGLE_REVIEW_URL } from "@/lib/messages/shared-blocks";
import { reportReadyVinVar } from "@/lib/messages/template-vars";
import type { MessageTemplatesDoc } from "@/lib/messages/types";
import { formatEurFromCents } from "@/lib/order-upsell";
import { withDealerSignalsEmailLine, withDealerSignalsMessageBlock } from "@/lib/dealer-signals";
import { dealerFewRecordsLineNeeded, withDealerFewRecordsEmailLine } from "@/lib/dealer-data-source-note";
import { dealerReadyOfferForPurpose, type ReportPurpose } from "@/lib/report-purpose";

export type DealerSendChannel = "email" | "whatsapp";
export type DealerSendSituation = "ready" | "no_data" | "cancelled";

export const DEALER_SEND_AUDITS_URL = "https://www.provin.lv/lv?plan=audits";

export const DEALER_SEND_SITUATION_LV: Record<DealerSendSituation, string> = {
  ready: "Dati gatavi",
  no_data: "Datu nav (atmaksa)",
  cancelled: "Atcelts",
};

export const DEALER_SEND_CHANNEL_LV: Record<DealerSendChannel, string> = {
  email: "E-pasts",
  whatsapp: "WhatsApp",
};

export type DealerSendOffer = {
  url: string;
  priorCents: number;
  chargeCents: number;
  targetCents: number;
};

export type DealerSendOptions = { offer: boolean; review: boolean };

/** Piedāvājums un atsauksmes lūgums ir neatkarīgi ķekši (Nila lēmums 22.11; 19.11 aizliegums atcelts). */
export function toggleDealerSendOption(
  current: DealerSendOptions,
  which: keyof DealerSendOptions,
  checked: boolean,
): DealerSendOptions {
  return { ...current, [which]: checked };
}

export function dealerSendTemplateId(channel: DealerSendChannel, situation: DealerSendSituation): string {
  const prefix = channel === "email" ? "email" : "wa";
  return `${prefix}.dealer_send.${situation}`;
}

export type DealerSendMessageInput = {
  channel: DealerSendChannel;
  situation: DealerSendSituation;
  b2b: boolean;
  vin?: string | null;
  /** Atgrieztā summa centos (no_data / cancelled). */
  refundCents?: number | null;
  /** Tikai «Dati gatavi»: piedāvājuma saite un cenas. */
  offer?: DealerSendOffer | null;
  /** Tikai «Dati gatavi»: Google atsauksmes lūgums (var kopā ar piedāvājumu - tad pēc piedāvājuma bloka). */
  review?: boolean;
  doc?: MessageTemplatesDoc | null;
  /** Klienta (PDF) valoda; noklusējums LV. */
  lang?: ClientReportLang | null;
  /** PDF ieslēgta sadaļa «Signāli ārpus dīlera datiem» -> viena nemainīga e-pasta rinda (tikai «Dati gatavi»). */
  signalsLine?: boolean;
  /**
   * Tikai «Datu nav (atmaksa)»: signālu bloks (`dealerSignalsMessageBlock`) - dīlera datu nav, PDF nesūta,
   * tāpēc signāli ir pašā ziņā (Nils 28.11).
   */
  signalsBlock?: string | null;
  /**
   * Tikai «Datu nav (atmaksa)»: auto jauns iegādāts Latvijā (CSDD, `isDealerNewInLatvia`) - ziņā īss teikums,
   * ka vietējo dīleru ieraksti datubāzē nav pieejami (Nils 02.12).
   */
  newInLatvia?: boolean;
  /**
   * Tikai «Dati gatavi» e-pastā: dīlera ierakstu skaits. 1-3 -> viens teikums, ka maz ierakstu parasti nozīmē
   * neatkarīgu servisu (Nils 02.12, «A»). Bez saitēm un piedāvājuma.
   */
  recordsCount?: number | null;
  /**
   * Oficiālā dīlera «Atskaites mērķis». `own_car` noņem AUDITS piedāvājumu.
   * Nav lauka - piedāvājums paliek, ja `offer` ir padots (veci pasūtījumi).
   */
  reportPurpose?: ReportPurpose | null;
};

function tidy(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function buildDealerSendVars(input: DealerSendMessageInput): Record<string, string> {
  const ready = input.situation === "ready";
  const offer = dealerReadyOfferForPurpose(input.reportPurpose, ready && input.offer ? input.offer : null);
  const refund = input.refundCents != null && input.refundCents > 0 ? formatEurFromCents(input.refundCents) : "";
  return {
    vin: reportReadyVinVar(input.vin),
    zimols: input.b2b ? "PROVIN" : "PROVIN.LV",
    summa: refund,
    karte: input.b2b ? "" : "1",
    atlikums: input.b2b ? "1" : "",
    audits_saite: DEALER_SEND_AUDITS_URL,
    jau_samaksats: offer ? formatEurFromCents(offer.priorCents) : "",
    piemaksa: offer ? formatEurFromCents(offer.chargeCents) : "",
    kopa: offer ? formatEurFromCents(offer.targetCents) : "",
    maksajuma_saite: offer?.url ?? "",
    atsauksmes_saite: ready && input.review ? GOOGLE_REVIEW_URL : "",
    jauns_lv: input.situation === "no_data" && input.newInLatvia === true ? "1" : "",
  };
}

export function buildDealerSendMessage(input: DealerSendMessageInput): { subject?: string; text: string } {
  const id = dealerSendTemplateId(input.channel, input.situation);
  const rendered = renderTemplateById(id, buildDealerSendVars(input), input.doc, { lang: input.lang });
  const base = tidy(rendered?.text ?? "");
  const raw =
    input.signalsLine === true && input.channel === "email" && input.situation === "ready"
      ? withDealerSignalsEmailLine(base, input.lang ?? "lv")
      : input.situation === "no_data" && input.signalsBlock
        ? withDealerSignalsMessageBlock(base, input.signalsBlock)
        : base;
  const withFew =
    input.channel === "email" && input.situation === "ready" && dealerFewRecordsLineNeeded(input.recordsCount)
      ? withDealerFewRecordsEmailLine(raw, input.lang ?? "lv")
      : raw;
  // B2B paraksts tikai «PROVIN» (Nils 25.11) - arī, ja admina pārrakstā palicis «Nils».
  const text = input.b2b ? applyB2bSignature(withFew) : withFew;
  const subject = input.channel === "email" ? rendered?.subject?.trim() : undefined;
  return subject ? { subject, text } : { text };
}

/** wa.me saite ar tekstu (tālrunis tikai cipari). Bez tālruņa - izvēle WhatsApp pusē. */
export function dealerSendWhatsappUrl(phoneDigits: string | null | undefined, text: string): string {
  const digits = (phoneDigits ?? "").replace(/\D/g, "");
  const q = `text=${encodeURIComponent(text)}`;
  return digits ? `https://wa.me/${digits}?${q}` : `https://wa.me/?${q}`;
}
