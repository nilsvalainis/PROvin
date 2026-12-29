/**
 * Vienota agregātu zināšanu meklēšana (Nils 29.12.2026: «ja zināšanu listē nav motora kods, sistēmai pašai jāmeklē…
 * nekad ‘nav zināms’ tikai tāpēc, ka koda nav bāzē»).
 *
 * Četras bāzes: `data/kb/*.yaml` (KB), `lib/unit-facts/facts.ts` (fakti), `lib/unit-facts/timing-drive.ts` (sadales
 * tabula), `lib/provin-aggregate-case-rules.ts` (pakas). Meklēšanas secība (`POWERTRAIN_LOOKUP_ORDER`):
 *  1. KB pēc precīza koda;
 *  2. KB pēc aliasa / varianta;
 *  3. KB pēc koda ģimenes prefiksa (N57D30O1 -> N57D30);
 *  4. ģimene no sadales tabulas (tā paša ieraksta citi kodi / ģimenes nosaukums) -> KB;
 *  5. ģimene no faktu bāzes (tā paša fakta citi kodi) -> KB;
 *  6. aizstājējs pēc markas + degvielas + tilpuma + jaudas + gadiem (`FAMILY_PROXY_RULES`) -> KB;
 *  7. pakas pēc pirkstu nospieduma (kods vai kW + cm³ + gads).
 * Viss deterministiski, bez AI izsaukuma. Ja nekas nav atrasts - promptam iet IDENTIFIKĀCIJAS LAPA (tas pats AI solis
 * nosauc ticamāko dzinēju / kārbu ar ticamības pakāpi).
 */
import "server-only";

import { findProvinKbEntry, kbEntryCodes, compactKbCode, loadProvinKbCatalog, type ProvinKbEntry } from "@/lib/provin-kb";
import { UNIT_FACTS } from "@/lib/unit-facts/facts";
import { findTimingDriveEntry, normalizeEngineCode, type TimingDriveEntry } from "@/lib/unit-facts/timing-drive";
import { selectAggregateCasePacks } from "@/lib/provin-aggregate-case-rules";
import type { VehicleReportFingerprint } from "@/lib/admin-vehicle-report-fingerprint";

export const POWERTRAIN_LOOKUP_ORDER = [
  "kb_code",
  "kb_alias",
  "kb_prefix",
  "family_timing_table",
  "family_unit_facts",
  "proxy_make_fuel_cm3_kw_years",
  "aggregate_packs",
] as const;

export type PowertrainLookupStep = (typeof POWERTRAIN_LOOKUP_ORDER)[number];

/** code / alias = precīzi; family = pēc ģimenes; proxy = pēc tilpuma / jaudas / gadiem. */
export type KnowledgeMatch = "code" | "alias" | "family" | "proxy";

export type KbHit = { entry: ProvinKbEntry; match: KnowledgeMatch; step: PowertrainLookupStep; via: string };

export type PowertrainLookupInput = {
  engineCode?: string | null;
  engineCandidates?: readonly string[];
  gearboxCode?: string | null;
  makeModel?: string | null;
  fuel?: "petrol" | "diesel" | "electric" | "hybrid" | "lpg" | "unknown" | null;
  displacementCm3?: number | null;
  powerKw?: number | null;
  year?: number | null;
  /** Pakām (7. solis); ja nav - pakas netiek meklētas. */
  fingerprint?: VehicleReportFingerprint | null;
};

export type PowertrainKnowledge = {
  engineCode: string;
  engineKb: KbHit | null;
  gearboxKb: KbHit | null;
  timingEntry: TimingDriveEntry | null;
  unitFactIds: string[];
  packIds: string[];
  /** Aizstājēja kandidāti (ģimenes), ja kods nav zināms. */
  proxyCandidates: string[];
  /** Kādi soļi tika izmēģināti (adminam / žurnālam). */
  trace: string[];
};

type CatalogArg = ProvinKbEntry[] | undefined;

