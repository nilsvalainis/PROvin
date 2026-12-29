/**
 * Nils 29.12 (3B): ja kods ražotāja eļļas intervālu nezina, pirms «nav droši zināms» to meklē Eiropas avotos.
 *
 * Divi neatkarīgi modeļi ar meklēšanu nosauc intervālu + avotu URL. Skaitli lieto TIKAI, ja abi nosauc vienu un to
 * pašu km un katram ir vismaz viens avots. Citādi paliek «nav droši zināms» (06.12 LAW: neizdomājam).
 *
 * Tīrs fails: AI izsaukumi nāk caur `generate` parametriem (testos - viltoti ģeneratori). VIN ārā nesūta.
 */
import { extractJsonObject } from "@/lib/admin-ai-technical-risk-map-types";
import type { OemOilInterval } from "@/lib/oem-oil-interval";
import type { VerifyGenerate } from "@/lib/tech-risk-verify";

export type OemOilVehicle = {
  makeModel: string;
  engineCode: string;
  year: number | null;
  fuel: string;
  displacementCm3: string;
};

export type OemOilAnswer = {
  model: string;
  oem: OemOilInterval | null;
  sources: { title: string; url: string }[];
  error?: string;
};

export type OemOilLookup = {
  key: string;
  vehicle: OemOilVehicle;
  /** `null` - modeļi nesakrīt vai avota nav. */
  oem: OemOilInterval | null;
  answers: OemOilAnswer[];
  checkedAt: string;
};

export const OEM_OIL_LOOKUP_SYSTEM = `You look up ONE fact for a used-car report: the MANUFACTURER's engine oil change interval for the given car, EUROPEAN market specification.
Search the web in English and in the manufacturer's main European languages (German, French, Italian, Swedish etc.). Prefer: owner's manual / service booklet, manufacturer's European websites, dealer service schedules, European oil makers' and parts makers' recommendation databases.
Rules:
- Exactly this engine and model year. Do not use another generation, another fuel or a US / Asian market schedule. Never convert a US mileage interval.
- Normal driving conditions, as the manufacturer states it. Do NOT give independent mechanics' or forum advice to change oil more often.
- If the manufacturer uses a variable (condition based) interval: "km" = the official maximum, "km_min" = the official minimum if stated.
- "months" = the official time limit, null if you did not find it.
- If the sources disagree or you did not actually find it for this car, set "km" to null. A guess is worse than null.
Output ONLY JSON: {"km":30000,"km_min":null,"months":24,"sources":[{"title":"","url":"https://..."}]}
At most 3 sources, each a real URL you actually saw and that states this interval. No other text.`;

const VIN_RE = /\b[A-HJ-NPR-Z0-9]{17}\b/gi;
const clean = (s: string | null | undefined, max: number): string =>
  (s ?? "").replace(VIN_RE, " ").replace(/\s+/g, " ").trim().slice(0, max);

/** Auto apraksts meklēšanai vai `null`, ja datu par maz (tad atbilde būtu minējums). */
export function oemOilVehicle(input: {
  makeModel?: string | null;
  engineCode?: string | null;
  year?: number | null;
  fuel?: string | null;
  displacementCm3?: string | null;
}): OemOilVehicle | null {
  const v: OemOilVehicle = {
    makeModel: clean(input.makeModel, 80),
    engineCode: clean(input.engineCode, 24).toUpperCase(),
    year: input.year ?? null,
    fuel: clean(input.fuel, 24),
    displacementCm3: clean(input.displacementCm3, 8),
  };
  if (!v.makeModel || v.year == null) return null;
  return v.engineCode || (v.fuel && v.displacementCm3) ? v : null;
}

export function oemOilLookupKey(v: OemOilVehicle): string {
  const engine = v.engineCode.replace(/[^A-Z0-9]/g, "") || `${v.fuel}-${v.displacementCm3}`;
  return [v.makeModel, engine, String(v.year ?? "")].join("|").toLowerCase();
}

