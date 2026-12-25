/**
 * Klienta PDF: jaunie e.csdd bloki (tikai, ja admin ķeksis «Rādīt PDF» ieslēgts).
 * Esošās PDF sadaļas nemainās - šie ir papildu fragmenti CSDD zonā un kopsavilkuma kartītes.
 * Teksti uzreiz atskaites valodā (LV/EN/RU/DE); CSDD formulējumi (defektu apraksti, aizliegumu teksts) - oriģinālā.
 */

import type { CsddFormFields } from "@/lib/admin-source-blocks";
import {
  buildPdfBigcardHtml,
  buildPdfBigcardsHtml,
  pdfBigcardClass,
  pdfBigcardIconForLabel,
  pdfBigcardIconHtml,
  pdfBigcardLabelInner,
  type PdfBigcardIcon,
  type PdfBigcardTone,
} from "@/lib/pdf-bigcard";
import { isCsddNotRegisteredStatus } from "@/lib/csdd-registry-signals";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import {
  buildCsddBloki,
  CSDD_BRAKE_DIFF_WARN_PCT,
  csddBlokiT,
  csddDefectNodeLabel,
  csddMeasurementsHasData,
  csddSourceRef,
  csddTaCodesLabel,
  csddTaInspectionsCount,
  buildCsddTaRepeatSentence,
  formatNum,
  type CsddBloki,
  type CsddMeasurements,
  type CsddTaAnalysis,
  type CsddWarning,
  annualTaxRateEur,
} from "@/lib/csdd-bloki";
import type { PdfSummaryTile } from "@/lib/pdf-report-summary";
import type { CsddPdfBlokiFlags } from "@/lib/pdf-visibility";
import type { OdometerAnomalyOverride } from "@/lib/odometer-anomaly-classify";
import { buildPdfMileageHistoryModel } from "@/lib/pdf-mileage-history";
import {
  UNIFIED_MILEAGE_ANOMALY_MIN_DROP_KM,
  collectUnifiedMileageRows,
  prepareUnifiedMileageDisplayRows,
  type UnifiedMileageDisplayRow,
  type UnifiedMileageRow,
} from "@/lib/unified-mileage";

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function head(title: string, src: string): string {
  return `<p class="pdf-subhead pdf-csddx-head"><span>${esc(title)}</span><span class="pdf-csddx-src">${esc(src)}</span></p>`;
}

/** Kopsavilkuma kartītes (esošais tile stils) - brīdinājumi pirms esošajām kartītēm. */
export function buildCsddWarningSummaryTiles(
  csdd: CsddFormFields | null | undefined,
  lang: ClientReportLang,
  nowMs: number = Date.now(),
): PdfSummaryTile[] {
  const b = buildCsddBloki(csdd, lang, nowMs);
  if (!b) return [];
  const src = csddSourceRef(b.infoDate);
  return b.warnings.map((w) => ({
    id: `csdd-${w.id}`,
    label: w.label,
    value: w.value,
    note: "",
    noteSegments: [w.note, src].filter(Boolean),
    // 18.12 (Nils): OCTA nav spēkā (nav polises / beigusies) - «uzmanību» (oranžs), ne neitrāls statuss.
    tone: w.id === "octa" && w.tone === "neutral" ? "warn" : w.tone,
  }));
}

export function buildCsddRestrictionsPdfHtml(b: CsddBloki, lang: ClientReportLang): string {
  const r = b.restrictions;
  const src = r.allMissing ? csddBlokiT("sectionMissing", lang) : csddSourceRef(b.infoDate);
  const rows = r.rows
    .map((row) => {
      const label = csddBlokiT(row.key, lang);
      const v =
        row.state === "not_checked"
          ? `<span class="pdf-csddx-muted">${esc(csddBlokiT("notChecked", lang))}</span>`
          : row.state === "none"
            ? esc(csddBlokiT("none", lang))
            : `<span class="pdf-csddx-bad">${esc(row.text)}</span>`;
      return `<tr><td class="pdf-csddx-k">${esc(label)}</td><td class="pdf-csddx-v">${v}</td></tr>`;
    })
    .join("");
  return `<div class="pdf-csdd-ta-section pdf-csddx" data-csdd-bloks="restrictions">${head(csddBlokiT("restrictionsTitle", lang), src)}<table class="pdf-csddx-kv"><tbody>${rows}</tbody></table></div>`;
}

