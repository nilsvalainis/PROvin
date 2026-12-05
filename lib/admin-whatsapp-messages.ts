/**
 * WhatsApp iepriekš aizpildītie teksti (pasūtījuma pogas un dīlera josla).
 * SELECT šablonu neaiztiekam; IRISS sadaļa ir citā failā.
 */
import {
  clientMessageSignOff,
  resolveReportReadyProductKind,
  type ReportReadyProductKind,
} from "@/lib/email/report-ready-copy";
import { resolveMessageSync } from "@/lib/messages/resolve-message";
import { buildWaReportReadyVars, reportReadyVinVar, waReportReadyTemplateId } from "@/lib/messages/template-vars";
import type { MessageTemplatesDoc } from "@/lib/messages/types";
import { DEALER_DATA_SOURCE_NOTE_SHORT } from "@/lib/dealer-data-source-note";
import { publicAuditsPlanCtaUrl } from "@/lib/public-audits-cta-url";

/** „ (VIN WDC…)” vai tukšs, ja VIN nav derīgs. */
function vinSuffix(vin?: string | null): string {
  const v = reportReadyVinVar(vin);
  return v ? ` (VIN ${v})` : "";
}

function amountLine(amountEur?: string | null): string {
  const a = (amountEur ?? "").trim();
  return a || "24,99 €";
}

function whatsappQuestionsLine(kind: ReportReadyProductKind): string {
  if (kind === "dealer") {
    return "Ja rodas jautājumi, rakstiet šeit vai uz info@provin.lv. Labprāt palīdzēsim.";
  }
  if (kind === "mini") {
    return "Ja rodas jautājumi, rakstiet šeit vai uz info@provin.lv. Labprāt palīdzēsim.";
  }
  return "Ja rodas jautājumi vai vajadzīga papildu konsultācija, rakstiet šeit vai uz info@provin.lv. Labprāt palīdzēsim.";
}

/** Gatavs ziņojums pēc e-pasta šablona (pielikumu sarakstu WA neiekļauj). */
export function whatsappPrefillReportReady(
  opts: { kind: ReportReadyProductKind; vin?: string | null },
  templatesDoc?: MessageTemplatesDoc | null,
): string {
  const vars = buildWaReportReadyVars(opts);
  const rendered = resolveMessageSync(waReportReadyTemplateId(opts.kind), vars, { doc: templatesDoc });
  if (rendered?.text) return rendered.text;

  const parts: string[] = ["Labdien!", ""];
  const v = vinSuffix(opts.vin);
  if (opts.kind === "dealer") {
    parts.push(`Jūsu pasūtītie oficiālā dīlera dati${v} ir gatavi.`, "", DEALER_DATA_SOURCE_NOTE_SHORT.lv);
  } else if (opts.kind === "mini") {
    parts.push(`Jūsu PROVIN MINI atskaite${v} ir gatava.`);
  } else {
    parts.push(`Jūsu PROVIN AUDITS atskaite${v} ir gatava.`);
  }
  parts.push("", whatsappQuestionsLine(opts.kind), "", clientMessageSignOff());
  return parts.join("\n");
}

export function whatsappPrefillForOrder(args: {
  checkoutLine?: string | null;
  amountTotalCents?: number | null;
  vin?: string | null;
}): string {
  const kind = resolveReportReadyProductKind(args);
  return whatsappPrefillReportReady({
    kind,
    vin: args.vin,
  });
}

export function whatsappPrefillSelectConsultation(templatesDoc?: MessageTemplatesDoc | null): string {
  const rendered = resolveMessageSync("wa.select_consultation", {}, { doc: templatesDoc });
  if (rendered?.text) return rendered.text;
  return `Sveiki!

Nosūtu Jums PROVIN SELECT stratēģisko konsultāciju. Papildu materiālus nosūtīju uz Jūsu e-pastu.

Svarīgi: ja e-pastu neredzat, pārbaudiet arī mapi „Spam” (surogātpasts).

Ja rodas jautājumi par ieteikumiem vai vajag palīdzību auto izvēlē, rakstiet šeit vai zvaniet. Labprāt palīdzēšu.

${clientMessageSignOff()}`;
}

/**
 * OEM / dīlera datos nav ierakstu, nauda atgriezta.
 * Noklusējums: A + soft CTA uz PROVIN AUDITS.
 */
export function whatsappPrefillDealerNoDataRefunded(
  vin?: string | null,
  amountEur?: string | null,
  templatesDoc?: MessageTemplatesDoc | null,
): string {
  const vars = {
    summa: amountLine(amountEur),
    vin: reportReadyVinVar(vin),
  };
  const rendered = resolveMessageSync("wa.dealer.no_data_refunded", vars, { doc: templatesDoc });
  if (rendered?.text) return rendered.text;

  const amount = amountLine(amountEur);
  return `Labdien!

Pārbaudījām Jūsu auto${vinSuffix(vin)}. Diemžēl oficiālā dīlera dati par to nav pieejami.

${DEALER_DATA_SOURCE_NOTE_SHORT.lv}

Maksājums (${amount}) ir atmaksāts pilnā apmērā uz karti, ar kuru veicāt apmaksu.

Nauda kontā parasti ir redzama 1-7 dienu laikā (atkarībā no bankas), bieži jau tajā pašā dienā.

Ja auto vēl tikai plānojat pirkt, iesakām PROVIN AUDITU: padziļinātu vēstures pārbaudi ar nobraukuma, bojājumu un risku analīzi.

Pasūtīt: ${publicAuditsPlanCtaUrl()}

Ja rodas jautājumi, rakstiet šeit vai uz info@provin.lv.

${clientMessageSignOff()}`;
}

/** Apmaksa atcelta vai atgriezta pēc klienta lūguma, pirms darbs uzsākts. */
export function whatsappPrefillDealerPaymentCancelled(vin?: string | null, templatesDoc?: MessageTemplatesDoc | null): string {
  const vars = { vin: reportReadyVinVar(vin) };
  const rendered = resolveMessageSync("wa.dealer.cancelled", vars, { doc: templatesDoc });
  if (rendered?.text) return rendered.text;

  return `Labdien!

Jūsu oficiālā dīlera datu pasūtījums${vinSuffix(vin)} ir atcelts, un maksājums ir atmaksāts pilnā apmērā.

Nauda kontā parasti ir redzama 1-7 dienu laikā (atkarībā no bankas), bieži jau tajā pašā dienā.

${DEALER_DATA_SOURCE_NOTE_SHORT.lv}

Ja vēlaties pasūtīt atkārtoti, rakstiet šeit.

${clientMessageSignOff()}`;
}
