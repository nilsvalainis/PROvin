/**
 * Dīlera datu pārbaudes servera PDF HTML: tā pati dīlera-only atskaite kā klienta pasūtījumā
 * (`buildClientReportDocumentHtml`, `pdfReportKind: "dealer"`). Šablons «Dzintarzeme Auto» -
 * DZA logo galvenē (PROVIN nedrīkst būt DZA materiālos); «Cits» - standarta galvene.
 */
import { provinEmailSubject } from "@/lib/email/email-subject";
import { emptyCsddFields } from "@/lib/admin-source-blocks";
import { buildClientReportDocumentHtml, type ClientReportPayload } from "@/lib/client-report-html";
import { DEALER_ONLY_PDF_VISIBILITY } from "@/lib/pdf-visibility";
import { buildProvinDilerisPdfFilename } from "@/lib/audit-report-pdf-filename";
import { dealerCheckAutoRecords, dealerCheckOneautoBlock } from "@/lib/dealer-check-delivery";
import type { DealerCheckRecord, DealerCheckTemplateId } from "@/lib/dealer-check";

export function buildDealerCheckReportPayload(record: DealerCheckRecord): ClientReportPayload {
  const csddForm = emptyCsddFields();
  csddForm.makeModel = [record.vehicle.make, record.vehicle.model].filter(Boolean).join(" ");
  return {
    sessionId: record.id,
    isDemo: false,
    vin: record.vin || null,
    created: Math.floor(Date.parse(record.createdAt || record.fetchedAt || "") / 1000) || Math.floor(Date.now() / 1000),
    amountTotal: null,
    currency: "eur",
    paymentStatus: "paid",
    listingUrl: null,
    customerEmail: null,
    customerPhone: null,
    customerName: null,
    contactMethod: null,
    notes: null,
    csdd: "",
    csddForm,
    ltab: "",
    tirgus: "",
    citi: "",
    iriss: "",
    apskatesPlāns: "",
    tehniskoRiskuAnalize: "",
    cenasAtbilstiba: "",
    autoRecordsBlock: dealerCheckAutoRecords(record),
    oneautoBlock: dealerCheckOneautoBlock(record),
    ccVinBlock: null,
    asvBlock: null,
    citiAvoti: null,
    listingAnalysis: null,
    pdfVisibility: DEALER_ONLY_PDF_VISIBILITY,
    pdfReportKind: "dealer",
    checkoutLine: "dealer",
    pdfBannerInclude: {},
    manualBanners: [],
    internalComment: "",
    mileageComment: "",
    incidentPhotoGroups: [],
    incidentPhotos: [],
    dealerMajorWorkOverrides: record.dealerMajorWorkOverrides ?? [],
  };
}

/**
 * Šablons «Dzintarzeme Auto»: PROVIN zīmols nedrīkst būt DZA materiālos. DZA logo galvenē un kājenē,
 * lapas galvenes teksts bez PROVIN.LV, PROVIN atruna/konfidencialitāte izņemta.
 */