export function buildCsddMeasurementsPdfHtml(m: CsddMeasurements, infoDate: string, lang: ClientReportLang): string {
  // Dūmainība / daļiņas jau ir esošajā CSDD tabulā - PDF tās neatkārto.
  if (!csddMeasurementsHasData({ ...m, smoke: "", particles: "" })) return "";
  const n = (v: string) => formatNum(v, lang);
  const cells: { k: string; v: string }[] = [];
  if (m.co2) cells.push({ k: `${csddBlokiT("co2", lang)}${m.co2Cycle ? ` (${m.co2Cycle})` : ""}`, v: `${n(m.co2)} g/km` });
  if (m.consumption || m.consumptionCity) {
    const parts = [m.consumption ? `${n(m.consumption)} l/100 km` : "", m.consumptionCity ? `${csddBlokiT("city", lang)} ${n(m.consumptionCity)}` : ""].filter(Boolean);
    cells.push({ k: `${csddBlokiT("consumption", lang)}${m.consumptionCycle ? ` (${m.consumptionCycle})` : ""}`, v: parts.join(" · ") });
  }
  if (m.euro) cells.push({ k: csddBlokiT("euro", lang), v: m.euro });
  if (m.co || m.coHigh) {
    const parts = [m.co ? `${n(m.co)} %` : "", m.coHigh ? `${csddBlokiT("coHigh", lang)} ${n(m.coHigh)} %` : ""].filter(Boolean);
    cells.push({ k: csddBlokiT("co", lang), v: parts.join(" · ") });
  }
  if (m.hc) cells.push({ k: csddBlokiT("hc", lang), v: `${n(m.hc)} ppm` });
  if (m.lambda) cells.push({ k: csddBlokiT("lambda", lang), v: n(m.lambda) });
  const src = [m.taDate ? `${csddBlokiT("ta", lang)} ${m.taDate}` : "", csddSourceRef(infoDate)].filter(Boolean).join(" · ");
  // 18.12 (Nils): galvenie mērījumi (CO₂, patēriņš, ekoloģiskā klase) - CSDD stila kartītes; pārējie (CO, HC, lambda)
  // paliek mazajā režģī.
  const MAIN_ICON: Record<string, PdfBigcardIcon> = { co2: "co2", consumption: "fuel", euro: "eu" };
  const mainKeys = [m.co2 ? "co2" : "", m.consumption || m.consumptionCity ? "consumption" : "", m.euro ? "euro" : ""].filter(Boolean);
  const mainCells = cells.slice(0, mainKeys.length);
  const restCells = cells.slice(mainKeys.length);
  const cards = mainCells.length
    ? buildPdfBigcardsHtml(
        mainCells.map((c, i) => buildPdfBigcardHtml({ icon: MAIN_ICON[mainKeys[i]!], labelHtml: esc(c.k), valueHtml: esc(c.v) })),
        "pdf-csddx-cards",
      )
    : "";
  const grid =
    cards +
    (restCells.length
      ? `<ul class="pdf-csddx-grid">${restCells.map((c) => `<li><span class="pdf-csddx-gk">${esc(c.k)}</span><span class="pdf-csddx-gv">${esc(c.v)}</span></li>`).join("")}</ul>`
      : "");
  const brakes = m.brakes.length
    ? `<p class="pdf-csddx-minihead">${esc(csddBlokiT("brakesTitle", lang))}</p><table class="pdf-csddx-tbl"><thead><tr><th>${esc(csddBlokiT("axle", lang))}</th><th>${esc(csddBlokiT("left", lang))}</th><th>${esc(csddBlokiT("right", lang))}</th><th>${esc(csddBlokiT("diff", lang))}</th><th>${esc(csddBlokiT("brakeType", lang))}</th></tr></thead><tbody>${m.brakes
        .map(
          (r) =>
            `<tr><td>${esc(r.axle)}</td><td>${esc(n(r.left))}</td><td>${esc(n(r.right))}</td><td${r.diffPct != null && r.diffPct > CSDD_BRAKE_DIFF_WARN_PCT ? ' class="pdf-csddx-warn"' : ""}>${r.diffPct != null ? `${r.diffPct} %` : ""}</td><td>${esc(r.type)}</td></tr>`,
        )
        .join("")}</tbody></table>`
    : "";
  return `<div class="pdf-csdd-ta-section pdf-csddx" data-csdd-bloks="measurements">${head(csddBlokiT("measurementsTitle", lang), src)}${grid}${brakes}</div>`;
}

