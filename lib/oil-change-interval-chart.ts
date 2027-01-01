/**
 * Eļļas intervālu grafiks: strukturēti dati adminā + tā pati sērija kā PDF.
 */
import { dropFutureDatedRows } from "@/lib/future-date-guard";
import type { AutoRecordsBlockState } from "@/lib/admin-source-blocks";
import {
  collectEngineOilChangeRows,
  collectPossibleOilChangeRows,
  buildOilChangeIntervalSeries,
  type OilChangeIntervalSeries,
  type OilCurrentReading,
} from "@/lib/oil-change-intervals";
import type { AutoRecordsServiceWorkRow } from "@/lib/auto-records-service-works";
import {
  certainDefaultOemOilIntervalForVehicle,
  defaultOemOilIntervalForVehicle,
  formatOemOilCaption,
  OEM_UNKNOWN_LINE_RE,
  oemOilIntervalUncertainForVehicle,
  oilIntervalFromEquipment,
  type EquipmentOilInterval,
  type OemVehicleHints,
  oilIntervalKmTolerance,
  parseOemOilIntervalFromText,
  type OemOilInterval,
  VAG_FIXED_OIL_INTERVAL,
  VAG_LONGLIFE_OIL_INTERVAL,
  vagOilRegimeFromWorks,
  vagPassengerVehicle,
  type VagOilRegime,
} from "@/lib/oem-oil-interval";
import { tagServiceScheduleOilRowsForBlock } from "@/lib/service-term-meanings";
import { oneautoScheduleOilNorm, oneautoServiceScheduleFromResults } from "@/lib/oneauto-service-schedule";
import { parseDotOrIsoDateToMs } from "@/lib/clean-date-str";
import { isImpossibleFutureDate } from "@/lib/future-date-guard";
import { oneautoDisplayToServiceWorks } from "@/lib/oneauto-dealer";
import { getAutoRecordsOutvinBundle } from "@/lib/outvin-admin-sync";
import { outvinDealerServiceRowHasData } from "@/lib/outvin-data-bundle";
import {
  detectOilNoteLang,
  ensureOilIntervalNotes,
  findExceededOilIntervals,
  isGenericDealerRecordWork,
  oilTextClaimsExceeded,
  replaceOilStepWordingLv,
  type OilExceededInterval,
  type OilNoteLang,
} from "@/lib/oil-interval-dealer-notes";
import {
  isBatteryElectricVehicle,
  normalizeBevOemLine,
  stripOilChangeContentForBev,
  type BevSignals,
} from "@/lib/vehicle-bev";

export type OilIntervalChartRow = {
  id: string;
  date: string;
  odometer: string;
  works: string;
};

export type OilIntervalChartState = {
  rows: OilIntervalChartRow[];
  oemKm: number | null;
  oemMonths: number | null;
  highlightOverOem: boolean;
  /** Kad true, PDF un admin izmanto `rows`, nevis automātisko importu no servisa. */
  useSavedRows: boolean;
};

export function emptyOilIntervalChartRow(): OilIntervalChartRow {
  return { id: newOilIntervalRowId(), date: "", odometer: "", works: "Eļļas maiņa" };
}

export function newOilIntervalRowId(): string {
  return `oil_${Math.random().toString(36).slice(2, 11)}`;
}

export function emptyOilIntervalChart(): OilIntervalChartState {
  return {
    rows: [],
    oemKm: null,
    oemMonths: null,
    highlightOverOem: true,
    useSavedRows: false,
  };
}

function clampOemKm(n: number | null): number | null {
  if (n == null || !Number.isFinite(n)) return null;
  const v = Math.round(n);
  if (v < 3_000 || v > 60_000) return null;
  return v;
}

function clampOemMonths(n: number | null): number | null {
  if (n == null || !Number.isFinite(n)) return null;
  const v = Math.round(n);
  if (v < 6 || v > 36) return null;
  return v;
}

export function normalizeOilIntervalChart(raw: unknown): OilIntervalChartState | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  const rowsIn = Array.isArray(o.rows) ? o.rows : [];
  const rows: OilIntervalChartRow[] = rowsIn
    .map((row) => {
      if (!row || typeof row !== "object") return null;
      const r = row as Record<string, unknown>;
      const date = typeof r.date === "string" ? r.date.slice(0, 32) : "";
      const odometer = typeof r.odometer === "string" ? r.odometer.slice(0, 32) : "";
      const works = typeof r.works === "string" ? r.works.slice(0, 240) : "Eļļas maiņa";
      const id = typeof r.id === "string" && r.id.trim() ? r.id.slice(0, 48) : newOilIntervalRowId();
      if (!date.trim() && !odometer.trim() && !works.trim()) return null;
      return { id, date, odometer, works: works.trim() || "Eļļas maiņa" };
    })
    .filter((r): r is OilIntervalChartRow => r != null);
  const oemKm = clampOemKm(typeof o.oemKm === "number" ? o.oemKm : null);
  const oemMonths = clampOemMonths(typeof o.oemMonths === "number" ? o.oemMonths : null);
  const highlightOverOem = o.highlightOverOem !== false;
  const useSavedRows = o.useSavedRows === true;
  if (
    rows.length === 0 &&
    oemKm == null &&
    oemMonths == null &&
    highlightOverOem &&
    !useSavedRows
  ) {
    return undefined;
  }
  return { rows, oemKm, oemMonths, highlightOverOem, useSavedRows };
}

