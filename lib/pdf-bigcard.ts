/**
 * Kopīgā PDF «lielā kartīte» CSDD stilā (Nils apstiprināja 18.12.2026): gaiši pelēcīgi zils gradients no augšas,
 * plāns rāmis, smalka līniju ikona augšējā labajā stūrī. Brīdinājumam tas pats gradients tonī:
 * oranžs #B45309 (bojājums līdz 1 000 €, OCTA nav spēkā u.c. «uzmanību»), bordo #8A1C1C (bojājums virs 1 000 €,
 * reāla odometra manipulācija) - rāmis 1,25 px un ikona tajā pašā tonī, etiķete melna; bordo kartītei etiķete
 * kā birka (melnbaltajai drukai). Bez apaļā «!», bez sānu joslas, teksts melns/pelēks.
 *
 * Visas lielās kartītes (Galvenā informācija, CSDD, nobraukums, īpašnieki, LTAB, tehniskie mērījumi, servisa
 * kopsavilkums, avotu «Ātrā pārbaude») ņem šo vienu klasi `.pdf-bigcard` + `--warn` / `--alert` / `--none`.
 */

export type PdfBigcardTone = "ok" | "warn" | "alert" | "none";

/** Brīdinājuma toņi (viena vieta). */
export const PDF_TONE_WARN = "#B45309";
export const PDF_TONE_WARN_BG = "#FBF4EC";
export const PDF_TONE_ALERT = "#8A1C1C";
export const PDF_TONE_ALERT_BG = "#F9F0EF";

/** Līniju ikonas (24×24, stroke) - kā apstiprinātajā maketā. */
const ICON_PATHS = {
  dmg: '<path d="M2.8 16V12.6l2.1-4.1c.3-.5.8-.8 1.3-.8h8.6c.5 0 .9.2 1.2.6l2.7 3.4 2 .6c.5.2.8.6.8 1.1V16"/><path d="M2.8 16h1.6M9.2 16h5.6M19.6 16h1.6"/><circle cx="6.8" cy="16.2" r="2"/><circle cx="17.2" cy="16.2" r="2"/><path d="M4.6 11.6h14"/><path d="M19.5 3.2l-.6 2.2M22 5.4l-2 .8M16.9 3.8l1 1.8"/>',
  odo: '<path d="M3.5 17.5a8.5 8.5 0 1 1 17 0"/><path d="M12 17.5l4.2-5.2"/><circle cx="12" cy="17.5" r="1.1"/><path d="M6.2 11.6l1.1.8M12 8.4v1.3M17.8 11.6l-1.1.8"/>',
  own: '<circle cx="12" cy="8.2" r="3.6"/><path d="M4.8 20.2c.9-3.7 3.7-5.7 7.2-5.7s6.3 2 7.2 5.7"/>',
  auc: '<path d="M12.6 4.2l6.2 6.2M10.4 6.4l6.2 6.2M11.5 5.3l-3.4 3.4 6.2 6.2 3.4-3.4"/><path d="M11.2 11.8L4 19"/><path d="M12.5 20.4h8"/>',
  svc: '<path d="M15.6 3.4a4.6 4.6 0 0 0-5.7 5.9L3.8 15.4a1.9 1.9 0 0 0 2.8 2.8l6.1-6.1a4.6 4.6 0 0 0 5.9-5.7l-2.8 2.8-2.3-.6-.6-2.3z"/>',
  reg: '<rect x="2.8" y="7" width="18.4" height="10" rx="1.8"/><path d="M6.6 7v10"/><path d="M9.8 12h7.6"/>',
  octa: '<path d="M12 3.2l7 2.9v5.6c0 4.2-2.9 7.6-7 9-4.1-1.4-7-4.8-7-9V6.1z"/><path d="M9.2 12l2 2 3.8-4"/>',
  cal: '<rect x="4" y="5.2" width="16" height="14.8" rx="2"/><path d="M4 10h16M8.2 3.2v3.6M15.8 3.2v3.6"/>',
  co2: '<path d="M4 15.5c0-2.6 2-4.6 4.5-4.6.4-2.6 2.6-4.4 5.2-4.4 2.9 0 5.3 2.4 5.3 5.3v.2c1.2.4 2 1.6 2 2.9 0 1.7-1.4 3.1-3.1 3.1H7.1C5.4 18 4 16.9 4 15.5z"/>',
  fuel: '<path d="M5 20V5.5C5 4.7 5.7 4 6.5 4h6c.8 0 1.5.7 1.5 1.5V20M3.5 20h12"/><path d="M7.5 8h4"/><path d="M14 10h2.2c.7 0 1.3.6 1.3 1.3v4.2a1.5 1.5 0 0 0 3 0V8.6L18 6"/>',
  eu: '<circle cx="12" cy="12" r="8.2"/><path d="M14.6 8.6a3.8 3.8 0 1 0 0 6.8M7.6 11h5.6M7.6 13h5.6"/>',
  pwr: '<path d="M13 3 5.5 13.2H11L10 21l7.5-10.2H12z"/>',
  tax: '<rect x="4" y="3.5" width="16" height="17" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  ban: '<circle cx="12" cy="12" r="8.2"/><path d="M6.3 6.3l11.4 11.4"/>',
  avg: '<path d="M4 18.5h16"/><path d="M5 15l4-4 3.5 2.5L19 7"/><path d="M15.5 7H19v3.5"/>',
  list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><path d="M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
  flag: '<path d="M5.5 21V4M5.5 4.5h11.5l-2.5 4 2.5 4H5.5"/>',
  recall: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4.5v4h4"/><path d="M12 8v4.5l3 1.8"/>',
  oil: '<path d="M12 3.5s-5.5 6.2-5.5 10a5.5 5.5 0 0 0 11 0c0-3.8-5.5-10-5.5-10z"/>',
  coin: '<circle cx="12" cy="12" r="8.2"/><path d="M14.5 9.5c-.5-.9-1.4-1.3-2.5-1.3-1.5 0-2.5.8-2.5 1.9 0 2.6 5 1.4 5 4 0 1.1-1 1.9-2.5 1.9-1.1 0-2-.4-2.6-1.3M12 6.5v1.7M12 15.8v1.7"/>',
  tag: '<path d="M3.5 12V4.5h7.5l9 9-7.5 7.5z"/><circle cx="7.8" cy="8.8" r="1.2"/>',
} as const;