export function buildCsddTaAnalysisPdfHtml(ta: CsddTaAnalysis, infoDate: string, lang: ClientReportLang): string {
  if (ta.inspectionCount === 0) return "";
  const range = ta.years.length ? (ta.years.length > 1 ? `${ta.years[0]}-${ta.years[ta.years.length - 1]}` : String(ta.years[0])) : "";
  const src = [csddSourceRef(infoDate), range].filter(Boolean).join(" · ");
  // 18.12 (Nils): TA statistika - CSDD stila kartītes; vērtējums 3 (nenokārtota) - «uzmanību» tonis.
  const statRows: [string, string, PdfBigcardTone, PdfBigcardIcon][] = [
    [csddBlokiT("taCount", lang), String(ta.inspectionCount), "ok", "list"],
    [csddBlokiT("taRating2", lang), csddTaInspectionsCount(ta.rating2Count, lang), "ok", "flag"],
    [csddBlokiT("taRating3", lang), csddTaInspectionsCount(ta.rating3Count, lang), ta.rating3Count > 0 ? "warn" : "ok", "ban"],
    [csddBlokiT("taReinspections", lang), String(ta.reinspectionCount), "ok", "recall"],
  ];
  const stats = buildPdfBigcardsHtml(
    statRows.map(([k, v, tone, icon]) => buildPdfBigcardHtml({ tone, icon, labelHtml: esc(k), valueHtml: esc(v) })),
    "pdf-csddx-cards",
  );
  const sentence = buildCsddTaRepeatSentence(ta, lang);
  const fact = sentence ? `<p class="pdf-csddx-fact">${esc(sentence)}</p>` : "";
  let table = "";
  if (ta.repeated.length > 0) {
    const cols = ta.years.length + 2;
    const th = ta.years.map((y) => `<th class="pdf-csddx-ty"><span class="pdf-csddx-yy">${y}</span></th>`).join("");
    const body = ta.repeated
      .map((r) => {
        const cells = ta.years
          .map((y) => {
            const v = r.byYear[y];
            // 03.12: gadu joslas (bez krāsainiem cipariem) - pelēks 1, maigs dzintars 2, tumšāks dzintars 3.
            return `<td class="pdf-csddx-c"><span class="pdf-csddx-bar pdf-csddx-b${v ?? 0}" title="${v ?? ""}"></span></td>`;
          })
          .join("");
        const codes = csddTaCodesLabel(r.codes, lang);
        const latest = r.latestText
          ? `<tr class="pdf-csddx-q"><td colspan="${cols}"><span class="pdf-csddx-qd">${esc(csddBlokiT("taLatest", lang, { d: r.latestDate }))}</span> «${esc(r.latestText)}»</td></tr>`
          : "";
        return `<tr class="pdf-csddx-row"><td class="pdf-csddx-nd"><span class="pdf-csddx-nn">${esc(csddDefectNodeLabel(r.key, lang))}</span>${codes ? `<span class="pdf-csddx-code">${esc(codes)}</span>` : ""}</td>${cells}<td class="pdf-csddx-cnt"><span class="pdf-csddx-pill${r.yearCount >= 3 && Object.values(r.byYear).some((v) => (v ?? 0) >= 2) ? " pdf-csddx-pill--amb" : ""}">${r.yearCount} <span>${esc(csddBlokiT("taYearsOf", lang, { m: ta.years.length }))}</span></span></td></tr>${latest}`;
      })
      .join("");
    const legend = `<p class="pdf-csddx-legend"><span class="pdf-csddx-lh">${esc(csddBlokiT("legendTitle", lang))}</span>${([1, 2, 3] as const)
      .map((v) => `<span><span class="pdf-csddx-bar pdf-csddx-bar--lg pdf-csddx-b${v}"></span> ${v} - ${esc(csddBlokiT(`legend${v}`, lang))}</span>`)
      .join("")}<span><span class="pdf-csddx-bar pdf-csddx-bar--lg pdf-csddx-b0"></span> ${esc(csddBlokiT("legend0", lang))}</span></p>`;
    table = `<table class="pdf-csddx-m"><thead><tr><th class="pdf-csddx-nh">${esc(csddBlokiT("taDefectCol", lang))}</th>${th}<th class="pdf-csddx-cnth">${esc(csddBlokiT("taYearsCol", lang))}</th></tr></thead><tbody>${body}</tbody></table>${legend}`;
  }
  const notes = ta.notes.length
    ? `<p class="pdf-csddx-minihead">${esc(csddBlokiT("taNotes", lang))}</p><table class="pdf-csddx-notes"><tbody>${ta.notes
        .map((n) => `<tr><td><span class="pdf-csddx-ndt">${esc(n.dates.join(", "))}</span> - ${esc(n.text)}</td></tr>`)
        .join("")}</tbody></table>`
    : "";
  return `<div class="pdf-csdd-ta-section pdf-csddx" data-csdd-bloks="ta">${head(csddBlokiT("taTitle", lang), src)}${stats}${fact}${table}${notes}</div>`;
}

/* -------------------------------------------------------------------------- */
/* 03.12 (Nils, variants A): 4 galvenās kartītes + signālu joslas              */
/* -------------------------------------------------------------------------- */

type SignalTone = "alert" | "warn" | "neutral" | "ok";
type SignalIcon = "alert" | "doc" | "shield" | "coin" | "check" | "gauge" | "wrench" | "tag";

const SIGNAL_ICON: Record<SignalIcon, string> = {
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5"/><path d="M12 17.5v.01"/>',
  doc: '<path d="M7 3h7l4 4v14H7z"/><path d="M10 12h5M10 16h5"/>',
  shield: '<path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z"/><path d="M9 9l6 6M15 9l-6 6"/>',
  coin: '<circle cx="12" cy="12" r="8"/><path d="M14.5 9.5c-.5-.9-1.4-1.3-2.5-1.3-1.5 0-2.5.8-2.5 1.9 0 2.6 5 1.4 5 4 0 1.1-1 1.9-2.5 1.9-1.1 0-2-.4-2.6-1.3M12 6.5v1.7M12 15.8v1.7"/>',
  check: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.2l2.4 2.4 4.6-4.8"/>',
  gauge: '<path d="M4 16a8 8 0 1 1 16 0"/><path d="M12 16l-3-5"/><path d="M8 20h8"/>',
  wrench: '<path d="M14.5 4.5a4 4 0 0 0-5 5L4 15l3 3 5.5-5.5a4 4 0 0 0 5-5L15 10l-2-1-1-2z"/>',
  tag: '<path d="M3 12V4h8l9 9-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
};

function signalIconSvg(i: SignalIcon): string {
  return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SIGNAL_ICON[i]}</svg>`;
}

export type CsddSignalRow = { tone: SignalTone; icon: SignalIcon; title: string; note: string; tag: string };

function warningIcon(w: CsddWarning): SignalIcon {
  switch (w.id) {
    case "restrictions":
    case "csng":
      return "alert";
    case "octa":
      return "shield";
    case "roadTax":
      return "coin";
    case "taRating3":
      return "wrench";
    case "tradeRegister":
      return "tag";
    default:
      return "doc";
  }
}

function dmy(raw: string): string {
  const t = (raw ?? "").trim();
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return iso ? `${iso[3]}.${iso[2]}.${iso[1]}` : t;
}

function dateSortKey(raw: string): string {
  const t = dmy(raw);
  const m = t.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  return m ? `${m[3]}${m[2]}${m[1]}` : "";
}

function kmText(n: number, _lang: ClientReportLang): string {
  return `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0")} km`;
}

