/**
 * Starptautiskās vēstures sadaļa klienta PDF.
 *
 * Rāda sarkanos karogus, bojājumus, norakstīšanas un īpašumtiesību ierakstus, pārdošanas vēsturi,
 * servisa ierakstus un (28.11, Nils: «PILNĪGI VISA informācija») «Citi dati» - tehnisko specifikāciju.
 * „Nav ierakstu” pārbaudes netiek drukātas - tās nesniedz informāciju.
 */

import { AUCTION_LOT_CARDS_CSS, auctionArchiveDescriptionItems } from "@/lib/auction-lot-cards-html";
import { AUCTION_HISTORY_CSS, auctionDisclaimerOptsForRecords, auctionHistoryHasPrices, buildAuctionHistoryHtml } from "@/lib/auction-history-pdf-html";
import { auctionArchiveVehicleRows } from "@/lib/auction-archive-facts";
import { auctionPriceDisclaimer, clientAuctionPlatformLabel, translateAuctionKvRows } from "@/lib/auction-lot-cards-i18n";
import { auctionPlatformName } from "@/lib/auction-archive-offer";
import type { ThecarapiStoredPhoto } from "@/lib/vin-scan/thecarapi-fields";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import { translateAuctionTerms } from "@/lib/auction-terms-i18n";
import {
  CC_VIN_SUBTITLES,
  CC_VIN_UNIFIED_INCIDENT_CHECK_LABELS,
  ccVinAlertChecks,
  ccVinAmountToEurDisplay,
  ccVinDamageInIncidentTable,
  ccVinDamageRowHasData,
  ccVinRecordRowHasData,
  ccVinSaleRowHasData,
  ccVinServiceRowHasData,
  ccVinSpecRowHasData,
  ccVinTitleRowHasData,
  type CcVinBlockState,
  type CcVinRecordRow,
} from "@/lib/cc-vin-report";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function subhead(title: string): string {
  return `<p class="pdf-subhead">${escapeHtml(title)}</p>`;
}

function td(v: string): string {
  return `<td>${escapeHtml(v.trim() || "-")}</td>`;
}