export function applyDealerCheckBrandHeader(
  html: string,
  template: DealerCheckTemplateId,
  dzaLogoDataUrl: string,
): string {
  if (template !== "dzintarzeme") return html;
  const logoOk = dzaLogoDataUrl.startsWith("data:image/") && !/["<>\s]/.test(dzaLogoDataUrl);
  const img = (cls: string) =>
    logoOk
      ? `<img class="${cls}" src="${dzaLogoDataUrl}" alt="Dzintarzeme Auto" style="width:170px;height:auto">`
      : `<p class="${cls}" style="font:800 18px Inter,sans-serif;margin:0">Dzintarzeme Auto</p>`;
  return html
    .replace(/<svg class="(pdf-v1-logo[^"]*)"[^>]*aria-label="PROVIN(?:\.LV)?"[\s\S]*?<\/svg>/g, (_m, cls: string) => img(cls))
    .replace(/<div class="pdf-doc-footer__legal">[\s\S]*?<\/div>\s*<\/div>\s*(?=<\/footer>)/g, "")
    .replace(/content:"PROVIN(?:\.LV)? · /g, 'content:"DZINTARZEME AUTO · ')
    .replace(/PROVIN datubāzēs/g, "datubāzēs")
    .replace(/PROVIN\.LV|PROVIN/g, "Dzintarzeme Auto");
}

export function buildDealerCheckReportHtml(
  record: DealerCheckRecord,
  opts: { dzaLogoDataUrl?: string; now?: Date } = {},
): string {
  const dateFmt = new Intl.DateTimeFormat("lv-LV", {
    timeZone: "Europe/Riga",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const html = buildClientReportDocumentHtml({
    payload: buildDealerCheckReportPayload(record),
    portfolio: [],
    pdfInsights: [],
    dateFmt,
    formatBytes: (n) => `${Math.round(n / 1024)} KB`,
    lang: "lv",
  });
  return applyDealerCheckBrandHeader(html, record.template, opts.dzaLogoDataUrl ?? "");
}

export function dealerCheckReportFilename(record: DealerCheckRecord): string {
  const base = buildProvinDilerisPdfFilename(record.vin);
  return record.template === "dzintarzeme" ? base.replace(/\.pdf$/i, "_DZA.pdf") : base;
}

/** DZA e-pasta paraksts un sūtītāja vārds (Nils 19.11: DZA e-pastā nekur nav PROVIN). */
export const DEALER_CHECK_DZA_SIGNATURE = "Ar cieņu,\nNils Valainis";
export const DEALER_CHECK_DZA_FROM_NAME = "Nils Valainis";

type DealerCheckEmailLang = "lv" | "en" | "ru" | "de";

const DEALER_CHECK_EMAIL_COPY: Record<
  DealerCheckEmailLang,
  { subject: string; hello: string; attached: (label: string) => string; regards: string }
> = {
  lv: {
    subject: "Oficiālā dīlera dati",
    hello: "Labdien!",
    attached: (l) => `Pielikumā oficiālā dīlera servisa dati${l ? ` (${l})` : ""}.`,
    regards: "Ar cieņu",
  },
  en: {
    subject: "Official dealer data",
    hello: "Hello!",
    attached: (l) => `Please find attached the official dealer service data${l ? ` (${l})` : ""}.`,
    regards: "Best regards",
  },
  ru: {
    subject: "Данные официального дилера",
    hello: "Здравствуйте!",
    attached: (l) => `Во вложении данные сервиса официального дилера${l ? ` (${l})` : ""}.`,
    regards: "С уважением",
  },
  de: {
    subject: "Offizielle Händlerdaten",
    hello: "Guten Tag!",
    attached: (l) => `Im Anhang finden Sie die offiziellen Servicedaten des Vertragshändlers${l ? ` (${l})` : ""}.`,
    regards: "Mit freundlichen Grüßen",
  },
};

export const DEALER_CHECK_EMAIL_LANGS: readonly DealerCheckEmailLang[] = ["lv", "en", "ru", "de"];

/**
 * E-pasta noklusējuma teksts (rediģējams pirms sūtīšanas) klienta valodā (Nils 26.11).
 * OEM PDF saturs paliek oriģinālā - tulko tikai e-pasta tekstu.
 */
export function dealerCheckEmailDefaults(
  record: DealerCheckRecord,
  lang: DealerCheckEmailLang = "lv",
): { subject: string; text: string } {
  const c = DEALER_CHECK_EMAIL_COPY[lang] ?? DEALER_CHECK_EMAIL_COPY.lv;
  const car = [record.vehicle.make, record.vehicle.model].filter(Boolean).join(" ");
  const label = [car, record.vin].filter(Boolean).join(" · ");
  const dza = record.template === "dzintarzeme";
  return {
    // «Dzintarzeme Auto» e-pastā PROVIN zīmola nav; pārējie - vienotais formāts.
    subject: dza ? `${c.subject} - ${label || "auto"}` : provinEmailSubject(c.subject, { product: car, vin: record.vin }),
    text: [c.hello, "", c.attached(label), "", dza ? `${c.regards},\n${DEALER_CHECK_DZA_FROM_NAME}` : c.regards].join("\n"),
  };
}

/** Visas valodas uzreiz - UI pārslēdz bez servera izsaukuma. */
export function dealerCheckEmailDefaultsByLang(record: DealerCheckRecord): Record<DealerCheckEmailLang, { subject: string; text: string }> {
  return Object.fromEntries(DEALER_CHECK_EMAIL_LANGS.map((l) => [l, dealerCheckEmailDefaults(record, l)])) as Record<
    DealerCheckEmailLang,
    { subject: string; text: string }
  >;
}

/** Vai teksts satur PROVIN zīmolu (DZA e-pastā aizliegts). */
export function dealerCheckMentionsProvin(text: string): boolean {
  return /provin/i.test(text);
}

function escapeEmailHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** DZA e-pasta HTML: tikai admina teksts, bez PROVIN veidnes, galvenes un kājenes. */
export function dealerCheckDzaEmailHtml(text: string, lang: DealerCheckEmailLang = "lv"): string {
  const body = text
    .trim()
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px">${escapeEmailHtml(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"></head><body style="margin:0;padding:24px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#111">${body}</body></html>`;
}