/** Tās pašas rindas kā `dealerOilIntervalSourceRows` client-report-html. */
export function dealerOilIntervalSourceRows(b: AutoRecordsBlockState): AutoRecordsServiceWorkRow[] {
  const original = oneautoDisplayToServiceWorks({
    equipment: [],
    powertrain: [],
    serviceTimeline: b.oneautoIngest?.serviceTimelineOriginal ?? [],
  });
  const log = getAutoRecordsOutvinBundle(b)
    .dealerServiceLog.filter(outvinDealerServiceRowHasData)
    .map((r) => ({
      date: r.date,
      odometer: r.odometer,
      location: r.country,
      works: r.serviceNotes,
    }));
  // 03.12 (Nils): ražotāja plānotā apkope (Toyota/Lexus «Mazā/Lielā», Mercedes «Service A/B», Porsche
  // «Minor maintenance») = eļļas maiņa «pēc ražotāja apkopes programmas» (ne BEV).
  return tagServiceScheduleOilRowsForBlock([...(b.serviceWorks ?? []), ...original, ...log], b);
}

/**
 * Pierādītās eļļas maiņas + iespējamās (eļļas filtra korpuss bez eļļas maiņas, Nils 27.11) hronoloģiski.
 * Iespējamās rindas paliek ar oriģinālo darbu tekstu - sērija tās atpazīst un intervālos neskaita.
 */
export function oilRowsFromServiceWorks(block: AutoRecordsBlockState): OilIntervalChartRow[] {
  const source = dealerOilIntervalSourceRows(block);
  const proven = collectEngineOilChangeRows(source);
  const possible = collectPossibleOilChangeRows(source);
  const ms = (d: string) => parseDotOrIsoDateToMs(d) || 0;
  return [...proven, ...possible]
    .map((r, i) => ({ r, i }))
    .sort((a, b) => {
      const ta = ms(a.r.date);
      const tb = ms(b.r.date);
      return ta && tb && ta !== tb ? ta - tb : a.i - b.i;
    })
    .map(({ r }) => ({
      id: newOilIntervalRowId(),
      date: r.date,
      odometer: r.odometer,
      works: r.works.trim() || "Eļļas maiņa",
    }));
}

export function chartRowsToServiceWorks(rows: OilIntervalChartRow[]): AutoRecordsServiceWorkRow[] {
  // Saglabātās eļļas rindas ar datumu nākotnē nav fakts (Nils 23.11.2026).
  return dropFutureDatedRows(rows)
    .filter((r) => r.date.trim() || r.odometer.trim())
    .map((r) => ({
      date: r.date.trim(),
      odometer: r.odometer.trim(),
      location: "",
      works: r.works.trim() || "Eļļas maiņa",
    }));
}

export function resolveOilIntervalChartRows(block: AutoRecordsBlockState): OilIntervalChartRow[] {
  const chart = block.oilIntervalChart;
  if (chart?.useSavedRows && chart.rows.length > 0) {
    return chart.rows;
  }
  const imported = oilRowsFromServiceWorks(block);
  return imported;
}

export function oemFallbackText(block: AutoRecordsBlockState): string {
  return `${block.oilChangeIntervalNotes ?? ""}\n${block.comments ?? ""}\n${block.serviceHistoryNotes ?? ""}`;
}

/** Teksta vērtības no OneAuto dekodēšanas atbildēm (marka, modelis, degviela, dzinējs). */
function oneautoVehicleStrings(block: AutoRecordsBlockState, keyRe: RegExp): string[] {
  const out: string[] = [];
  const results = block.oneautoIngest?.results ?? {};
  for (const row of Object.values(results)) {
    const payload = (row as { payload?: unknown } | undefined)?.payload as { result?: unknown } | null | undefined;
    const result = payload && typeof payload === "object" ? payload.result : null;
    if (!result || typeof result !== "object" || Array.isArray(result)) continue;
    for (const [k, v] of Object.entries(result as Record<string, unknown>)) {
      if (typeof v === "string" && keyRe.test(k)) out.push(v);
    }
  }
  return out;
}

/**
 * Ražotāja / dzinēja saimes noklusējums šim auto (BF 27.11, S4), ja tāds ir kodā
 * (`defaultOemOilIntervalForVehicle`: BMW dīzeļi 30 000 km / 24 mēn.). Citādi null - neizdomājam.
 */