/** KB ieraksts 1.-3. solī (precīzs kods, alias / variants, prefikss). */
export function findKbByCode(code: string, catalog: CatalogArg = undefined): KbHit | null {
  const cat = catalog ?? loadProvinKbCatalog();
  const q = compactKbCode(code);
  if (q.length < 2) return null;
  for (const e of cat) {
    if (compactKbCode(e.code) === q) return { entry: e, match: "code", step: "kb_code", via: code };
  }
  for (const e of cat) {
    if (kbEntryCodes(e).some((k) => compactKbCode(k) === q)) return { entry: e, match: "alias", step: "kb_alias", via: code };
  }
  const pre = findProvinKbEntry(code, cat);
  return pre ? { entry: pre, match: "family", step: "kb_prefix", via: code } : null;
}

/**
 * 6. solis: ģimene pēc markas + degvielas + tilpuma + jaudas + gadiem. Tikai ieraksti, kas ir KB (konservatīvi:
 * pārklājuma gados abas ģimenes ir kandidāti). Jauns ieraksts - tikai ar KB ierakstu.
 */
export type FamilyProxyRule = {
  kbCode: string;
  make: RegExp;
  fuel: "diesel" | "petrol";
  cm3: [number, number];
  kw?: [number, number];
  years: [number, number];
};

export const FAMILY_PROXY_RULES: readonly FamilyProxyRule[] = [
  { kbCode: "EA189", make: /\b(?:VW|VOLKSWAGEN|AUDI|SKODA|ŠKODA|SEAT)\b/i, fuel: "diesel", cm3: [1950, 1990], kw: [80, 130], years: [2007, 2015] },
  { kbCode: "EA288", make: /\b(?:VW|VOLKSWAGEN|AUDI|SKODA|ŠKODA|SEAT|CUPRA)\b/i, fuel: "diesel", cm3: [1950, 1990], kw: [80, 176], years: [2012, 2026] },
  { kbCode: "3.0 TDI V6", make: /\b(?:VW|VOLKSWAGEN|AUDI|PORSCHE)\b/i, fuel: "diesel", cm3: [2900, 3000], years: [2004, 2026] },
  { kbCode: "N47D20", make: /\bBMW\b/i, fuel: "diesel", cm3: [1950, 2000], years: [2007, 2015] },
  { kbCode: "B47D20", make: /\bBMW\b/i, fuel: "diesel", cm3: [1950, 2000], years: [2014, 2026] },
  { kbCode: "M57D30", make: /\bBMW\b/i, fuel: "diesel", cm3: [2900, 3000], years: [1998, 2010] },
  { kbCode: "N57D30", make: /\bBMW\b/i, fuel: "diesel", cm3: [2900, 3000], years: [2008, 2018] },
  { kbCode: "OM651", make: /\bMERCEDES|\bMB\b/i, fuel: "diesel", cm3: [2100, 2200], years: [2008, 2019] },
  { kbCode: "D5244", make: /\bVOLVO\b/i, fuel: "diesel", cm3: [2350, 2450], years: [2001, 2016] },
];

export function proxyFamilyCandidates(input: PowertrainLookupInput): string[] {
  const make = input.makeModel ?? "";
  const fuel = input.fuel === "hybrid" ? null : input.fuel;
  const cm3 = input.displacementCm3 ?? null;
  if (!make.trim() || !fuel || cm3 == null) return [];
  return FAMILY_PROXY_RULES.filter((r) => {
    if (r.fuel !== fuel || !r.make.test(make)) return false;
    if (cm3 < r.cm3[0] || cm3 > r.cm3[1]) return false;
    if (r.kw && input.powerKw != null && (input.powerKw < r.kw[0] || input.powerKw > r.kw[1])) return false;
    if (input.year != null && (input.year < r.years[0] || input.year > r.years[1])) return false;
    return true;
  }).map((r) => r.kbCode);
}