export type PdfBigcardIcon = keyof typeof ICON_PATHS;

export function isPdfBigcardIcon(s: string): s is PdfBigcardIcon {
  return Object.prototype.hasOwnProperty.call(ICON_PATHS, s);
}

/** Tikai SVG (laika joslas virsraksta ikonai) - tās pašas līniju ikonas kā lielajām kartītēm. */
export function pdfLineIconSvg(icon: PdfBigcardIcon): string {
  return `<svg class="pdf-line-ico" viewBox="0 0 24 24" focusable="false" aria-hidden="true">${ICON_PATHS[icon]}</svg>`;
}

/** Ikona kartītes augšējā labajā stūrī (tonis no kartītes klases). */
export function pdfBigcardIconHtml(icon: PdfBigcardIcon | null | undefined): string {
  if (!icon) return "";
  return `<span class="pdf-bigcard__ic" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false">${ICON_PATHS[icon]}</svg></span>`;
}

/** Klases kartītes elementam: `pdf-bigcard pdf-bigcard--warn` u.c. («ok» bez modifikatora). */
export function pdfBigcardClass(tone: PdfBigcardTone = "ok"): string {
  return tone === "ok" ? "pdf-bigcard" : `pdf-bigcard pdf-bigcard--${tone}`;
}

/** Etiķetes saturs: bordo kartītei - birka (balti burti uz bordo), citādi teksts kā ir. `html` jau ir drošs HTML. */
export function pdfBigcardLabelInner(html: string, tone: PdfBigcardTone): string {
  // 18.12 (Nils): birku nav nekur - etiķete vienmēr parasts teksts; stāvokli nes tonis, rāmis un ikona.
  void tone;
  return html;
}

