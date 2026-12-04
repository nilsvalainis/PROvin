/**
 * Toyota / Lexus «Mazā apkope» / «Lielā apkope» = dzinēja eļļas + eļļas filtra maiņa (Nils 03.12.2026).
 * Avots: Lexus UK «a minor service involves an oil and filter change and a thorough inspection»;
 * Lexus LV «servisā ietilpst ... smērvielu un filtru maiņa». Elektroauto (BEV: UX 300e, bZ4X, RZ) - nē.
 *
 * Šādas rindas pirms eļļas analīzes saņem piezīmi «pēc ražotāja apkopes programmas» (LV/EN/RU/DE) ar
 * eļļas maiņas formulējumu - tad visa esošā eļļas loģika (tabula, intervāli, AI fakti, signāli) tās
 * atpazīst kā eļļas maiņu. Citām markām (BMW u.c.) nekas nemainās.
 */
import type { AutoRecordsServiceWorkRow } from "@/lib/auto-records-service-works";
import { foldOilWorkText, hasOilScheduleNote, isEngineOilChangeWork } from "@/lib/oil-change-intervals";
import { isBatteryElectricVehicle } from "@/lib/vehicle-bev";

/** Toyota / Lexus VIN WMI (JT* Japāna, SB1 UK, NMT Turcija, VNK Francija, MR0 Taizeme, AHT/MHF u.c.). TMB = Škoda, NAV. */
const TOYOTA_LEXUS_WMI_RE = /^(?:JT|SB1|NMT|VNK|MR0|MHF|AHT|6T1|4T[1-4]|5T[DF]|2T[123]|3TM|3TY|58A)/i;
const TOYOTA_LEXUS_MAKE_RE = /(?:^|[^\p{L}])(?:Toyota|Lexus)(?:[^\p{L}]|$)/iu;

/** Papildu BEV modeļi, ko `vehicle-bev` var nepazīt (bZ3 / bZ4X / bZ5, RZ 300e / 450e). */
const TOYOTA_BEV_MODEL_RE = /\bbz[345]x?\b|\brz\s?[34]\d0e\b|\bux\s?300e\b|\burban\s+cruiser\s+ev\b/i;

/** Pēc `foldOilWorkText` (bez garumzīmēm, mazie burti). */
const TOYOTA_MINOR_MAJOR_SERVICE_RE = new RegExp(
  [
    // LV: «Mazā apkope», «Lielā apkope», «Mazais / Lielais serviss», «Mazā tehniskā apkope»
    String.raw`(?:maz|liel)\p{L}*\s+(?:tehnisk\p{L}*\s+)?(?:apkop\p{L}*|servis\p{L}*)`,
    // EN
    String.raw`(?:intermediate|full|minor|major|small|big|large|basic)\s+(?:service|maintenance|inspection)(?![\p{L}])`,
    String.raw`periodic\s+(?:service|maintenance)(?![\p{L}])`,
    // DE (ß -> ss pēc fold)
    String.raw`(?:kleine?r?|grosse?r?)\s+(?:inspektion|wartung|service)(?![\p{L}])`,
    // RU: «малое ТО», «большое ТО», «малое/полное техобслуживание»
    String.raw`(?:мало\p{L}*|больш\p{L}*|средн\p{L}*|полн\p{L}*)\s+(?:то(?![\p{L}])|техобслуживан\p{L}*|техническ\p{L}*\s+обслуживан\p{L}*)`,
  ].join("|"),
  "u",
);

export type ToyotaOilScheduleLang = "lv" | "en" | "ru" | "de";

/** Eļļas maiņas formulējums + piezīme; satur «motor oil» / «eļļas maiņa» u.c., ko atpazīst `isEngineOilChangeWork`. */
const SCHEDULE_OIL_NOTE: Record<ToyotaOilScheduleLang, string> = {
  lv: "Motoreļļas un eļļas filtra maiņa (pēc ražotāja apkopes programmas)",
  en: "Engine oil and oil filter change (per manufacturer service schedule)",
  ru: "Engine oil change, замена моторного масла и масляного фильтра (по регламенту производителя)",
  de: "Motoröl- und Ölfilterwechsel (gemäß Herstellerwartungsplan)",
};

export function isToyotaLexusMinorMajorService(works: string): boolean {
  const folded = foldOilWorkText(works ?? "");
  return Boolean(folded) && TOYOTA_MINOR_MAJOR_SERVICE_RE.test(folded);
}

function noteLangOf(works: string): ToyotaOilScheduleLang {
  if (/[Ѐ-ӿ]/.test(works)) return "ru";
  const f = foldOilWorkText(works);
  if (/\b(?:kleine?r?|grosse?r?)\s+(?:inspektion|wartung|service)/.test(f)) return "de";
  if (/\b(?:intermediate|full|minor|major|small|big|large|basic|periodic)\s+(?:service|maintenance|inspection)/.test(f)) return "en";
  return "lv";
}