type MileagePoint = { date: string; km: number; key: string };

function csddMileagePoints(form: CsddFormFields): MileagePoint[] {
  return (form.mileageHistory ?? [])
    .map((r) => ({ date: dmy(r.date), km: Number.parseInt(String(r.odometer ?? "").replace(/\D/g, ""), 10), key: dateSortKey(r.date) }))
    .filter((r) => r.key && Number.isFinite(r.km) && r.km > 0)
    .sort((a, b) => a.key.localeCompare(b.key));
}

/**
 * PDF nobraukuma tabulas rindas (visi avoti) + operatora lēmumi - lai CSDD brīdinājums lietotu TO PAŠU klasifikāciju
 * kā «Nobraukuma vēsture» (25.12: 17 168 km bija tabulā «ievades kļūda», bet CSDD joslā «Nobraukums samazinājies»).
 */
export type CsddMileageContext = {
  rows: readonly UnifiedMileageRow[];
  overrides?: OdometerAnomalyOverride[] | null;
};

function rowHasCsddLabel(r: UnifiedMileageRow): boolean {
  const labels = (r as UnifiedMileageDisplayRow).sourceLabels?.length ? (r as UnifiedMileageDisplayRow).sourceLabels : [r.sourceLabel];
  return labels.some((l) => l.trim().toUpperCase() === "CSDD");
}

/**
 * CSDD rādījumu kritums - tikai tas, ko nobraukuma tabula klasificē kā kritumu (`rollback`, operatora neatcelts).
 * Ievades kļūda (izolēts izlēcējs, trūkst cipars) un sīkas starpības (≤ 1 000 km) nav kritums. Abiem punktiem jābūt
 * CSDD rādījumiem (josla saka «CSDD rādījumi»); citu avotu kritumu rāda nobraukuma sadaļa.
 */
export function csddOdometerDrop(
  form: CsddFormFields,
  mileage?: CsddMileageContext | null,
): { from: MileagePoint; to: MileagePoint } | null {
  const pts = csddMileagePoints(form);
  if (pts.length < 2) return null;
  // Bez konteksta (vai CSDD rādījumi nobraukuma tabulā izslēgti) - tie paši CSDD rādījumi caur to pašu ceļu.
  const ctxRows = mileage?.rows ?? [];
  const rows: UnifiedMileageRow[] = ctxRows.some(rowHasCsddLabel)
    ? [...ctxRows]
    : prepareUnifiedMileageDisplayRows(collectUnifiedMileageRows({ csddForm: form }));
  const model = buildPdfMileageHistoryModel(rows, mileage?.overrides ?? null);
  const byOrder = new Map(rows.map((r) => [r.sourceOrder, r]));
  const at = (date: string, km: number) => pts.find((p) => p.date === dmy(date) && p.km === km) ?? null;
  const entryErrors = new Set(
    rows.filter((r) => model.entryErrorOrders.has(r.sourceOrder)).map((r) => `${dmy(r.date)}|${Number.parseInt(r.odometer.replace(/\D/g, ""), 10)}`),
  );
  for (const d of model.drops) {
    const row = byOrder.get(d.sourceOrder);
    if (!row || !rowHasCsddLabel(row)) continue;
    const to = at(d.toDate, d.toKm);
    if (!to) continue;
    // Kritums mērīts no cita avota rādījuma - salīdzina ar augstāko agrāko CSDD rādījumu (ja tāds ir).
    const from =
      at(d.fromDate, d.fromKm) ??
      pts
        .filter((p) => p.key < to.key && p.km - to.km >= UNIFIED_MILEAGE_ANOMALY_MIN_DROP_KM && !entryErrors.has(`${p.date}|${p.km}`))
        .reduce<MileagePoint | null>((best, p) => (!best || p.km > best.km ? p : best), null);
    if (from) return { from, to };
  }
  return null;
}

/** Signālu joslas: brīdinājumi (ja ieslēgti), nobraukuma kritums, aizliegumi / CSNg. */
export function buildCsddSignalRows(
  form: CsddFormFields,
  b: CsddBloki | null,
  flags: CsddPdfBlokiFlags,
  lang: ClientReportLang,
  mileage?: CsddMileageContext | null,
): CsddSignalRow[] {
  const rows: CsddSignalRow[] = [];
  const drop = flags.csddPdfWarnings || flags.csddPdfRestrictions ? csddOdometerDrop(form, mileage) : null;
  if (drop) {
    rows.push({
      tone: "alert",
      icon: "gauge",
      title: csddBlokiT("odoDrop", lang),
      note: csddBlokiT("odoDropNote", lang, {
        a: `${drop.from.date}: ${kmText(drop.from.km, lang)}`,
        b: `${drop.to.date}: ${kmText(drop.to.km, lang)}`,
      }),
      tag: csddBlokiT("odometer", lang),
    });
  }
  if (!b) return rows;
  if (flags.csddPdfWarnings) {
    for (const w of b.warnings) {
      // Reģistrācija, OCTA, nodoklis - jau kartītēs (bez dublēšanas, 03.12).
      if (w.id === "registration" || w.id === "octa" || w.id === "roadTax" || w.id === "restrictions" || w.id === "csng") continue;
      rows.push({ tone: w.tone, icon: warningIcon(w), title: w.value, note: w.note, tag: w.label });
    }
  }
  // Aizliegumi / CSNg - kartītē (03.12, bez dublēšanas).
  const order: SignalTone[] = ["alert", "warn", "neutral", "ok"];
  return order.flatMap((t) => rows.filter((r) => r.tone === t));
}