/**
 * Ikona pēc etiķetes (latviski) - kartītēm, kuru saturs nāk no avota (CSDD, «Ātrā pārbaude», servisa kopsavilkums).
 * Nezināma etiķete - saraksta ikona (visām kartītēm ikona, vienots izskats).
 */
export function pdfBigcardIconForLabel(label: string): PdfBigcardIcon {
  const s = label.toLocaleLowerCase("lv");
  if (/bojāj|negadīj|avārij|damage|accident|zaudēj/.test(s)) return /summa|zaudējumu/.test(s) ? "coin" : "dmg";
  if (/atsauk|kampaņ|recall/.test(s)) return "recall";
  if (/eļļ|oil/.test(s)) return "oil";
  if (/nobrauk|odometr|rādījum|\bkm\b|mileage/.test(s)) return "odo";
  if (/īpašniek|owner/.test(s)) return "own";
  if (/izsol|auction/.test(s)) return "auc";
  if (/servis|vizīt|apkop|dīler/.test(s)) return "svc";
  if (/octa|apdrošin|polis/.test(s)) return "octa";
  if (/nodok|tax/.test(s)) return "tax";
  if (/aizliegum|ierobežoj|ķīl|csng/.test(s)) return "ban";
  if (/reģistr|uzskait/.test(s)) return "reg";
  if (/co₂|co2|izmeš/.test(s)) return "co2";
  if (/patēriņ|degviel/.test(s)) return "fuel";
  if (/ekoloģ|euro/.test(s)) return "eu";
  if (/jauda|kw/.test(s)) return "pwr";
  if (/cena|summa|€/.test(s)) return "coin";
  if (/sludinājum|pārdo/.test(s)) return "tag";
  if (/datums|pirmā|pēdējā|pēdējais|kopš|pārtraukum|gads|gadi|vecums|apskat/.test(s)) return "cal";
  return "list";
}

/**
 * Bojājuma summas tonis pēc sliekšņa (LOSS_AMOUNT_RED_THRESHOLD_EUR = 1000): diapazonam «800 - 900 €» ņem augšējo
 * robežu (nevis salīmētu «800900»). Tukšs / bez cipariem - `null`.
 */
export function lossAmountMaxEur(raw: string): number | null {
  const t = raw.replace(/ /g, " ").trim();
  if (!/\d/.test(t)) return null;
  const parts = t.split(/\s+[-–—]\s+|\s*[–—]\s*/);
  let max: number | null = null;
  for (const p of parts) {
    const s = p.replace(/\s/g, "").replace(/[.,]\d{1,2}(?=\D*$)/, "");
    const digits = s.replace(/[^\d]/g, "");
    if (!digits) continue;
    const n = parseInt(digits, 10);
    if (!Number.isNaN(n) && (max == null || n > max)) max = n;
  }
  return max;
}

/** Bez cipariem (nav summas) - `null`; ≥ 1000 € - «alert»; citādi «warn». */
export function lossAmountTone(raw: string, thresholdEur = 1000): "warn" | "alert" | null {
  const n = lossAmountMaxEur(raw);
  if (n == null) return null;
  return n >= thresholdEur ? "alert" : "warn";
}