export type ToyotaOilVehicleHints = {
  vin?: string | null;
  /** Marka / modelis / apraksti. */
  descriptions?: readonly (string | null | undefined)[];
  fuel?: readonly (string | null | undefined)[];
  engineCodes?: readonly (string | null | undefined)[];
  oilText?: string | null;
};

export function isToyotaLexusVehicle(h: ToyotaOilVehicleHints): boolean {
  const vin = (h.vin ?? "").trim();
  if (TOYOTA_LEXUS_WMI_RE.test(vin)) return true;
  return (h.descriptions ?? []).some((d) => TOYOTA_LEXUS_MAKE_RE.test(d ?? ""));
}

/** Vai šim auto «Mazā / Lielā apkope» skaita kā eļļas maiņu: Toyota/Lexus un NAV elektroauto. */
export function toyotaServiceCountsAsOilChange(h: ToyotaOilVehicleHints): boolean {
  if (!isToyotaLexusVehicle(h)) return false;
  const models = (h.descriptions ?? []).filter((d): d is string => typeof d === "string");
  if (models.some((m) => TOYOTA_BEV_MODEL_RE.test(m))) return false;
  return !isBatteryElectricVehicle({
    fuel: h.fuel,
    engineCodes: h.engineCodes,
    models,
    oilText: h.oilText,
  });
}

/**
 * Toyota/Lexus «Mazā/Lielā apkope» rindām pievieno eļļas maiņas piezīmi «pēc ražotāja apkopes programmas».
 * Rindas, kas jau ir eļļas maiņa vai jau ar piezīmi, un visas rindas ne-Toyota/BEV auto - nemainās.
 */
export function tagToyotaLexusServiceOilRows(
  rows: readonly AutoRecordsServiceWorkRow[],
  hints: ToyotaOilVehicleHints | null | undefined,
): AutoRecordsServiceWorkRow[] {
  if (!hints || !toyotaServiceCountsAsOilChange(hints)) return [...rows];
  return rows.map((r) => {
    const works = r.works ?? "";
    if (!isToyotaLexusMinorMajorService(works) || hasOilScheduleNote(works) || isEngineOilChangeWork(works)) return r;
    return { ...r, works: `${works.trim()}. ${SCHEDULE_OIL_NOTE[noteLangOf(works)]}` };
  });
}

/** Minimāla bloka forma (pilns `AutoRecordsBlockState` vai `DealerFactsAutoRecords` ar papildlaukiem). */
export type ToyotaOilBlockLike = {
  oilChangeIntervalNotes?: string | null;
  outvinReport?: {
    vehicleInfo?: {
      vinCode?: string | null;
      model?: string | null;
      modelSeries?: string | null;
      modelCode?: string | null;
      developmentCode?: string | null;
      fuel?: string | null;
      engineCode?: string | null;
    } | null;
  } | null;
  oneautoIngest?: { lastFetchedVin?: string | null; results?: unknown } | null;
};

function oneautoStrings(block: ToyotaOilBlockLike, keyRe: RegExp): string[] {
  const out: string[] = [];
  const results = block.oneautoIngest?.results;
  if (!results || typeof results !== "object") return out;
  for (const row of Object.values(results as Record<string, unknown>)) {
    const payload = (row as { payload?: unknown } | undefined)?.payload as { result?: unknown } | null | undefined;
    const result = payload && typeof payload === "object" ? payload.result : null;
    if (!result || typeof result !== "object" || Array.isArray(result)) continue;
    for (const [k, v] of Object.entries(result as Record<string, unknown>)) {
      if (typeof v === "string" && keyRe.test(k)) out.push(v);
    }
  }
  return out;
}

export function toyotaOilHintsFromBlock(block: ToyotaOilBlockLike | null | undefined): ToyotaOilVehicleHints | null {
  if (!block) return null;
  const vi = block.outvinReport?.vehicleInfo;
  return {
    vin: vi?.vinCode || block.oneautoIngest?.lastFetchedVin || "",
    descriptions: [
      vi?.model,
      vi?.modelSeries,
      vi?.modelCode,
      vi?.developmentCode,
      ...oneautoStrings(block, /desc|make|manufacturer|brand|model|derivative|variant/i),
    ],
    fuel: [vi?.fuel, ...oneautoStrings(block, /fuel/i)],
    engineCodes: [vi?.engineCode, ...oneautoStrings(block, /engine/i)],
    oilText: block.oilChangeIntervalNotes ?? "",
  };
}

/** Ērtība: pievieno piezīmi rindām pēc bloka auto datiem. */
export function tagToyotaLexusServiceOilRowsForBlock(
  rows: readonly AutoRecordsServiceWorkRow[],
  block: ToyotaOilBlockLike | null | undefined,
): AutoRecordsServiceWorkRow[] {
  return tagToyotaLexusServiceOilRows(rows, toyotaOilHintsFromBlock(block));
}