export function oemOilLookupPrompt(v: OemOilVehicle): string {
  return [
    `CAR: ${v.makeModel}`,
    v.year != null && `YEAR: ${v.year}`,
    v.engineCode && `ENGINE CODE: ${v.engineCode}`,
    v.displacementCm3 && `DISPLACEMENT: ${v.displacementCm3} cm3`,
    v.fuel && `FUEL: ${v.fuel}`,
    "MARKET: Europe",
    "Return the JSON now.",
  ]
    .filter(Boolean)
    .join("\n");
}

const inRange = (v: unknown, min: number, max: number): number | null =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null;

export function parseOemOilAnswer(raw: string, model: string): OemOilAnswer {
  const o = extractJsonObject(raw) as Record<string, unknown> | null;
  if (!o || typeof o !== "object") return { model, oem: null, sources: [], error: "invalid_json" };
  const sources = (Array.isArray(o.sources) ? o.sources : [])
    .slice(0, 3)
    .map((s) => (s && typeof s === "object" ? (s as Record<string, unknown>) : {}))
    .map((s) => ({ title: String(s.title ?? "").trim().slice(0, 160), url: String(s.url ?? "").trim() }))
    .filter((s) => /^https?:\/\/\S+$/i.test(s.url));
  const km = inRange(o.km, 3_000, 60_000);
  const kmMin = inRange(o.km_min, 3_000, 60_000);
  return {
    model,
    oem: km == null ? null : { km, kmMin: kmMin != null && kmMin < km ? kmMin : null, months: inRange(o.months, 6, 36) },
    sources,
  };
}

/** Kopīgais intervāls: km sakrīt un abiem ir avots. Mēneši un apakšējā robeža - tikai, ja arī tie sakrīt. */
export function agreedOemOilInterval(a: OemOilAnswer, b: OemOilAnswer): OemOilInterval | null {
  if (!a.oem || !b.oem || a.oem.km !== b.oem.km || a.sources.length === 0 || b.sources.length === 0) return null;
  return {
    km: a.oem.km,
    kmMin: a.oem.kmMin === b.oem.kmMin ? a.oem.kmMin : null,
    months: a.oem.months === b.oem.months ? a.oem.months : null,
  };
}

export type OemOilVerifier = { model: string; generate: VerifyGenerate };

export async function lookupOemOilWithTwoModels(input: {
  vehicle: OemOilVehicle;
  verifiers: readonly [OemOilVerifier, OemOilVerifier];
  nowIso?: string;
}): Promise<OemOilLookup> {
  const userPrompt = oemOilLookupPrompt(input.vehicle);
  const ask = async (m: OemOilVerifier): Promise<OemOilAnswer> => {
    try {
      return parseOemOilAnswer(await m.generate({ systemInstruction: OEM_OIL_LOOKUP_SYSTEM, userPrompt, maxTokens: 1500 }), m.model);
    } catch (e) {
      return { model: m.model, oem: null, sources: [], error: (e instanceof Error ? e.message : String(e)).slice(0, 160) };
    }
  };
  const [a, b] = await Promise.all([ask(input.verifiers[0]), ask(input.verifiers[1])]);
  return {
    key: oemOilLookupKey(input.vehicle),
    vehicle: input.vehicle,
    oem: agreedOemOilInterval(a, b),
    answers: [a, b],
    checkedAt: input.nowIso ?? new Date().toISOString(),
  };
}

/** Neatrastu atbildi pēc 30 dienām meklē no jauna; atrasta paliek. */
export const OEM_OIL_NOT_FOUND_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function oemOilLookupIsFresh(e: OemOilLookup, nowMs: number): boolean {
  return e.oem != null || nowMs - (Date.parse(e.checkedAt) || 0) < OEM_OIL_NOT_FOUND_TTL_MS;
}