/** Kopīgais stils. Izmēri A4 PDF mērogā (CSDD KPI kartītes = atsauce). */
export const PDF_BIGCARD_CSS = `
.pdf-bigcard{position:relative;min-width:0;box-shadow:none;border:1px solid #E3E8EF;border-radius:10px;
  background:linear-gradient(180deg,#EDF1F6 0%,#F7F9FB 38%,#fff 72%);
  -webkit-print-color-adjust:exact;print-color-adjust:exact;break-inside:avoid;page-break-inside:avoid;}
/* 18.12 (Nils «smagnēji»): brīdinājumu nes tikai maigs tonis + 1px rāmis + ikona tonī - bez birkas, bez biezas līnijas. */
.pdf-bigcard--warn{background:linear-gradient(180deg,#FBF0E4 0%,#FDF8F2 40%,#fff 75%);border-color:rgba(180,83,9,.42);}
.pdf-bigcard--alert{background:linear-gradient(180deg,#F8EAE8 0%,#FCF5F4 40%,#fff 75%);border-color:rgba(138,28,28,.42);}
.pdf-bigcard__ic{position:absolute;top:10px;right:10px;width:15px;height:15px;color:#A7B1BE;display:block;line-height:0;}
.pdf-bigcard__ic svg{display:block;width:100%;height:100%;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;}
.pdf-bigcard--warn .pdf-bigcard__ic{color:#B45309;}
.pdf-bigcard--alert .pdf-bigcard__ic{color:#8A1C1C;}
.pdf-bigcard__lab{display:block;margin:0;padding-right:22px;font-size:8.5px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:#64748B;line-height:1.35;}
.pdf-bigcard--warn .pdf-bigcard__lab,.pdf-bigcard--alert .pdf-bigcard__lab{color:#1f2937;}
.pdf-bigcard__v{display:block;margin:5px 0 0;font-size:15px;font-weight:800;letter-spacing:-.015em;line-height:1.18;color:#0f172a;font-variant-numeric:tabular-nums;overflow-wrap:break-word;}
.pdf-bigcard__v small,.pdf-bigcard__unit{font-size:.62em;font-weight:600;color:#64748B;letter-spacing:0;}
.pdf-bigcard__v-long{display:block;font-size:11px;font-weight:700;line-height:1.3;letter-spacing:0;}
.pdf-fact-bigcards{margin:0 0 10px;}
.pdf-bigcard__sub{display:block;margin:4px 0 0;font-size:9px;color:#64748B;line-height:1.38;}
.pdf-bigcard--none .pdf-bigcard__v{color:#86868b;font-weight:600;}
.pdf-bigcards{display:grid;gap:8px;grid-template-columns:repeat(4,minmax(0,1fr));}
.pdf-bigcards--3{grid-template-columns:repeat(3,minmax(0,1fr));}
.pdf-bigcards--2{grid-template-columns:repeat(2,minmax(0,1fr));}
.pdf-bigcards--1{grid-template-columns:minmax(0,1fr);}
.pdf-bigcards > .pdf-bigcard{padding:11px 12px 10px;}
@media screen and (max-width:640px){
  .pdf-bigcards,.pdf-bigcards--3{grid-template-columns:repeat(2,minmax(0,1fr));}
}
`;

export type PdfBigcardArgs = {
  tone?: PdfBigcardTone;
  icon?: PdfBigcardIcon | null;
  /** Drošs HTML. */
  labelHtml: string;
  valueHtml: string;
  subHtml?: string;
  extraHtml?: string;
  /** Papildu klases (bloka klase, piem. `pdf-mh-kpi`). */
  cls?: string;
};

/** Viena kartīte (div). */
export function buildPdfBigcardHtml(a: PdfBigcardArgs): string {
  const tone = a.tone ?? "ok";
  const cls = [pdfBigcardClass(tone), a.cls ?? ""].filter(Boolean).join(" ");
  return `<div class="${cls}">${pdfBigcardIconHtml(a.icon)}<p class="pdf-bigcard__lab">${pdfBigcardLabelInner(a.labelHtml, tone)}</p><p class="pdf-bigcard__v">${a.valueHtml}</p>${a.subHtml ? `<p class="pdf-bigcard__sub">${a.subHtml}</p>` : ""}${a.extraHtml ?? ""}</div>`;
}

/** Kartīšu režģis (1-4 kolonnas; vairāk - 4 kolonnās vairākās rindās). */
export function buildPdfBigcardsHtml(cards: string[], cls = ""): string {
  if (cards.length === 0) return "";
  const n = cards.length >= 4 ? (cards.length % 3 === 0 && cards.length <= 6 ? 3 : 4) : cards.length;
  const mod = n === 4 ? "" : ` pdf-bigcards--${n}`;
  return `<div class="pdf-bigcards${mod}${cls ? ` ${cls}` : ""}">${cards.join("")}</div>`;
}