function vehicleHintsForBlock(block: AutoRecordsBlockState): OemVehicleHints {
  const vi = block.outvinReport?.vehicleInfo;
  return {
    vin: vi?.vinCode || block.oneautoIngest?.lastFetchedVin || "",
    descriptions: [
      vi?.model,
      vi?.modelSeries,
      vi?.modelCode,
      vi?.developmentCode,
      ...oneautoVehicleStrings(block, /desc|make|manufacturer|brand|model|derivative|variant/i),
    ],
    fuel: [vi?.fuel, ...oneautoVehicleStrings(block, /fuel/i)],
    engineCodes: [vi?.engineCode, ...oneautoVehicleStrings(block, /engine/i)],
  };
}

export function defaultOemOilIntervalForBlock(block: AutoRecordsBlockState): OemOilInterval | null {
  // VAG: dīlera ieraksts «Oil change (fixed)» ir konkrētāks par vispārējo diapazonu.
  if (vagOilRegimeForBlock(block) === "fixed") return { ...VAG_FIXED_OIL_INTERVAL };
  return defaultOemOilIntervalForVehicle(vehicleHintsForBlock(block));
}

/** VAG vieglajam auto - apkopes režīms, ko dīleris norādījis pie dzinēja eļļas maiņām (01.01.2027, RS5). */
function vagOilRegimeForBlock(block: AutoRecordsBlockState): VagOilRegime | null {
  if (!vagPassengerVehicle(vehicleHintsForBlock(block))) return null;
  return vagOilRegimeFromWorks(collectEngineOilChangeRows(dealerOilIntervalSourceRows(block)).map((r) => r.works ?? ""));
}

/**
 * Nils 06.12: dīlera servisa plāns šim VIN (OneAuto OE Service Schedule, `oneautoIngest.results.oe_service_schedule`)
 * ar motoreļļas / eļļas filtra maiņu -> ražotāja intervāls = tā km / mēn. Pārāks par AI tekstu un koda noklusējumu,
 * bet ne par admina ar roku ievadīto normu.
 */
export function oeScheduleOilIntervalForBlock(block: AutoRecordsBlockState): OemOilInterval | null {
  const norm = oneautoScheduleOilNorm(oneautoServiceScheduleFromResults(block.oneautoIngest?.results));
  return norm ? { km: norm.km, kmMin: null, months: norm.months } : null;
}

/** Eļļas intervāla opcija auto komplektācijā (dīlera / Outvin aprīkojuma saraksts), 26.12. */
function equipmentOilIntervalForBlock(block: AutoRecordsBlockState): EquipmentOilInterval | null {
  return (
    oilIntervalFromEquipment(getAutoRecordsOutvinBundle(block)?.equipment) ??
    oilIntervalFromEquipment(block.outvinReport?.equipment)
  );
}

/**
 * Šī auto paša intervāls, kas pārāks par AI tekstu un koda noklusējumu: dīlera servisa plāns šim VIN,
 * tad komplektācijas opcija ar nolasāmu km / mēn.
 */
function vehicleOwnOilInterval(
  block: AutoRecordsBlockState,
): { oem: OemOilInterval; source: "oe_schedule" | "equipment" | "dealer_flexible" } | null {
  const schedule = oeScheduleOilIntervalForBlock(block);
  if (schedule) return { oem: schedule, source: "oe_schedule" };
  const equipment = equipmentOilIntervalForBlock(block);
  if (equipment?.status === "known") return { oem: equipment.oem, source: "equipment" };
  // 01.01.2027 (RS5): dīleris pie eļļas maiņas norādījis «(flexible)» - tad «30 000 km» nav fiksēts intervāls.
  if (equipment == null && vagOilRegimeForBlock(block) === "flexible") {
    return { oem: { ...VAG_LONGLIFE_OIL_INTERVAL }, source: "dealer_flexible" };
  }
  return null;
}

/**
 * 06.12: ražotāja intervāls šim auto NAV droši zināms (VW komerctransports u.c.) un nav ne admina normas,
 * ne dīlera servisa plāna - tad nekādu skaitli (arī AI uzrakstīto) nelietojam.
 */
export function oilOemUnknownForBlock(block: AutoRecordsBlockState): boolean {
  if (block.oilIntervalChart?.oemKm != null) return false;
  if (vehicleOwnOilInterval(block)) return false;
  // Komplektācijā ir sava intervāla opcija, bet skaitlis nav droši nolasāms - noklusējums tad ir minējums.
  if (equipmentOilIntervalForBlock(block)?.status === "unclear") return true;
  return oemOilIntervalUncertainForVehicle(vehicleHintsForBlock(block));
}

/** BMW / MINI (CBS) un Mercedes-Benz (ASSYST / Flexible Service) - apkopes intervāls pēc auto aprēķina. */
const FLEXIBLE_MAKE_WMI_RE = /^(?:WBA|WBS|WBX|WBY|WMW|4US|5UX|5YM|WDD|WDB|WDC|WDF|W1K|W1N|W1V|WCD|WEB|4JG|55S)/i;
const FLEXIBLE_MAKE_TEXT_RE = /(?:^|[^\p{L}])(?:BMW|MINI|Mercedes(?:-Benz)?)(?:[^\p{L}]|$)/iu;
/**
 * Dīlera ieraksts / aprīkojums saka, ka intervāls ir mainīgs: VAG «(flexible)» / «elastīgais / mainīgais
 * intervāls» / LongLife / QG1 / QI6 / WIV, BMW CBS, Mercedes ASSYST, eļļas dzīves / kvalitātes sensors.
 */
