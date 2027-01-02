/**
 * Dzinēja tilpums un emisiju klase sludinājumam (tīra loģika).
 * Precīzs tilpums (cm3) ir tikai Auto1 / Openlane auto lapā un eCarsTrade kartītē.
 * Autobid dod tikai klasi «2.0» / «2.4», virsraksts - «2.0 D3»; tie ir litri, nevis cm3.
 * Volvo 5 cilindru dīzeļiem (1984 un 2400 cm3) 110 kW atšķir tikai tilpums vai Euro klase:
 * 110 kW + Euro 5 = 1984 (5 cil.), 110 kW + Euro 6 = 1969 (4 cil.).
 */

export type IrissEngineCcSource = "detail" | "card";
export type IrissEngineCheck = "cc_unknown" | "check_110" | "check_100";

/** Volvo 2.0 D 5 cilindru dzinējs (D3/D4 līdz 2014): 1984 cm3 ±2. */
export const IRISS_VOLVO_2_0_5CYL_CC: readonly [number, number] = [1982, 1986];

const CC_MIN = 600;
const CC_MAX = 8000;

function plausible(n: number): number | null {
  return Number.isFinite(n) && n >= CC_MIN && n <= CC_MAX ? Math.round(n) : null;
}

/**
 * «1,984 ccm», «1.984 cc», «1969 CC», «Engine size 1,984 cc», 1984 (skaitlis) -> cm3.
 * Tukšs skaitlis bez mērvienības tiek pieņemts tikai, ja visa vērtība ir tilpums.
 */
export function parseEngineCc(raw: unknown): number | null {
  if (typeof raw === "number") return plausible(raw);
  const t = String(raw ?? "").replace(/ /g, " ").trim();
  if (!t) return null;
  const withUnit = t.match(/(\d{1,2}[.,]\d{3}|\d{3,4})\s*(?:ccm|cc|cm3|cm³)(?![a-z])/i);
  if (withUnit) return plausible(Number(withUnit[1]!.replace(/[.,]/g, "")));
  const bare = t.match(/^(\d{1,2}[.,]\d{3}|\d{3,4})$/);
  return bare ? plausible(Number(bare[1]!.replace(/[.,]/g, ""))) : null;
}

/** Autobid klase («2.0», «2,4») -> litra desmitdaļas (20, 24). */
export function parseEngineClassLiters(raw: unknown): number | null {
  const m = String(raw ?? "").trim().match(/^([0-7])[.,](\d)$/);
  if (!m) return null;
  const n = Number(m[1]) * 10 + Number(m[2]);
  return n >= 8 ? n : null;
}

/** Tilpums litru desmitdaļās no virsraksta: «V70 2.0 D3» -> 20. Tonnas un kWh nav tilpums. */
export function titleEngineLiters(title: string | null | undefined): number | null {
  const m = String(title ?? "").match(/(?<![\d.,])([0-7])[.,](\d)(?![\d.,]|\s?(?:t|to|kwh|m)\b)/i);
  if (!m) return null;
  const n = Number(m[1]) * 10 + Number(m[2]);
  return n >= 8 ? n : null;
}

/** Tilpums litru desmitdaļās pēc cm3 (1984 -> 20, 2400 -> 24). */
export function litersOfCc(cc: number): number {
  return Math.round(cc / 100);
}

/** Emisiju lauks («EURO6», «Euro 6d-TEMP», «EU5», «6») -> 5 vai 6, citādi null. */
export function euroClassOf(raw: unknown): number | null {
  const t = String(raw ?? "").trim();
  if (!t) return null;
  const m = t.match(/^(?:euro|eu|e)?\s*-?\s*([1-6])(?:[a-z]{1,4}(?:-[a-z]+)?)?$/i) ?? t.match(/\b(?:euro|eu)\s*-?\s*([1-6])\b/i);
  return m ? Number(m[1]) : null;
}

/** Vai kāds teksts (emisiju lauks, virsraksts, apraksts) norāda Euro 6. */
export function hasEuro6Evidence(...texts: Array<string | null | undefined>): boolean {
  return texts.some((t) => {
    const s = String(t ?? "");
    return /\b(?:euro|eu)\s*-?\s*6(?![0-9])/i.test(s) || /\beuro\s*vi\b/i.test(s) || euroClassOf(s) === 6;
  });
}

function yearOf(firstRegistration: string | null | undefined, year: string | null | undefined): number | null {
  const m = String(firstRegistration ?? "").match(/(?:19|20)\d{2}/) ?? String(year ?? "").match(/(?:19|20)\d{2}/);
  const n = m ? Number(m[0]) : NaN;
  return n >= 1980 && n <= 2035 ? n : null;
}

export function listingFirstYear(v: { firstRegistration?: string | null; year?: string | null }): number | null {
  return yearOf(v.firstRegistration, v.year);
}

type RecLike = Record<string, unknown>;

/** Atslēgas ceļa beigas bez reģistra un zīmēm («Cylinder capacity» -> «cylindercapacity»). */
function normKey(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
}

const CC_KEYS = ["ccm", "cylindercapacity", "cubiccapacity", "enginesize", "enginecapacity", "displacement", "hubraum", "tilpums", "dzinejatilpums"];
const EMISSION_KEYS = ["emissionstandard", "effluentstandardgroupsearch", "effluentstandard", "environmentalclass", "emissionclass", "euronorm", "emissionnorm", "schadstoffklasse", "emisijunorma", "emisijasklase"];

/**
 * Auto lapas (releja `/detail`) atbilde -> tilpums un Euro klase.
 * Lapas lauki (`fields`: «Cylinder capacity» = «1,984 ccm»), JSON lauki (`ccm`, `CylinderCapacity`) un `item`.
 */
export function engineFromRelayDetail(detail: {
  fields?: Array<[string, string]>;
  jsonFields?: Array<[string, string]>;
  item?: RecLike | null;
}): { engineCc: number | null; emissionStandard: string } {
  let cc: number | null = null;
  let emission = "";
  const visit = (key: string, value: unknown) => {
    const k = normKey(key);
    if (cc == null && CC_KEYS.includes(k)) cc = parseEngineCc(value);
    if (!emission && EMISSION_KEYS.includes(k)) {
      const v = typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
      if (v && euroClassOf(v) != null) emission = v;
    }
  };
  for (const [l, v] of detail.fields ?? []) visit(l, v);
  for (const [path, v] of detail.jsonFields ?? []) {
    if (path.includes("[")) continue;
    visit(path.split(".").pop() ?? "", v);
  }
  if (detail.item && typeof detail.item === "object") for (const [k, v] of Object.entries(detail.item)) visit(k, v);
  return { engineCc: cc, emissionStandard: emission };
}

/** eCarsTrade kartītes teksts «Diesel, 1969 cc 150 Hp (110 kW)» -> 1969. */
export function engineCcFromCardText(text: string | null | undefined): number | null {
  const m = String(text ?? "").replace(/ /g, " ").match(/(\d{1,2}[.,]\d{3}|\d{3,4})\s*cc\b/i);
  return m ? plausible(Number(m[1]!.replace(/[.,]/g, ""))) : null;
}