/** Vienotā meklēšana pēc `POWERTRAIN_LOOKUP_ORDER`. */
export function lookupPowertrainKnowledge(input: PowertrainLookupInput, catalog: CatalogArg = undefined): PowertrainKnowledge {
  const cat = catalog ?? loadProvinKbCatalog();
  const code = normalizeEngineCode(input.engineCode);
  const trace: string[] = [];
  let engineKb: KbHit | null = null;

  const codes = [code, ...(input.engineCandidates ?? []).map(normalizeEngineCode)].filter((c) => c.length >= 3);
  for (const c of codes) {
    engineKb = findKbByCode(c, cat);
    if (engineKb) break;
  }
  trace.push(engineKb ? `${engineKb.step}: ${engineKb.entry.code} (${engineKb.via})` : `kb_code/kb_alias/kb_prefix: ${codes.join(", ") || "koda nav"} - nav`);

  const timingEntry = code ? findTimingDriveEntry(code) : null;
  if (!engineKb && timingEntry) {
    for (const sib of [...timingEntry.codes, ...(timingEntry.prefixes ?? []), ...timingEntry.family.split(/\s+/)]) {
      const hit = findKbByCode(sib, cat);
      if (hit) {
        engineKb = { ...hit, match: "family", step: "family_timing_table", via: `${code} -> ${timingEntry.family}` };
        break;
      }
    }
    trace.push(`family_timing_table: ${timingEntry.family}${engineKb ? ` -> ${engineKb.entry.code}` : " - KB nav"}`);
  }

  const facts = code ? UNIT_FACTS.filter((f) => f.codes.some((c) => normalizeEngineCode(c) === code)) : [];
  if (!engineKb && facts.length > 0) {
    outer: for (const f of facts) {
      for (const sib of f.codes) {
        if (normalizeEngineCode(sib) === code) continue;
        const hit = findKbByCode(sib, cat);
        if (hit) {
          engineKb = { ...hit, match: "family", step: "family_unit_facts", via: `${code} -> fakts ${f.id}` };
          break outer;
        }
      }
    }
    trace.push(`family_unit_facts: ${facts.map((f) => f.id).join(", ")}${engineKb ? ` -> ${engineKb.entry.code}` : " - KB nav"}`);
  }

  const proxyCandidates = engineKb ? [] : proxyFamilyCandidates(input);
  if (!engineKb && proxyCandidates.length > 0) {
    const hit = findKbByCode(proxyCandidates[0]!, cat);
    if (hit) {
      engineKb = {
        ...hit,
        match: "proxy",
        step: "proxy_make_fuel_cm3_kw_years",
        via: [input.displacementCm3 ? `${input.displacementCm3} cm³` : "", input.powerKw ? `${input.powerKw} kW` : "", input.fuel ?? "", input.year ? String(input.year) : ""]
          .filter(Boolean)
          .join(", "),
      };
    }
    trace.push(`proxy: ${proxyCandidates.join(" / ")}`);
  }

  const gearboxKb = input.gearboxCode?.trim() ? findKbByCode(input.gearboxCode, cat) : null;
  const packIds = input.fingerprint
    ? selectAggregateCasePacks(input.fingerprint).map((p) => p.id).filter((id) => id !== "generic_ice_import")
    : [];
  if (packIds.length > 0) trace.push(`aggregate_packs: ${packIds.join(", ")}`);

  return {
    engineCode: code,
    engineKb,
    gearboxKb,
    timingEntry,
    unitFactIds: facts.map((f) => f.id),
    packIds,
    proxyCandidates,
    trace,
  };
}

/** KB mezglu nosaukumi pamatojumam (faults + next_100k_focus + otrā piedziņa). */
export function kbComponentsOf(k: PowertrainKnowledge): string[] {
  const out: string[] = [];
  for (const hit of [k.engineKb, k.gearboxKb]) {
    if (!hit) continue;
    out.push(...hit.entry.faults.map((f) => f.component));
    const focus = hit.entry.raw.next_100k_focus;
    if (Array.isArray(focus)) out.push(...focus.map(String));
    const sec = hit.entry.raw.timing_secondary;
    if (sec && typeof sec === "object" && !Array.isArray(sec)) {
      const c = String((sec as Record<string, unknown>).component ?? "").trim();
      if (c) out.push(c);
    }
  }
  return out.filter((s) => s.trim());
}