function signalRowsHtml(rows: readonly CsddSignalRow[], lang: ClientReportLang): string {
  if (rows.length === 0) return "";
  return `<div class="pdf-csddx-sec" data-csdd-bloks="signals"><p class="pdf-csddx-lab">${esc(csddBlokiT("signalsTitle", lang))}</p><div class="pdf-csddx-sig">${rows
    .map(
      (r) =>
        `<div class="pdf-csddx-sr pdf-csddx-sr--${r.tone}"><span class="pdf-csddx-sico">${signalIconSvg(r.icon)}</span><span class="pdf-csddx-st"><b>${esc(r.title)}</b>${r.note ? `<small>${esc(r.note)}</small>` : ""}</span><span class="pdf-csddx-sv">${esc(r.tag)}</span></div>`,
    )
    .join("")}</div></div>`;
}

export type Kpi = { tone: "" | "neu" | "amb" | "alert"; label: string; bigHtml: string; sub: string; icon?: PdfBigcardIcon };

/**
 * 03.12 (Nils: «dublēt neko nevajag»): kartītes - reģistrācija, OCTA, nodoklis, aizliegumi/CSNg. Šie fakti CSDD
 * sadaļā vairs neatkārtojas ne brīdinājumu joslās, ne tehnisko datu tabulā (sk. csddKpiShownFieldKeys). Īpašnieki,
 * nobraukums un apskates datumi jau ir savos blokos - kartītēs tos neatkārto.
 */
export function buildCsddKpis(
  form: CsddFormFields,
  b: CsddBloki | null,
  lang: ClientReportLang,
  flags: Pick<CsddPdfBlokiFlags, "csddPdfRestrictions"> = { csddPdfRestrictions: false },
): Kpi[] {
  const out: Kpi[] = [];
  const status = (form.registrationStatus ?? "").trim();
  const regWarn = b?.warnings.find((w) => w.id === "registration");
  if (status || regWarn) {
    // «nav reģistrēts» (arī pēc numuru salīdzināšanas) nav «uzskaitē» (23.12).
    const notRegistered = !regWarn && isCsddNotRegisteredStatus(status);
    const removed = Boolean(regWarn) || /noņemts|izslēgts|deregist|abgemeld|eksport|izvests/i.test(status);
    out.push({
      tone: removed || notRegistered ? "neu" : "",
      icon: "reg",
      label: csddBlokiT("kpiRegistration", lang),
      bigHtml: esc(
        regWarn?.value ||
          (notRegistered ? csddBlokiT("kpiNotRegistered", lang) : removed ? csddBlokiT("kpiRemoved", lang) : csddBlokiT("kpiRegistered", lang)),
      ),
      sub: [regWarn?.note ?? "", b?.infoDate ? csddSourceRef(b.infoDate) : ""].filter(Boolean).join(" · "),
    });
  }
  const octa = b?.signals.octa;
  const octaWarn = b?.warnings.find((w) => w.id === "octa");
  const octaUntil = (octa?.validUntil || dmy(form.insuranceValidUntil) || "").trim();
  if (octa && octa.state !== "unknown") {
    const expired = octa.state === "policy" && octa.daysLeft != null && octa.daysLeft < 0;
    out.push({
      // 18.12 (Nils): OCTA nav spēkā - «uzmanību» (oranžs).
      tone: octa.state === "none" || expired || octaWarn ? "amb" : "",
      icon: "octa",
      label: csddBlokiT("kpiOcta", lang),
      bigHtml: esc(
        octa.state === "none" ? csddBlokiT("kpiOctaNone", lang) : expired ? csddBlokiT("kpiOctaExpired", lang) : csddBlokiT("kpiOctaValid", lang),
      ),
      sub:
        octa.state === "none"
          ? ""
          : [octaUntil ? csddBlokiT(expired ? "kpiEnded" : "kpiUntil", lang, { d: octaUntil }) : "", octaWarn && !expired ? octaWarn.value : ""]
              .filter(Boolean)
              .join(" · "),
    });
  }
  const tax = b?.signals.roadTax;
  if (tax && tax.state !== "unknown") {
    const rate = annualTaxRateEur(form.rawUnprocessedData ?? "", lang);
    const y = b!.infoDate.slice(6);
    out.push({
      tone: tax.state === "unpaid" ? "amb" : "",
      icon: "tax",
      label: csddBlokiT("kpiTax", lang),
      bigHtml: esc(tax.state === "unpaid" ? csddBlokiT("kpiTaxUnpaid", lang) : csddBlokiT("kpiTaxPaid", lang)),
      sub: [y ? csddBlokiT("kpiTaxYear", lang, { y }) : "", rate ? csddBlokiT("roadTaxRateShort", lang, { eur: rate }) : ""].filter(Boolean).join(" · "),
    });
  }
  if (b && flags.csddPdfRestrictions) {
    const r = b.restrictions;
    const present = r.rows.filter((x) => x.state === "present");
    const notChecked = r.rows.filter((x) => x.state === "not_checked");
    out.push(
      present.length
        ? {
            tone: "alert",
            icon: "ban",
            label: csddBlokiT("restrictionsTitle", lang),
            bigHtml: esc(present.some((x) => x.key === "restrictions") ? csddBlokiT("kpiRestrictionsYes", lang) : csddBlokiT("kpiCsngYes", lang)),
            // Visas trīs rindas (arī «Nav» / «nav pārbaudīts») - nekas no agrākās tabulas nepazūd.
            sub: r.rows
              .map((x) =>
                x.state === "present"
                  ? `${csddBlokiT(x.key, lang)}: ${x.text}`
                  : `${csddBlokiT(x.key, lang)}: ${csddBlokiT(x.state === "none" ? "none" : "notChecked", lang).toLowerCase()}`,
              )
              .join(" · "),
          }
        : r.allMissing
          ? { tone: "neu", icon: "ban", label: csddBlokiT("restrictionsTitle", lang), bigHtml: esc(csddBlokiT("notChecked", lang)), sub: csddBlokiT("sectionMissing", lang) }
          : {
              tone: "",
              icon: "ban",
              label: csddBlokiT("restrictionsTitle", lang),
              bigHtml: esc(csddBlokiT("none", lang)),
              sub: notChecked.length
                ? `${csddBlokiT("notChecked", lang)}: ${notChecked.map((x) => csddBlokiT(x.key, lang)).join(", ")}`
                : csddBlokiT("restrictionsNoneNote", lang),
            },
    );
  }
  return out;
}