/** Kolonnas bez neviena datu lauka netiek drukātas - sadaļa nepiepildās ar „-”. */
function logTable(headings: string[], rows: string[][]): string {
  if (rows.length === 0) return "";
  const keep = headings.map((_, i) => rows.some((cells) => (cells[i] ?? "").trim().length > 0));
  if (!keep.some(Boolean)) return "";
  const head = headings
    .filter((_, i) => keep[i])
    .map((h) => `<th>${escapeHtml(h)}</th>`)
    .join("");
  const body = rows
    .map((cells) => `<tr>${cells.filter((_, i) => keep[i]).map(td).join("")}</tr>`)
    .join("");
  return `<table class="pdf-v1-kv pdf-v1-kv--outvin-log"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

/**
 * Servisa ieraksti (28.11): datums, nobraukums, veiktie darbi. Darbu/detaļu nosaukumi paliek avota valodā
 * ar norādi «(oriģināls)» - kā FIN teksts; katra rinda savā rindiņā.
 */
export function servicesTable(b: CcVinBlockState, lang: ClientReportLang): string {
  const rows = (b.services ?? []).filter(ccVinServiceRowHasData);
  if (rows.length === 0) return "";
  const hasKm = rows.some((r) => r.odometer.trim());
  const head = `<tr><th>Datums</th>${hasKm ? "<th>Odometrs, km</th>" : ""}<th>Veiktie darbi un detaļas (oriģināls)</th></tr>`;
  const body = rows
    .map((r) => {
      const lines = r.description
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => escapeHtml(translateAuctionTerms(l, lang)))
        .join("<br>");
      return `<tr>${td(r.date)}${hasKm ? td(kmDisplay(r.odometer)) : ""}<td>${lines || "-"}</td></tr>`;
    })
    .join("");
  return `<table class="pdf-v1-kv pdf-v1-kv--outvin-log"><thead>${head}</thead><tbody>${body}</tbody></table>`;
}

/** «Citi dati»: tehniskā specifikācija (nosaukums + vērtība), divas kolonnas. */
export function specsTable(b: CcVinBlockState): string {
  const rows = (b.specs ?? []).filter(ccVinSpecRowHasData);
  if (rows.length === 0) return "";
  const body = rows.map((r) => `<tr>${td(r.label)}${td(r.value)}</tr>`).join("");
  return `<table class="pdf-v1-kv pdf-v1-kv--outvin-log"><tbody>${body}</tbody></table>`;
}

/** „49890” → „49 890”; teksts, kas nav skaitlis, paliek nemainīts. */
function kmDisplay(raw: string): string {
  const t = raw.trim();
  const digits = t.replace(/[\s\u00a0\u202f]/g, "");
  if (!/^\d+$/.test(digits)) return t;
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** Brīdinājumi - tikai reģistri ar atzīmi; „tīrie” netiek uzskaitīti. */
function alertList(b: CcVinBlockState, lang: ClientReportLang): string {
  const alerts = ccVinAlertChecks(b).filter((c) => !CC_VIN_UNIFIED_INCIDENT_CHECK_LABELS.has(c.label.trim()));
  if (alerts.length === 0) return "";
  const items = alerts
    .map(
      (c) =>
        `<li class="pdf-ccvin-flag"><span class="pdf-ccvin-flag-dot" aria-hidden="true"></span><span class="pdf-ccvin-flag-label">${escapeHtml(
          c.label.trim(),
        )}</span><span class="pdf-ccvin-flag-value">${escapeHtml(translateAuctionTerms(c.status.trim(), lang) || "atrasts ieraksts")}</span></li>`,
    )
    .join("");
  return `<ul class="pdf-ccvin-flags">${items}</ul>`;
}

function recordTable(rows: CcVinRecordRow[], labelHead: string, lang: ClientReportLang): string {
  const data = rows.filter(ccVinRecordRowHasData);
  return logTable(
    [labelHead, "Datums", "Detaļas"],
    data.map((r) => [translateAuctionTerms(r.label, lang), r.date, translateAuctionTerms(r.detail, lang)]),
  );
}

/** Kopsavilkuma rinda zem karogiem: atzīmju skaits un īpašnieku maiņas. */
function factLine(b: CcVinBlockState): string {
  const facts: string[] = [];
  const marks = b.attentionMarks.trim();
  if (marks) facts.push(`Reģistros ar atzīmēm: <strong>${escapeHtml(marks)}</strong>`);
  const owners = b.ownersCount.trim();
  if (owners) facts.push(`Īpašnieki ārvalstīs: <strong>${escapeHtml(owners)}</strong>`);
  const date = b.reportDate.trim();
  if (date) facts.push(`Datu stāvoklis uz <strong>${escapeHtml(date)}</strong>`);
  if (facts.length === 0) return "";
  return `<p class="pdf-ccvin-facts">${facts.join(" · ")}</p>`;
}

/**
 * Sadaļas iekšpuse (bez virsraksta joslas un komentāra salas - tos pievieno izsaucējs,
 * lai noformējums sakristu ar pārējiem avotiem).
 */
export type CcVinPdfAuctionOpts = {
  /** Izsoļu bildes (jau atlasītas bez dublikātiem) - galerija tajā pašā kartīšu dizainā kā «Izsoļu arhīvs». */
  photos?: readonly ThecarapiStoredPhoto[];
  dataUrls?: ReadonlyMap<string, string>;
  vin?: string;
  /** Atskaites valoda izsoļu kartītēm (26.11: EN/RU/DE PDF palika «Izsoles Nr.», «1. izsole», «ZS»). */
  lang?: ClientReportLang;
  /** Cenu aizsardzības rindkopa kartīšu blokā (noklusēti - jā; sadaļā to liek vienreiz). */
  priceDisclaimer?: boolean;
  /** 03.12: furgons - bojājumu kartē furgona siluets. */
  isVan?: boolean;
};

/**
 * Izsoļu ieraksti klienta PDF - tas pats kopīgais kartīšu renderētājs kā atsevišķajam «Izsoļu arhīva» PDF
 * (Nils 23.11). Cenas AUDITS PDF rāda (kā līdz šim); aprīkojumu nerāda (Nils 19.11). Bez tehnisko lauku izmetiena.
 */
export function buildCcVinAuctionCardsHtml(b: CcVinBlockState, opts: CcVinPdfAuctionOpts = {}): string {
  const records = (b.thecarapiRecords ?? []).filter((r) => r.fields.length > 0 || r.photos.length > 0);
  if (records.length === 0) return "";
  // Nils 27.11 (makets, variants A): faktu kartītes + grupas kartīte ar solījumu tabulu; foto visas, pa 2 rindā, vienreiz.
  return buildAuctionHistoryHtml({
    records,
    photos: opts.photos ?? [],
    dataUrls: opts.dataUrls ?? new Map(),
    showPrices: true,
    lang: opts.lang,
    vehicleRows: translateAuctionKvRows(auctionArchiveVehicleRows(records), opts.lang ?? "lv"),
    // Cenu rindkopu liek buildCcVinPdfInnerHtml vienreiz visai sadaļai (arī pārdošanas tabulai).
    priceDisclaimer: opts.priceDisclaimer ?? true,
    translations: new Map(Object.entries(b.auctionTextTranslations ?? {})),
    isVan: opts.isVan,
  });
}

/**
 * Izsoļu kartīšu apraksti, kas jātulko pirms PDF (pārlūks -> /api/admin/auction-text-translate). i18n atslēgu teksti
 * jau ir LV; LV atskaitei izlaiž tekstus, kas jau ir latviski (garumzīmes).
 */
export function ccVinAuctionTextsToTranslate(b: CcVinBlockState | null | undefined, lang: ClientReportLang = "lv"): string[] {
  const records = (b?.thecarapiRecords ?? []).filter((r) => r.fields.length > 0 || r.photos.length > 0);
  const out = new Set<string>();
  for (const r of records) {
    for (const d of auctionArchiveDescriptionItems(r)) {
      if (d.fromKey) continue;
      if (lang === "lv" && /[āčēģīķļņšūž]/i.test(d.text)) continue;
      out.add(d.text);
    }
  }
  return [...out].slice(0, 40);
}

/** Pārdošanas rinda, ko jau rāda izsoles kartīte (`status` = «Venue · id» vai tas pats datums + platforma). */
function saleRowCoveredByRecord(r: { date: string; venue: string; status: string }, records: readonly { id: string; date: string; venue: string }[]): boolean {
  const ids = r.status.split(" · ").map((x) => x.trim());
  const day = (s: string) => {
    const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(s.trim());
    return m ? `${m[3]}-${m[2]}-${m[1]}` : s.trim().slice(0, 10);
  };
  return records.some(
    (rec) => (rec.id && ids.includes(rec.id)) || (day(r.date) === (rec.date || "").slice(0, 10) && r.venue.trim().toLowerCase() === (rec.venue || "").trim().toLowerCase()),
  );
}

export function buildCcVinPdfInnerHtml(b: CcVinBlockState | null | undefined, auction: CcVinPdfAuctionOpts = {}): string {
  if (!b) return "";
  const parts: string[] = [];
  // Izsoļu termini (Front End, Sold u.c.) klienta valodā; LV PDF arī (Nils 27.11).
  const lang: ClientReportLang = auction.lang ?? "lv";
  const tr = (v: string) => translateAuctionTerms(v, lang);

  const flags = alertList(b, lang);
  const facts = factLine(b);
  if (flags || facts) {
    parts.push(subhead(CC_VIN_SUBTITLES.flags));
    if (flags) parts.push(flags);
    if (facts) parts.push(facts);
  }

  // Bojājumi ar summu jau parādās vienotajā „BOJĀJUMU VĒSTURE” tabulā (unified-incidents.ts) -
  // šeit paliek tikai tie, kam nav summas, lai tas pats ieraksts nedublējas divās PDF vietās.
  // Remonta tāmes (Nils 02.12) - šeit, bez EUR summas (tabulā summas kolonnas nav).
  const damages = (b.damages ?? []).filter((r) => ccVinDamageRowHasData(r) && !ccVinDamageInIncidentTable(r));
  if (damages.length > 0) {
    parts.push(subhead(CC_VIN_SUBTITLES.damages));
    parts.push(
      logTable(
        ["Datums", "Bojājums", "Vieta"],
        damages.map((r) => [r.date, tr(r.description), r.region]),
      ),
    );
  }

  const brands = recordTable(b.brands ?? [], "Atzīme", lang);
  if (brands) {
    parts.push(subhead(CC_VIN_SUBTITLES.brands));
    parts.push(brands);
  }

  const insurance = recordTable(b.insurance ?? [], "Reģistrs", lang);
  if (insurance) {
    parts.push(subhead(CC_VIN_SUBTITLES.insurance));
    parts.push(insurance);
  }

  const titles = (b.titles ?? []).filter(ccVinTitleRowHasData);
  if (titles.length > 0) {
    parts.push(subhead(CC_VIN_SUBTITLES.titles));
    parts.push(
      logTable(
        ["Datums", "Reģions", "Odometrs, km", "Piezīme"],
        titles.map((r) => [r.date, r.region, kmDisplay(r.odometer), tr(r.note)]),
      ),
    );
  }

  // Izsoles, kas ir izsoļu kartītēs, tabulā neatkārto (Nils 27.11: «Pārdošanas un izsoļu vēsture» + hronoloģija → viens bloks).
  const auctionRecords = (b.thecarapiRecords ?? []).filter((r) => r.fields.length > 0 || r.photos.length > 0);
  const sales = (b.sales ?? []).filter((r) => ccVinSaleRowHasData(r) && !saleRowCoveredByRecord(r, auctionRecords));
  if (sales.length > 0) {
    parts.push(subhead(CC_VIN_SUBTITLES.sales));
    // Cenas kolonna ar nozīmes etiķeti: visām rindām viena (piem. «Pēdējais solījums») → virsrakstā, citādi pie vērtības.
    const priced = sales.filter((r) => r.price.trim());
    const labels = new Set(priced.map((r) => r.priceLabel ?? ""));
    const sharedLabel = labels.size === 1 ? [...labels][0]! : "";
    parts.push(
      logTable(
        ["Datums", "Vieta", "Odometrs, km", sharedLabel || "Cena", "Statuss"],
        sales.map((r) => {
          const price = ccVinAmountToEurDisplay(r.price) || r.price;
          return [r.date, clientAuctionPlatformLabel(r.venue, lang), kmDisplay(r.odometer), price && r.priceLabel && !sharedLabel ? `${price} (${r.priceLabel.toLowerCase()})` : price, tr(r.status)];
        }),
      ),
    );
  }

  // 28.11 (Nils): servisa ierakstus un tehnisko specifikāciju no izsoļu arhīva klienta PDF pēc noklusējuma
  // nedrukā - dīlera dati jau nāk caur API. Dati paliek adminā (cc_vin.services / specs). 02.12 (Nils): adminā ar
  // slēdzi var ieslēgt (`pdfExtraGroups`, to uzstāda tikai `applyPdfFieldToggles` klienta PDF būvē).
  if (b.pdfExtraGroups?.services) {
    const svc = servicesTable(b, lang);
    if (svc) {
      parts.push(subhead(CC_VIN_SUBTITLES.services));
      parts.push(svc);
    }
  }
  if (b.pdfExtraGroups?.specs) {
    const spec = specsTable(b);
    if (spec) {
      parts.push(subhead(CC_VIN_SUBTITLES.specs));
      parts.push(spec);
    }
  }

  const thecarapiHtml = buildCcVinAuctionCardsHtml(b, { ...auction, priceDisclaimer: false });
  if (thecarapiHtml) parts.push(thecarapiHtml);

  // B11 (Nils 30.11/01.12): ja redzama izsoles pārdošanas cena / solījums - vienmēr aizsardzības rindkopa (bez portāla nosaukuma).
  const cardRecords = (b.thecarapiRecords ?? []).filter((r) => r.fields.length > 0 || r.photos.length > 0);
  if ((sales.some((r) => r.price.trim()) || (thecarapiHtml && auctionHistoryHasPrices(cardRecords))) && parts.length > 0) {
    const dis = auctionDisclaimerOptsForRecords(cardRecords);
    const portals = [...(dis.portals ?? []), ...sales.map((r) => auctionPlatformName(r.venue, r.venue))];
    parts.push(`<p class="ah-foot ah-price-note">${escapeHtml(auctionPriceDisclaimer(lang, { ...dis, portals }))}</p>`);
  }


  return parts.join("\n");
}

/** Sadaļas CSS - mērogs un krāsas seko PDF dizaina marķieriem. */
export const CC_VIN_PDF_CSS = AUCTION_LOT_CARDS_CSS + AUCTION_HISTORY_CSS + `
      /* Izsoļu kartītes AUDITS sadaļā: tās pašas kā «Izsoļu arhīvs» PDF; atkāpe no iepriekšējā bloka. */
      .aa-embed{margin:14px 0 0}
      .aa-embed .aa-card:last-child{margin-bottom:0}
      .pdf-ccvin-flags{list-style:none;margin:0 0 1em;padding:0;display:block}
      .pdf-ccvin-flag{
        display:flex;align-items:baseline;gap:8px;padding:6px 0;
        border-bottom:1px solid var(--pdf-line-soft);font-size:var(--pdf-fs-table);
      }
      .pdf-ccvin-flag:last-child{border-bottom:none}
      .pdf-ccvin-flag-dot{
        width:7px;height:7px;border-radius:50%;background:#DC2626;flex:0 0 auto;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-ccvin-flag-label{flex:1 1 auto;color:#0f172a;font-weight:600}
      .pdf-ccvin-flag-value{flex:0 0 auto;color:#0f172a;font-weight:600;text-align:right}
      .pdf-ccvin-facts{margin:0 0 4px;font-size:var(--pdf-fs-label);color:#86868b;line-height:1.5}
      /* Izsoles bloks: tās pašas klases kā OFICIĀLĀ DĪLERA DATI; šeit tikai izkārtojums un krāsu teksts. */
      .pdf-tc-lot{margin:14px 0 18px}
      .pdf-tc-lot + .pdf-tc-lot{margin-top:22px}
      .pdf-tc-intro{break-inside:avoid;page-break-inside:avoid;break-after:avoid;page-break-after:avoid}
      .pdf-tc-summary{break-inside:avoid;page-break-inside:avoid}
      .pdf-tc-cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:start;margin:0 0 12px}
      .pdf-tc-cols > .pdf-tc-zone{margin:0;break-inside:avoid;page-break-inside:avoid}
      .pdf-tc-zone .pdf-subhead{margin:0 0 6px}
      .pdf-tc-zone .pdf-svc-major__item{display:block}
      .pdf-tc-zone .pdf-svc-major__item b{display:block}
      .pdf-tc-zone .pdf-svc-major__meta{display:block;margin-top:1px}
      .pdf-tc-legend{margin:2px 0 8px}
      .pdf-tc-paint-map{margin:2px 0 4px;break-inside:avoid;page-break-inside:avoid}
      .pdf-tc-paint-map svg{display:block;width:100%;max-width:520px;height:auto;margin:0 auto}
      .pdf-tc-tone{font-weight:600}
      .pdf-tc-tone--ok{color:#0f172a}
      .pdf-tc-tone--warn{color:#0f172a}
      .pdf-tc-tone--alert{color:#0f172a}
      .pdf-tc-lot .pdf-tc-grid{margin:0 0 8px}
      .pdf-tc-lot .pdf-dealer-eq{margin:0 0 8px}
`;