export type IdentificationSheetInput = {
  makeModel?: string | null;
  firstRegistration?: string | null;
  year?: number | null;
  displacementCm3?: number | null;
  powerKw?: number | null;
  fuelLv?: string | null;
  engineCode?: string | null;
  gearboxLabel?: string | null;
  gearboxCode?: string | null;
  drive?: string | null;
  latestKm?: number | null;
};

const fmtKm = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

/**
 * Prompta bloks: (1) KB ieraksts «atrasts pēc ģimenes / aizstājēja» ar atzīmi; (2) IDENTIFIKĀCIJAS LAPA, ja precīzā
 * koda KB nav. Tukšs, ja KB atrasts pēc precīza koda (to jau dod kartes KB bloks).
 */
export function formatPowertrainKnowledgeForPrompt(k: PowertrainKnowledge, sheet: IdentificationSheetInput): string {
  const exact = k.engineKb && (k.engineKb.step === "kb_code" || k.engineKb.step === "kb_alias" || k.engineKb.step === "kb_prefix");
  if (exact) return "";
  const parts: string[] = [];
  if (k.engineKb) {
    const e = k.engineKb.entry;
    parts.push(
      `ZINĀŠANU BĀZE - ATRASTS PĒC ${k.engineKb.match === "proxy" ? "TILPUMA / JAUDAS / GADIEM" : "ĢIMENES"} (${k.engineKb.via}): ${e.code}. ` +
        "Precīzais kods šim ierakstam nav apstiprināts - riskus raksti kā šīs ģimenes riskus un nedrošo atzīmē («visticamāk», «ja dzinējs ir …»).\n" +
        JSON.stringify({
          code: e.code,
          status: e.status,
          faults: e.faults.map((f) => ({ component: f.component, probability: f.probability, impact: f.impact, note: f.note })),
          not_typical: e.not_typical,
          next_100k_focus: e.raw.next_100k_focus ?? [],
        }),
    );
  }
  const val = (v: string | number | null | undefined, empty = "nav datos") => (v == null || String(v).trim() === "" ? empty : String(v).trim());
  const engine = [
    sheet.displacementCm3 ? `${(sheet.displacementCm3 / 1000).toFixed(1)} l (${sheet.displacementCm3} cm³)` : "",
    sheet.powerKw ? `${sheet.powerKw} kW` : "",
    sheet.fuelLv?.trim() ?? "",
  ]
    .filter(Boolean)
    .join(", ");
  parts.push(
    [
      "AGREGĀTA IDENTIFIKĀCIJAS LAPA (kods sastādījis no datiem; precīzā dzinēja koda zināšanu bāzē nav):",
      `- Marka, modelis: ${val(sheet.makeModel)}`,
      `- Paaudze / gadi: ${val(sheet.year ?? sheet.firstRegistration)}`,
      `- Dzinējs: ${val(engine)}; kods: ${val(sheet.engineCode)}`,
      `- Kārba: ${val(sheet.gearboxLabel)}; kods: ${val(sheet.gearboxCode)}`,
      `- Piedziņa: ${val(sheet.drive)}`,
      `- Nobraukums: ${sheet.latestKm != null ? `${fmtKm(sheet.latestKm)} km` : "nav datos"}`,
      k.proxyCandidates.length > 0 ? `- Ģimenes kandidāti pēc tilpuma / jaudas / gadiem: ${k.proxyCandidates.join(", ")}` : "",
      "UZDEVUMS: no šiem datiem nosauc ticamāko dzinēju un kārbu (1-2 kandidāti) ar ticamības pakāpi: A - fakts datos, B - šīs paaudzes agregātiem raksturīgs, C - nosacīti («ja dzinējs ir …»). Raksti šī un radniecīgo tās paaudzes agregātu tipiskos riskus. Nedrošo atzīmē kā iespējamu, bet sadaļu NEIZLAID tikai tāpēc, ka koda nav zināšanu bāzē. Izsecināto kodu neraksti tā, it kā tas būtu nolasīts reģistrā.",
    ]
      .filter(Boolean)
      .join("\n"),
  );
  return parts.join("\n\n");
}