const FLEXIBLE_INTERVAL_TEXT_RE =
  /flexib\p{L}*|flexibel\p{L}*|elast[īi]g\p{L}*\s+(?:interv|e[ļl][ļl]|motore|apkop|servis)|main[īi]g\p{L}*\s+(?:apkopes\s+)?interv\p{L}*|elast[īi]g\p{L}*\s+interv\p{L}*|\(elast[īi]g\p{L}*|\(main[īi]g\p{L}*|variable\s+(?:service|interval)|long\s?-?life(?!\s*-?\s*0?4)|\bassyst\b|\bcbs\b|condition\s+based\s+service|oil\s+life\s+monitor|e[ļl][ļl]as\s+(?:dz[īi]ves|kvalit[āa]tes)\s+(?:monitor|sensor|dev[ēe]j)\p{L}*|(?:ö|oe)lqualit(?:ä|ae)tssensor|wartungsintervallverl(?:ä|ae)ngerung|\bQG1\b|\bQI6\b|\bWIV\b/iu;

/**
 * Nils 03.12: vai auto ir ar mainīgu (elastīgu) apkopes intervālu - tad eļļas tabulā laika (mēnešu)
 * pārsniegumu neiekrāso. Pēc markas (BMW/MINI CBS, Mercedes ASSYST) vai dīlera / aprīkojuma teksta
 * (VAG «flexible», LongLife, QG1/QI6 u.c.). Fiksēta intervāla auto (Toyota, Porsche u.c.) - nē.
 */
export function oilIntervalIsFlexibleForBlock(block: AutoRecordsBlockState | null | undefined): boolean {
  if (!block) return false;
  const vi = block.outvinReport?.vehicleInfo;
  const vin = (vi?.vinCode || block.oneautoIngest?.lastFetchedVin || "").trim();
  if (FLEXIBLE_MAKE_WMI_RE.test(vin)) return true;
  const descs = [
    vi?.model,
    vi?.modelSeries,
    ...oneautoVehicleStrings(block, /make|manufacturer|brand|model|desc/i),
  ];
  if (descs.some((d) => FLEXIBLE_MAKE_TEXT_RE.test(d ?? ""))) return true;
  const works = dealerOilIntervalSourceRows(block).map((r) => r.works ?? "");
  if (works.some((w) => FLEXIBLE_INTERVAL_TEXT_RE.test(w))) return true;
  let equipment = "";
  try {
    equipment = JSON.stringify(block.outvinReport?.equipment ?? []);
  } catch {
    equipment = "";
  }
  return FLEXIBLE_INTERVAL_TEXT_RE.test(equipment);
}

/**
 * Nils 27.11.2026: vai dīlera bloka auto ir tīrs elektroauto (BEV). `extra` - CSDD degviela, modelis,
 * dzinēja kods no citiem blokiem; `oilText` - eļļas lauka pirmā rinda «nav piemērojams (elektroauto …)».
 */
export function oilBlockIsBev(
  block: AutoRecordsBlockState | null | undefined,
  extra?: BevSignals,
): boolean {
  const vi = block?.outvinReport?.vehicleInfo;
  const b = block ?? ({} as AutoRecordsBlockState);
  return isBatteryElectricVehicle({
    fuel: [vi?.fuel, ...(block ? oneautoVehicleStrings(b, /fuel/i) : []), ...(extra?.fuel ?? [])],
    engineCodes: [vi?.engineCode, ...(block ? oneautoVehicleStrings(b, /engine/i) : []), ...(extra?.engineCodes ?? [])],
    models: [
      vi?.model,
      vi?.modelSeries,
      ...(block ? oneautoVehicleStrings(b, /desc|model|derivative|variant/i) : []),
      ...(extra?.models ?? []),
    ],
    oilText: extra?.oilText ?? block?.oilChangeIntervalNotes ?? "",
  });
}

export function resolveOilIntervalOem(block: AutoRecordsBlockState): OemOilInterval | null {
  return resolveOilIntervalOemWithSource(block)?.oem ?? null;
}

/**
 * Kur ņemts ražotāja intervāls, ko lieto PDF eļļas tabula (04.12: tas pats autoram un faktu pārbaudei).
 * Secība (06.12, 26.12): admin -> dīlera servisa plāns (OneAuto) -> komplektācijas opcija -> eļļas lauka teksts -> koda noklusējums.
 */
export type OilOemSource = "admin" | "oe_schedule" | "equipment" | "dealer_flexible" | "oil_field_text" | "code_default";

export const OIL_OEM_SOURCE_LABEL_LV: Record<OilOemSource, string> = {
  admin: "admina iestatīts eļļas tabulā",
  oe_schedule: "dīlera servisa plāns šim VIN (OneAuto OE Service Schedule)",
  equipment: "auto komplektācijas opcija ar eļļas intervālu (dīlera aprīkojuma saraksts)",
  dealer_flexible: "dīlera eļļas maiņu ieraksti ar mainīgo režīmu «(flexible)» (VAG: 15 000 km / 12 mēn. vai mainīgais līdz 30 000 km / 24 mēn.)",
  oil_field_text: "eļļas komentāra pirmā rinda (iepriekš uzrakstītais teksts; PDF krāsas rēķina pēc tās)",
  code_default:
    "koda noklusējums pēc markas / dzinēja (BMW dīzeļi CBS, VAG vieglie LongLife, Toyota/Lexus 15 000 km / 12 mēn.)",
};

/** Tā pati secība kā `resolveOilIntervalOem` + avots. */
export function resolveOilIntervalOemWithSource(
  block: AutoRecordsBlockState,
): { oem: OemOilInterval; source: OilOemSource } | null {
  const chart = block.oilIntervalChart;
  if (chart?.oemKm != null) {
    return { oem: { km: chart.oemKm, kmMin: null, months: chart.oemMonths }, source: "admin" };
  }
  const own = vehicleOwnOilInterval(block);
  if (own) return own;
  if (equipmentOilIntervalForBlock(block)?.status === "unclear") return null;
  const text = oemFallbackText(block);
  const fromText = parseOemOilIntervalFromText(text);
  if (fromText) return { oem: fromText, source: "oil_field_text" };
  // Nils 13.12 (06.12 LAW): ja teksts saka «nav droši zināms», koda noklusējums (VAG/BMW/Toyota) to nepārraksta.
  if (OEM_UNKNOWN_LINE_RE.test(text ?? "")) {
    const certain = certainDefaultOemOilIntervalForVehicle(vehicleHintsForBlock(block));
    return certain ? { oem: certain, source: "code_default" } : null;
  }
  const def = defaultOemOilIntervalForBlock(block);
  return def ? { oem: def, source: "code_default" } : null;
}

export function withOilIntervalHighlight(
  series: OilChangeIntervalSeries,
  highlightOverOem: boolean,
): OilChangeIntervalSeries {
  if (highlightOverOem) return series;
  return {
    ...series,
    points: series.points.map((p) => ({
      ...p,
      tone: p.tone === "stretch" ? "ok" : p.tone,
      periodTone: p.periodTone === "stretch" ? "ok" : p.periodTone,
    })),
  };
}

/**
 * `current` - aktuāls nobraukums no cita avota (sludinājums, CSDD, VIN SCAN), ja pasūtījumā ir;
 * bez tā segumu līdz šodienai rēķina pēc laika.
 */
export function buildOilIntervalSeriesForBlock(
  block: AutoRecordsBlockState,
  opts?: { nowMs?: number; current?: OilCurrentReading | null },
): OilChangeIntervalSeries {
  const chart = block.oilIntervalChart;
  const rows = chartRowsToServiceWorks(resolveOilIntervalChartRows(block));
  const oem = resolveOilIntervalOem(block);
  const series = buildOilChangeIntervalSeries(rows, oem, {
    nowMs: opts?.nowMs ?? Date.now(),
    current: opts?.current ?? null,
    flexibleInterval: oilIntervalIsFlexibleForBlock(block),
  });
  return withOilIntervalHighlight(series, chart?.highlightOverOem !== false);
}

function rowKm(odometer: string): number | null {
  const d = (odometer ?? "").replace(/\D/g, "");
  return d ? Number(d) : null;
}

function monthsBetweenMs(fromMs: number, toMs: number): number | null {
  if (!fromMs || !toMs || toMs < fromMs) return null;
  const days = (toMs - fromMs) / (24 * 60 * 60 * 1000);
  if (days < 20) return null;
  return Math.round(days / 30.437);
}

/** Periods pēc pēdējās fiksētās eļļas maiņas (bez maiņām - viss dīlera ierakstu periods) ar vienu apmeklējumu skaitu. */
export type OilTailSpan = {
  fromDate: string;
  toDate: string;
  fromKm: number | null;
  toKm: number | null;
  km: number | null;
  months: number | null;
  /** Apmeklējumi bez darbu saraksta (unikāli datumi, hronoloģiski). */
  genericDates: string[];
  /** Ir fiksēta eļļas maiņa, no kuras periods sākas. */
  hasOilChange: boolean;
};

function oilTailSpan(
  series: Pick<OilChangeIntervalSeries, "points">,
  sourceRows: readonly AutoRecordsServiceWorkRow[],
): OilTailSpan | null {
  const dated = sourceRows
    .filter((r) => (r.date ?? "").trim() && !isImpossibleFutureDate(r.date))
    .map((r) => ({ row: r, ms: parseDotOrIsoDateToMs(r.date) || 0 }))
    .filter((x) => x.ms > 0)
    .sort((a, b) => a.ms - b.ms);
  if (dated.length === 0) return null;
  const lastOil = series.points.at(-1) ?? null;
  const fromMs = lastOil ? parseDotOrIsoDateToMs(lastOil.date) || 0 : dated[0]!.ms;
  if (!fromMs) return null;
  const fromKm = lastOil ? lastOil.km : rowKm(dated[0]!.row.odometer);
  const last = dated.at(-1)!;
  if (last.ms <= fromMs) return null;
  const lastKm = Math.max(0, ...dated.filter((x) => x.ms === last.ms).map((x) => rowKm(x.row.odometer) ?? 0));
  const genericDates: string[] = [];
  const seen = new Set<string>();
  for (const x of dated) {
    // Ar eļļas maiņu: pēc tās (ne pati maiņas diena); bez maiņām: viss periods.
    if (lastOil ? x.ms <= fromMs : x.ms < fromMs) continue;
    const d = x.row.date.trim();
    if (seen.has(d) || !isGenericDealerRecordWork(x.row.works)) continue;
    seen.add(d);
    genericDates.push(d);
  }
  return {
    fromDate: lastOil ? lastOil.date : dated[0]!.row.date.trim(),
    toDate: last.row.date.trim(),
    fromKm: fromKm ?? null,
    // Pēdējā ieraksta km ir kļūdains (mazāks par maiņas km) - tekstā to nerāda.
    toKm: lastKm > 0 && lastKm >= (fromKm ?? 0) ? lastKm : null,
    km: fromKm != null && lastKm > fromKm ? lastKm - fromKm : null,
    months: monthsBetweenMs(fromMs, last.ms),
    genericDates,
    hasOilChange: lastOil != null,
  };
}

/** Ieraksti bez darbu saraksta PIRMS pirmās redzamās eļļas maiņas (unikāli datumi) - 01.01.2027, RS5. */
export function oilGenericDatesBeforeFirstChange(block: AutoRecordsBlockState): string[] {
  const first = buildOilChangeIntervalSeries(chartRowsToServiceWorks(resolveOilIntervalChartRows(block))).points[0];
  const firstMs = first ? parseDotOrIsoDateToMs(first.date) || 0 : 0;
  const before = dealerOilIntervalSourceRows(block).filter((r) => {
    const ms = parseDotOrIsoDateToMs(r.date) || 0;
    return ms > 0 && ms < firstMs && isGenericDealerRecordWork(r.works);
  });
  return [...new Set(before.map((r) => r.date.trim()))];
}

/** Tas pats periods dīlera blokam (koda šablonam un AI faktu lapām - viens skaitlis visur). */
export function oilTailSpanForBlock(block: AutoRecordsBlockState): OilTailSpan | null {
  return oilTailSpan(
    buildOilChangeIntervalSeries(chartRowsToServiceWorks(resolveOilIntervalChartRows(block))),
    dealerOilIntervalSourceRows(block),
  );
}

/**
 * Periods pēc pēdējās fiksētās eļļas maiņas līdz pēdējam dīlera ierakstam (BF 27.11, S4 (4)) - ja dīleris
 * auto redzēja, bet eļļas maiņa nav fiksēta ilgāk par OEM, tas ir tāds pats pārsniegums kā starp maiņām.
 * Ja eļļas maiņu nav vispār - periods no pirmā līdz pēdējam dīlera ierakstam (piem. Toyota tikai «Apkope /
 * Lielā apkope»). Vispārīgie ieraksti periodā (ieskaitot pēdējo) - 2. piebildei. Bez OEM - nekas.
 */
function tailExceededInterval(
  series: ReturnType<typeof buildOilChangeIntervalSeries>,
  sourceRows: readonly AutoRecordsServiceWorkRow[],
  oem: OemOilInterval | null,
  flexible = false,
): OilExceededInterval | null {
  if (!oem) return null;
  const span = oilTailSpan(series, sourceRows);
  if (!span) return null;
  const overKm = span.km != null && span.km > oem.km + oilIntervalKmTolerance(oem.km);
  // Mainīgs intervāls (Nils 03.12): laiks ir orientējošs - pārsniegums tikai pēc km.
  const overMonths = !flexible && span.months != null && oem.months != null && span.months > oem.months;
  if (!overKm && !overMonths) return null;
  return {
    fromDate: span.fromDate,
    toDate: span.toDate,
    genericDates: span.genericDates,
    ...(span.hasOilChange
      ? { afterLastChange: { fromKm: span.fromKm, toKm: span.toKm, km: span.km, months: span.months } }
      : {}),
  };
}

/** Bez ražotāja mēnešu normas - garš periods bez ierakstiem ir vairāk par 24 mēnešiem. */
const NO_RECORDS_DEFAULT_MONTHS = 24;

/**
 * 01.12 (A1, Nils): pēc pēdējā dīlera ieraksta līdz šodienai ierakstu nav ilgāk par ražotāja intervālu
 * (mēneši) - komentārā piebilde, ka apkopes un eļļas maiņas var būt veiktas ārpus oficiālā servisa.
 */
function noRecordsSinceInterval(
  sourceRows: readonly AutoRecordsServiceWorkRow[],
  oem: OemOilInterval | null,
  nowMs: number,
): OilExceededInterval | null {
  const dated = sourceRows
    .filter((r) => (r.date ?? "").trim() && !isImpossibleFutureDate(r.date))
    .map((r) => ({ date: r.date.trim(), ms: parseDotOrIsoDateToMs(r.date) || 0 }))
    .filter((x) => x.ms > 0)
    .sort((a, b) => a.ms - b.ms);
  const last = dated.at(-1);
  if (!last) return null;
  const months = monthsBetweenMs(last.ms, nowMs);
  const limit = oem?.months ?? NO_RECORDS_DEFAULT_MONTHS;
  if (months == null || months <= limit) return null;
  return { fromDate: last.date, toDate: "", genericDates: [], noRecordsSince: true };
}

/**
 * Iespējamās eļļas maiņas (eļļas filtra korpuss), kas ir pārsniegtā perioda iekšpusē (Nils 27.11):
 * tās pārsniegumu neaizver, bet 3. piebilde tās nosauc («iespējams, veikta arī eļļas maiņa, bet tas nav
 * pierādīts»). Periods bez beigu datuma (pēc pēdējās maiņas) - līdz šodienai.
 */
function withPossibleOilDates(
  intervals: OilExceededInterval[],
  series: OilChangeIntervalSeries,
): OilExceededInterval[] {
  const possible = (series.possiblePoints ?? [])
    .map((p) => ({ date: p.date, ms: parseDotOrIsoDateToMs(p.date) || 0 }))
    .filter((p) => p.ms > 0);
  if (possible.length === 0) return intervals;
  return intervals.map((iv) => {
    const fromMs = parseDotOrIsoDateToMs(iv.fromDate) || 0;
    const toMs = parseDotOrIsoDateToMs(iv.toDate) || 0;
    if (!fromMs) return iv;
    const possibleDates = possible
      .filter((p) => p.ms > fromMs && (!toMs || p.ms <= toMs))
      .map((p) => p.date);
    return possibleDates.length > 0 ? { ...iv, possibleDates } : iv;
  });
}

/**
 * Pārsniegtie eļļas intervāli piebildēm (`ensureOilIntervalNotes`). Vienmēr pret OEM -
 * arī ja adminā izslēgta pārsniegumu iekrāsošana (likums attiecas uz faktu, ne krāsu).
 * `oemText` - ja OEM jāņem no jauna (vēl nesaglabāta) komentāra teksta; tas pats teksts ir arī
 * `claimText` (ko saka komentārs), ja nav dots atsevišķi.
 *
 * BF 27.11 (S4): (1) ja teksts apgalvo pārsniegumu, bet km pielaide (3 % / 750 km) to slēpj (30 405 pret
 * 30 000 km), pielaidi saskaņo ar tekstu - pārsniegums skaitās bez pielaides; ja kods pārsniegumu nerod
 * vispār (piem. eļļas rindas nav atpazītas), 1. piebilde tomēr ir, jo teksts to apgalvo.
 * (4) periods pēc pēdējās eļļas maiņas līdz pēdējam dīlera ierakstam arī tiek vērtēts.
 */
export function oilExceededIntervalsForBlock(
  block: AutoRecordsBlockState,
  opts?: { oemText?: string; claimText?: string; nowMs?: number },
): OilExceededInterval[] {
  const base = oilExceededIntervalsCore(block, opts);
  // Periods līdz šodienai - tikai, ja izsaucējs dod „šodienu” (komentāra ģenerēšana / PDF), lai rezultāts būtu noteikts.
  const nowMs = opts?.nowMs;
  if (nowMs == null) return base;
  const oem =
    opts?.oemText != null
      ? (resolveOilIntervalOem({ ...block, oilChangeIntervalNotes: opts.oemText }) ?? resolveOilIntervalOem(block))
      : resolveOilIntervalOem(block);
  const since = noRecordsSinceInterval(dealerOilIntervalSourceRows(block), oem, nowMs);
  return since ? [...base, since] : base;
}

function oilExceededIntervalsCore(
  block: AutoRecordsBlockState,
  opts?: { oemText?: string; claimText?: string },
): OilExceededInterval[] {
  const rows = chartRowsToServiceWorks(resolveOilIntervalChartRows(block));
  const oem =
    opts?.oemText != null
      ? (resolveOilIntervalOem({ ...block, oilChangeIntervalNotes: opts.oemText }) ??
        resolveOilIntervalOem(block))
      : resolveOilIntervalOem(block);
  const sourceRows = dealerOilIntervalSourceRows(block);
  const flexibleInterval = oilIntervalIsFlexibleForBlock(block);
  const series = buildOilChangeIntervalSeries(rows, oem, { flexibleInterval });
  const out = findExceededOilIntervals(series, sourceRows);
  const tail = tailExceededInterval(series, sourceRows, oem, flexibleInterval);
  if (tail) out.push(tail);
  if (out.length > 0) return withPossibleOilDates(out, series);
  // 06.12: bez ražotāja intervāla nav ar ko salīdzināt - nekāda «pārsniedz» piebilde.
  if (!oem) return out;
  const claim = opts?.claimText ?? opts?.oemText ?? block.oilChangeIntervalNotes ?? "";
  if (!oilTextClaimsExceeded(claim)) return out;
  const strictSeries = buildOilChangeIntervalSeries(rows, oem, { kmTolerance: 0, flexibleInterval });
  const strict = findExceededOilIntervals(strictSeries, sourceRows);
  if (strict.length > 0) return withPossibleOilDates(strict, strictSeries);
  // Teksts saka «pārsniedz», kods periodu nenosaka - 1. piebilde vienalga (bez 2. piebildes datumiem).
  return [{ fromDate: "", toDate: "", genericDates: [] }];
}

/**
 * AI «Ražotāja intervāls: nav droši zināms», bet kodā ir ražotāja / dzinēja saimes noklusējums
 * (BMW dīzeļi 30 000 km / 24 mēn.) -> pirmā rinda ar šo intervālu (tā pati vērtība, ko lieto tabula).
 */
export function applyDefaultOemLine(block: AutoRecordsBlockState, text: string): string {
  if (block.oilIntervalChart?.oemKm != null) return text;
  const own = vehicleOwnOilInterval(block);
  // 06.12: dīlera servisa plāns (26.12: arī komplektācijas opcija) ir pārāks par AI uzrakstīto skaitli.
  if (own) {
    const caption = formatOemOilCaption(own.oem);
    if (OEM_UNKNOWN_LINE_RE.test(text ?? "")) return text.replace(OEM_UNKNOWN_LINE_RE, caption);
    return (text ?? "").replace(OEM_CAPTION_ANY_RE, caption);
  }
  // 06.12 (LAW): ja ražotāja intervāls nav droši zināms - AI skaitli nerādām.
  if (oilOemUnknownForBlock(block)) {
    return (text ?? "").replace(OEM_CAPTION_ANY_RE, OEM_UNKNOWN_CAPTION_LV);
  }
  // Nils 13.12 (06.12 LAW): «nav droši zināms» paliek - VAG/BMW 30 000 km / 24 mēn. tā vietā neliekam;
  // tikai Nila noteiktā Toyota/Lexus norma (15 000 km / 12 mēn.).
  if (!OEM_UNKNOWN_LINE_RE.test(text ?? "")) return text;
  const certain = certainDefaultOemOilIntervalForVehicle(vehicleHintsForBlock(block));
  return certain ? text.replace(OEM_UNKNOWN_LINE_RE, formatOemOilCaption(certain)) : text;
}

export const OEM_UNKNOWN_CAPTION_LV = "Ražotāja intervāls: nav droši zināms.";
/** Pirmā rinda ar skaitli: «Ražotāja intervāls: 30 000 km / 24 mēn.», «… mainīgs: 15 000 līdz 30 000 km.». */
const OEM_CAPTION_ANY_RE =
  /Ražotāja intervāls(?:\s+mainīgs)?:\s*[\d\s\u00a0]+(?:\s*(?:-|līdz)\s*[\d\s\u00a0]+)?\s*km(?:\s*(?:\/|,|un|vai)\s*\d+\s*mēn\.?)?(?:\s*vai mainīgais līdz\s*[\d\s ]+km\s*\/\s*\d+\s*mēn\.?)?\.?/i;

/** Pirmo rindu «Ražotāja intervāls: …» (skaitlis vai «nav droši zināms») aizvieto ar pārbaudīto. */
export function replaceOemOilCaption(text: string, caption: string): string {
  return text.replace(OEM_UNKNOWN_LINE_RE.test(text) ? OEM_UNKNOWN_LINE_RE : OEM_CAPTION_ANY_RE, caption);
}

/**
 * Eļļas komentārs ar obligātajām piebildēm (Nils 26.11.2026).
 * BEV (Nils 27.11.2026): eļļas maiņas rindkopas izmet, piebildes nepievieno, pirmā rinda
 * «Ražotāja intervāls: nav piemērojams (elektroauto, KODS).».
 */
export function oilIntervalNotesWithRequiredNotes(
  block: AutoRecordsBlockState,
  text: string,
  lang?: OilNoteLang | null,
  opts?: { bev?: boolean; engineCode?: string | null; nowMs?: number },
): string {
  if (!(text ?? "").trim()) return text ?? "";
  const bev = opts?.bev ?? oilBlockIsBev(block, { oilText: text });
  if (bev) {
    const code = opts?.engineCode ?? block.outvinReport?.vehicleInfo?.engineCode ?? "";
    return stripOilChangeContentForBev(normalizeBevOemLine(replaceOilStepWordingLv(text), code));
  }
  const worded = applyDefaultOemLine(block, replaceOilStepWordingLv(text));
  const intervals = oilExceededIntervalsForBlock(block, { oemText: worded, nowMs: opts?.nowMs });
  return ensureOilIntervalNotes(worded, intervals, lang ?? detectOilNoteLang(worded));
}