/** Lauki, ko rāda kartītes - tehnisko datu tabulā tos neatkārto (tikai, ja attiecīgā kartīte ir). */
export function csddKpiShownFieldKeys(kpis: readonly Kpi[], lang: ClientReportLang): Set<keyof CsddFormFields> {
  const labels = new Set(kpis.map((k) => k.label));
  const out = new Set<keyof CsddFormFields>();
  if (labels.has(csddBlokiT("kpiRegistration", lang))) out.add("registrationStatus");
  if (labels.has(csddBlokiT("kpiOcta", lang))) out.add("insuranceValidUntil");
  if (labels.has(csddBlokiT("kpiTax", lang))) out.add("roadTaxEur");
  return out;
}

/** CSDD KPI tonis → kopīgās kartītes tonis («neu» - neitrāls fakts, izskatās kā kārtībā). */
const KPI_TONE: Record<Kpi["tone"], PdfBigcardTone> = { "": "ok", neu: "ok", amb: "warn", alert: "alert" };

export function buildCsddOverviewPdfHtml(
  form: CsddFormFields,
  b: CsddBloki | null,
  flags: CsddPdfBlokiFlags,
  lang: ClientReportLang,
  mileage?: CsddMileageContext | null,
): string {
  // 04.12 (Nils): kartītes galvenā vērtība nelūzt 2 rindās - «Atļauja beigusies 29.08.2026» -> «Atļauja beigusies»
  // un datums sekundārajā rindā (tāpat kā citām kartītēm).
  const kpis = buildCsddKpis(form, b, lang, flags).map((k) => {
    const m = !k.bigHtml.includes("<") && k.bigHtml.length > 18 ? /^(.+?)\s+(\d{2}\.\d{2}\.\d{4})$/.exec(k.bigHtml) : null;
    return m ? { ...k, bigHtml: m[1]!, sub: [m[2]!, k.sub].filter(Boolean).join(" · ") } : k;
  });
  const kpiHtml = kpis.length
    ? `<div class="pdf-csddx-kpis pdf-csddx-kpis--${kpis.length}">${kpis
        .map(
          (k) =>
            `<div class="pdf-csddx-kpi${k.tone ? ` pdf-csddx-kpi--${k.tone}` : ""} ${pdfBigcardClass(KPI_TONE[k.tone])}">${pdfBigcardIconHtml(k.icon ?? pdfBigcardIconForLabel(k.label))}<span class="pdf-csddx-lab pdf-bigcard__lab">${pdfBigcardLabelInner(esc(k.label), KPI_TONE[k.tone])}</span><span class="pdf-csddx-kpi-big${k.bigHtml.length > 16 && !k.bigHtml.includes("<") ? " pdf-csddx-kpi-big--long" : ""}">${k.bigHtml}</span>${k.sub ? `<span class="pdf-csddx-kpi-sub">${esc(k.sub)}</span>` : ""}</div>`,
        )
        .join("")}</div>`
    : "";
  const sig = signalRowsHtml(buildCsddSignalRows(form, b, flags, lang, mileage), lang);
  if (!kpiHtml && !sig) return "";
  return `<div class="pdf-csddx-overview" data-csdd-overview="">${kpiHtml}${sig}</div>`;
}

export type CsddBlokiPdfParts = {
  /** 03.12: sadaļas sākums - 4 kartītes + ierobežojumu / brīdinājumu joslas. */
  overview: string;
  /** Lauki, kas jau ir sākuma kartītēs - tehnisko datu tabulā neatkārto. */
  kpiFieldKeys: ReadonlySet<keyof CsddFormFields>;
  /** Pēc CSDD tehnisko datu tabulas: mērījumi. */
  afterTable: string;
  /** Pirms iepriekšējās apskates / TA vēstures: TA defektu analīze. */
  beforeInspections: string;
};

