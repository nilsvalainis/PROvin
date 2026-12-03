/**
 * NL numura (kenteken) atrašana citu avotu tekstā, lai RDW atvērtos datus varētu nolasīt bez
 * operatora ievades. Tikai stingri konteksti (kenteken, Finnik «Numurs:», NL numura zīme blakus
 * vārdam Nīderlande/Netherlands), jo LV numuri (piem. OR8671) pēc formas sakrīt ar NL sidecode 1.
 * Pēc RDW nolasīšanas marku vēl salīdzina ar VIN marku (sk. `parseRdwOpenData`).
 */

import { normalizeScanPlate } from "@/lib/vin-scan/plates";

/** NL sidecode burtu (L) / ciparu (D) raksti 6 zīmju numuriem (1951. g. - mūsdienas). */
const NL_SIDECODE_SHAPES = new Set([
  "LLDDDD",
  "DDDDLL",
  "DDLLDD",
  "LLDDLL",
  "LLLLDD",
  "DDLLLL",
  "DDLLLD",
  "DLLLDD",
  "LLDDDL",
  "LDDDLL",
  "LLLDDL",
  "LDDLLL",
  "DLLDDD",
  "DDDLLD",
]);

/** Piemēru / veidņu numuri (Finnik demo «XX-123-X» u.c.), ko nekad neuzskata par īstiem. */
const PLACEHOLDER_PLATES = new Set(["XX123X", "AB123C", "XX99XX", "AA000A", "XX999X"]);

function plateShape(n: string): string {
  return n.replace(/[A-Z]/g, "L").replace(/[0-9]/g, "D");
}

/** true: normalizēts numurs atbilst kādam NL sidecode rakstam un nav veidnes piemērs. */
export function isDutchKentekenShape(raw: string): boolean {
  const n = normalizeScanPlate(raw);
  if (n.length !== 6 || !/^[A-Z0-9]+$/.test(n)) return false;
  if (PLACEHOLDER_PLATES.has(n)) return false;
  return NL_SIDECODE_SHAPES.has(plateShape(n));
}

/** Numura tokens: 6 zīmes ar vai bez defisēm (K-587-DT, TD-87-8B, P793TZ, k587dt). Atstarpi neņem - tā norītu nākamo vārdu. */
const PLATE_TOKEN = String.raw`([A-Za-z0-9]{1,3}-?[A-Za-z0-9]{1,3}-?[A-Za-z0-9]{0,3})(?![A-Za-z0-9])`;
const NL_COUNTRY = String.raw`(?:N[īi]derland\p{L}*|Netherlands|Holland\p{L}*|Nederland\p{L}*|Niederlande\p{L}*)`;
const PLATE_LABEL = String.raw`(?:numura\s+z[īi]me|numurz[īi]me|numurs|re[ģg](?:istr[āa]cijas)?\.?\s*(?:nr|numurs)\.?|license\s+plate|licence\s+plate|registration\s+(?:number|plate)|kenteken)`;

const LABEL_PATTERNS: RegExp[] = [
  // Nīderlandes nosaukums (kenteken) vienmēr nozīmē NL numuru.
  new RegExp(String.raw`\bkenteken(?:nummer)?\s*[:=]?\s*${PLATE_TOKEN}`, "giu"),
  // «NL numurs: …», «NL reģ. nr. …», «NL plate …».
  new RegExp(String.raw`\bNL\s+${PLATE_LABEL}\s*[:=]?\s*${PLATE_TOKEN}`, "giu"),
  // Teikumā pirms numura minēta Nīderlande: «Reģistrācijas valsts Nīderlande, numura zīme P793TZ».
  // «Valsts numura zīme …» ir CSDD (LV) frāze - to neņem, arī ja teikumā minēta Nīderlande.
  new RegExp(String.raw`${NL_COUNTRY}[^.\n]{0,80}?(?<!valsts\s)${PLATE_LABEL}\s*[:=]?\s*${PLATE_TOKEN}`, "giu"),
];

/** Finnik bloks ir tikai NL reģistra dati, tāpēc tur pietiek ar «Numurs: …». */
const FINNIK_PLATE = new RegExp(String.raw`(?:^|\n)\s*(?:Numurs|Kenteken)\s*[:=]\s*${PLATE_TOKEN}`, "giu");

function collect(text: string, patterns: RegExp[], out: string[]): void {
  for (const re of patterns) {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) {
      const token = m[m.length - 1] ?? "";
      const n = normalizeScanPlate(token);
      if (isDutchKentekenShape(n) && !out.includes(n)) out.push(n);
    }
  }
}

/** NL numuri no brīva teksta (stingri konteksti). Secība = atrašanas secība. */
export function extractNlKentekenFromText(text: string): string[] {
  const out: string[] = [];
  if (!text || !text.trim()) return out;
  collect(text.replace(/ /g, " "), LABEL_PATTERNS, out);
  return out;
}

/** NL numuri no Finnik bloka teksta («Numurs: k587dt»). */
export function extractNlKentekenFromFinnikText(text: string): string[] {
  const out: string[] = [];
  if (!text || !text.trim()) return out;
  collect(text.replace(/ /g, " "), [FINNIK_PLATE, ...LABEL_PATTERNS], out);
  return out;
}

function stringsDeep(value: unknown, out: string[], depth = 0): void {
  if (depth > 6 || out.length > 400) return;
  if (typeof value === "string") {
    if (value.trim()) out.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) stringsDeep(item, out, depth + 1);
    return;
  }
  if (value && typeof value === "object") {
    for (const item of Object.values(value as Record<string, unknown>)) stringsDeep(item, out, depth + 1);
  }
}

/**
 * Pirmais NL numurs no pasūtījuma avotu blokiem (`workspace.sourceBlocks`).
 * Finnik blokam der arī «Numurs: …»; pārējiem tikai stingrie konteksti. Tukšs - nav atrasts.
 */
export function nlKentekenFromSourceBlocks(sourceBlocks: unknown): string {
  if (!sourceBlocks || typeof sourceBlocks !== "object") return "";
  const blocks = sourceBlocks as Record<string, unknown>;
  const finnik: string[] = [];
  stringsDeep(blocks.finnik, finnik);
  for (const text of finnik) {
    const hit = extractNlKentekenFromFinnikText(text)[0];
    if (hit) return hit;
  }
  for (const [key, block] of Object.entries(blocks)) {
    if (key === "finnik") continue;
    const texts: string[] = [];
    stringsDeep(block, texts);
    for (const text of texts) {
      const hit = extractNlKentekenFromText(text)[0];
      if (hit) return hit;
    }
  }
  return "";
}

/** NL numurs no citu VIN SCAN rindu teksta (summary/detail, izsoles, sludinājumi). */
export function nlKentekenFromIndicators(
  rows: readonly { id: string; status?: string; summary?: string; detail?: string; auctions?: unknown; listings?: unknown }[],
): string {
  for (const row of rows) {
    if (row.id === "rdw" || row.status !== "found") continue;
    const texts: string[] = [];
    stringsDeep([row.summary, row.detail, row.auctions, row.listings], texts);
    for (const text of texts) {
      const hit = extractNlKentekenFromText(text)[0];
      if (hit) return hit;
    }
  }
  return "";
}