export function buildCsddBlokiPdfParts(
  csdd: CsddFormFields | null | undefined,
  flags: CsddPdfBlokiFlags,
  lang: ClientReportLang,
  nowMs: number = Date.now(),
  mileage?: CsddMileageContext | null,
): CsddBlokiPdfParts {
  if (!csdd) return { overview: "", kpiFieldKeys: new Set(), afterTable: "", beforeInspections: "" };
  const b = buildCsddBloki(csdd, lang, nowMs);
  return {
    overview: buildCsddOverviewPdfHtml(csdd, b, flags, lang, mileage),
    kpiFieldKeys: csddKpiShownFieldKeys(buildCsddKpis(csdd, b, lang, flags), lang),
    afterTable: b && flags.csddPdfMeasurements ? buildCsddMeasurementsPdfHtml(b.measurements, b.infoDate, lang) : "",
    beforeInspections: b && flags.csddPdfTaAnalysis ? buildCsddTaAnalysisPdfHtml(b.ta, b.infoDate, lang) : "",
  };
}

export const CSDD_BLOKI_PDF_CSS = `
.pdf-csddx-head{display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap;}
.pdf-csddx-src{font-weight:500;letter-spacing:0;text-transform:none;color:#86868b;font-size:9.5px;}
.pdf-csddx-kv{width:100%;border-collapse:collapse;font-size:var(--pdf-fs-table,10.5px);}
.pdf-csddx-kv td{padding:5px 0;border-bottom:1px solid #F1F5F9;vertical-align:top;line-height:1.45;}
.pdf-csddx-k{color:#64748b;width:46%;}
.pdf-csddx-v{font-weight:600;color:#0f172a;}
.pdf-csddx-muted{color:#94a3b8;font-weight:500;}
.pdf-csddx-bad{color:#0f172a;font-weight:700;}
.pdf-csddx-warn{color:#0f172a;font-weight:700;background:#FBF4EC;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.pdf-csddx-grid{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px 10px;}
.pdf-csddx-grid--4{grid-template-columns:repeat(4,minmax(0,1fr));}
.pdf-csddx-cards{margin:0 0 8px;}
.pdf-csddx-cards + .pdf-csddx-grid{margin-top:0;}
.pdf-csddx-grid li{border:1px solid #E9EDF3;border-radius:8px;padding:6px 9px;min-width:0;break-inside:avoid;}
.pdf-csddx-gk{display:block;font-size:9px;font-weight:600;color:#86868b;letter-spacing:.05em;text-transform:uppercase;}
.pdf-csddx-gv{display:block;margin-top:2px;font-size:11.5px;font-weight:700;color:#0f172a;font-variant-numeric:tabular-nums;}
.pdf-csddx-minihead{margin:10px 0 4px;font-size:9.5px;font-weight:700;color:#64748b;letter-spacing:.06em;text-transform:uppercase;}
.pdf-csddx-tbl{width:100%;border-collapse:collapse;font-size:var(--pdf-fs-table,10.5px);margin-top:8px;font-variant-numeric:tabular-nums;}
.pdf-csddx-tbl th{font-size:9px;font-weight:600;color:#86868b;text-align:left;padding:3px 4px;border-bottom:1px solid #E9EDF3;}
.pdf-csddx-tbl td{padding:4px;border-bottom:1px solid #F1F5F9;vertical-align:middle;}
.pdf-csddx-fact{margin:12px 0 2px;font-size:11.5px;line-height:1.5;color:#0f172a;}
.pdf-csddx-m{width:100%;border-collapse:collapse;margin-top:8px;font-variant-numeric:tabular-nums;table-layout:fixed;}
.pdf-csddx-m th{font-weight:600;color:#86868b;text-align:center;padding:4px 2px 6px;border-bottom:1px solid #E9EDF3;vertical-align:bottom;}
.pdf-csddx-m th.pdf-csddx-nh{text-align:left;font-size:9.5px;letter-spacing:.06em;text-transform:uppercase;width:30%;padding-left:0;}
.pdf-csddx-yy{display:block;font-size:10.5px;font-weight:700;color:#0f172a;}
.pdf-csddx-m th.pdf-csddx-cnth{font-size:9.5px;letter-spacing:.06em;text-transform:uppercase;width:66px;line-height:1.25;white-space:normal;text-align:right;padding-right:0;}
.pdf-csddx-nd{padding:8px 6px 2px 0;vertical-align:middle;}
.pdf-csddx-nn{display:block;font-size:11px;font-weight:700;color:#0f172a;line-height:1.3;}
.pdf-csddx-code{display:block;font-size:8.5px;color:#94a3b8;font-weight:500;margin-top:1px;}
.pdf-csddx-c{text-align:center;vertical-align:middle;padding:8px 2px 2px;}
.pdf-csddx-nodot{color:#CBD5E1;font-weight:700;font-size:18px;line-height:1;}
.pdf-csddx-cnt{text-align:right;font-size:11px;font-weight:700;color:#0f172a;padding:8px 0 2px;vertical-align:middle;white-space:nowrap;}
.pdf-csddx-cnt span{font-weight:500;color:#94a3b8;font-size:9px;}
.pdf-csddx-q td{padding:2px 0 8px;font-size:9.5px;color:#64748b;line-height:1.4;border-bottom:1px solid #F1F5F9;}
.pdf-csddx-qd{color:#86868b;font-weight:600;}
.pdf-csddx-chip{display:inline-flex;align-items:center;justify-content:center;width:26px;height:20px;border-radius:6px;font-size:11px;font-weight:700;
  -webkit-print-color-adjust:exact;print-color-adjust:exact;}
.pdf-csddx-r1{background:#F1F5F9;color:#0f172a;}
.pdf-csddx-r2{background:#FBF4EC;color:#0f172a;}
.pdf-csddx-r3{background:#EFD9C6;color:#0f172a;}
.pdf-csddx-bar{display:block;height:9px;border-radius:3px;background:#F1F5F9;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.pdf-csddx-bar--lg{display:inline-block;width:18px;height:9px;vertical-align:middle;}
.pdf-csddx-b1{background:#CBD5E1;}
.pdf-csddx-b2{background:#EFD9C6;}
.pdf-csddx-b3{background:#D3A17C;}
.pdf-csddx-pill{display:inline-flex;align-items:baseline;gap:3px;white-space:nowrap;border-radius:999px;padding:2px 8px;font-size:10px;font-weight:700;color:#0f172a;
  background:#F1F5F9;border:1px solid #E2E8F0;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.pdf-csddx-pill--amb{background:#FBF4EC;border-color:rgba(180,83,9,.35);}
.pdf-csddx-cnt .pdf-csddx-pill span{font-weight:500;color:#64748b;font-size:9px;}
/* 03.12 (variants A): kartītes + signālu joslas. Bez kreisās malas joslām, ikonas bez rāmja, teksts melns/pelēks. */
.pdf-csddx-overview{margin:0 0 14px;break-inside:avoid;page-break-inside:avoid;}
.pdf-csddx-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;}
.pdf-csddx-kpis--3{grid-template-columns:repeat(3,minmax(0,1fr));}
.pdf-csddx-kpis--2{grid-template-columns:repeat(2,minmax(0,1fr));}
.pdf-csddx-kpis--1{grid-template-columns:minmax(0,1fr);}
/* 18.12 (Nils): rāmis, gradients, ikona un toņi - kopīgā .pdf-bigcard (lib/pdf-bigcard.ts). */
.pdf-csddx-kpi{padding:11px 12px 10px;display:grid;gap:3px;align-content:start;min-width:0;}
.pdf-csddx-lab{display:block;font-size:9.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B;margin:0;}
.pdf-csddx-kpi .pdf-csddx-lab{color:#64748B;}
.pdf-csddx-kpi.pdf-bigcard--warn .pdf-csddx-lab,.pdf-csddx-kpi.pdf-bigcard--alert .pdf-csddx-lab{color:#0f172a;}
.pdf-csddx-kpi-big{margin-top:2px;font-size:16px;font-weight:800;letter-spacing:-.01em;line-height:1.2;color:#0f172a;font-variant-numeric:tabular-nums;}
.pdf-csddx-kpi-big--long{font-size:13px;}
.pdf-csddx-kpi-unit{font-size:11px;font-weight:600;color:#64748B;}
.pdf-csddx-kpi-sub{font-size:9px;color:#64748B;line-height:1.35;}
.pdf-csddx-sec{margin-top:14px;}
.pdf-csddx-sec>.pdf-csddx-lab{margin-bottom:7px;}
.pdf-csddx-sig{display:grid;gap:5px;}
.pdf-csddx-sr{--sb:#F8FAFC;--se:#E9EDF3;--si:#2E9D5A;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:12px;align-items:center;
  border:1px solid var(--se);border-radius:8px;padding:7px 12px;background:linear-gradient(90deg,var(--sb) 0%,#fff 85%);break-inside:avoid;
  -webkit-print-color-adjust:exact;print-color-adjust:exact;}
.pdf-csddx-sr--alert{--sb:#F9F0EF;--se:rgba(138,28,28,.35);--si:#8A1C1C;}
.pdf-csddx-sr--warn{--sb:#FBF4EC;--se:rgba(180,83,9,.35);--si:#B45309;}
.pdf-csddx-sr--neutral{--sb:#F1F5F9;--se:#E2E8F0;--si:#64748B;}
.pdf-csddx-sico{display:grid;place-items:center;color:var(--si);}
.pdf-csddx-sico svg{width:20px;height:20px;}
.pdf-csddx-st b{display:block;font-size:11px;font-weight:700;color:#0f172a;line-height:1.3;}
.pdf-csddx-st small{display:block;font-size:9px;color:#64748B;font-weight:400;line-height:1.35;}
.pdf-csddx-sv{font-size:10px;font-weight:600;color:#0f172a;text-align:right;}
.pdf-csdd-kv3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));column-gap:18px;margin:0 0 6px;}
.pdf-csdd-kv3>div{display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px solid #F1F5F9;font-size:9.5px;line-height:1.35;break-inside:avoid;min-width:0;}
.pdf-csdd-kv3 .k{color:#64748B;min-width:0;}
.pdf-csdd-kv3 .v{font-weight:600;color:#0f172a;text-align:right;flex-shrink:0;max-width:64%;overflow-wrap:break-word;}
.pdf-csddx-legend{display:flex;flex-wrap:wrap;gap:4px 11px;margin:8px 0 0;font-size:9.5px;color:#64748b;align-items:center;}
.pdf-csddx-legend > span{display:inline-flex;align-items:center;gap:5px;}
.pdf-csddx-legend .pdf-csddx-chip{width:20px;height:16px;font-size:10px;border-radius:5px;}
.pdf-csddx-lh{font-weight:600;color:#64748b;}
.pdf-csddx-notes{width:100%;border-collapse:collapse;font-size:10.5px;}
.pdf-csddx-notes td{padding:5px 0;border-bottom:1px solid #F1F5F9;vertical-align:top;line-height:1.45;color:#0f172a;}
.pdf-csddx-notes tr:last-child td{border-bottom:none;}
.pdf-csddx-ndt{color:#86868b;font-weight:600;}
.pdf-csddx{break-inside:avoid;page-break-inside:avoid;}
`;
