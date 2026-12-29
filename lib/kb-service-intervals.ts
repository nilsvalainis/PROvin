/**
 * ZINĀŠANU BĀZE - «ieteikumu intervāli» (Nils 29.12.2026). VIENA vieta skaitļiem, ko klienta tekstā drīkst ieteikt pēc
 * servisa fakta («Ātrumkārbas eļļa mainīta vienu reizi, rekomendējam šādu maiņu veikt ik pēc 60-80 tūkst. km.»).
 *
 * Likums: ieteikumu ar skaitli raksta TIKAI no šīs tabulas vai KB (zobsiksna - `data/kb/*.yaml` pēc dzinēja koda);
 * ja ieraksta nav - ieteikums bez skaitļa. Modelis skaitļus neizdomā: prompts saņem tikai atļautos, pēc AI kods
 * izgriež ieteikuma skaitli, kas nav no tabulas, un pēc servisa fakta pieliek ieteikumu, ja tā nav.
 *
 * Tīrs fails (bez fs) - KB vērtības padod izsaucējs (`kbTimingRecommendKm` u.c.).
 */
import { lawSentencesOf } from "@/lib/law-text-guards";

export type ServiceIntervalKey =
  | "auto_gearbox_oil"
  | "zf8hp_oil"
  | "dsg_dq250_oil"
  | "dsg_dq381_oil"
  | "timing_belt"
  | "oil_pump_belt"
  | "dpf_particles";

export type ServiceIntervalEntry = {
  key: ServiceIntervalKey;
  componentLv: string;
  /** Ieteikuma diapazons km (vai viens skaitlis: [n, n]). */
  recommendKm?: readonly [number, number];
  /** Ražotāja norma (tikai uzziņai / KB; tekstā raksta tikai `adviceLv`). */
  manufacturerKm?: number;
  /** DPF: daļiņu skaita robeža labam filtram (cm⁻³). */
  maxParticles?: number;
  /** Teikums klientam (burtiski). */
  adviceLv: string;
  /** Kas šo skaitli noteica. */
  source: "nils_29_12" | "nils_texts" | "kb";
  /** Nilam vēl jāapstiprina formulējums / skaitlis (tekstā lieto tikai `adviceLv`). */
  needsConfirmation?: boolean;
  /** Servisa fakts tekstā, pēc kura ieteikums pieder (ja nav - tikai prompts). */
  factRe?: RegExp;
};

const GEARBOX_OIL_FACT_RE =
  /(?:ātrumkārb|pārnesumkārb|kārb|DSG|transmisij)\p{L}*\s+(?:\p{L}+\s+){0,2}?eļļ\p{L}*[^.!?\n]{0,80}?(?:mainīt\p{L}*|maiņ\p{L}*|nomainīt\p{L}*)|(?:mainīt\p{L}*|maiņ\p{L}*)[^.!?\n]{0,40}?(?:ātrumkārb|kārb|DSG)\p{L}*\s+eļļ/iu;

export const SERVICE_INTERVAL_TABLE: Readonly<Record<ServiceIntervalKey, ServiceIntervalEntry>> = {
  auto_gearbox_oil: {
    key: "auto_gearbox_oil",
    componentLv: "automātiskās ātrumkārbas eļļa",
    recommendKm: [60_000, 80_000],
    adviceLv: "Rekomendējam ātrumkārbas eļļas maiņu veikt ik pēc 60-80 tūkst. km.",
    source: "nils_29_12",
    factRe: GEARBOX_OIL_FACT_RE,
  },
  zf8hp_oil: {
    key: "zf8hp_oil",
    componentLv: "ZF 8 pakāpju (8HP) ātrumkārbas eļļa",
    recommendKm: [60_000, 80_000],
    adviceLv: "Rekomendējam ātrumkārbas eļļas maiņu veikt ik pēc 60-80 tūkst. km.",
    source: "nils_29_12",
    factRe: GEARBOX_OIL_FACT_RE,
  },
  dsg_dq250_oil: {
    key: "dsg_dq250_oil",
    componentLv: "DSG DQ250 eļļa un filtrs",
    recommendKm: [60_000, 60_000],
    adviceLv: "Rekomendējam ātrumkārbas eļļas un filtra maiņu veikt ik pēc 60 000 km.",
    source: "nils_texts",
    factRe: GEARBOX_OIL_FACT_RE,
  },
  dsg_dq381_oil: {
    key: "dsg_dq381_oil",
    componentLv: "DSG DQ381 (0GC) eļļa",
    recommendKm: [60_000, 80_000],
    manufacturerKm: 120_000,
    // Nils 29.12: «rekomendējam mainīt ik pēc 60-80 tūkst. km» rakstīja pats; ražotāja 120 000 tekstā nelieto.
    adviceLv: "Rekomendējam ātrumkārbas eļļas maiņu veikt ik pēc 60-80 tūkst. km.",
    source: "nils_29_12",
    needsConfirmation: true,
    factRe: GEARBOX_OIL_FACT_RE,
  },
  timing_belt: {
    key: "timing_belt",
    componentLv: "zobsiksna",
    adviceLv: "",
    source: "kb",
  },
  oil_pump_belt: {
    key: "oil_pump_belt",
    componentLv: "eļļas sūkņa zobsiksna",
    recommendKm: [200_000, 250_000],
    adviceLv: "Eļļas sūkņa zobsiksnu rekomendējam mainīt kopā ar zobsiksnu starp 200 000 - 250 000 km.",
    source: "nils_texts",
  },
  dpf_particles: {
    key: "dpf_particles",
    componentLv: "daļiņu filtrs (DPF)",
    maxParticles: 100_000,
    adviceLv: "Labā stāvoklī esošam daļiņu filtram daļiņu skaits parasti nepārsniedz 100 000.",
    source: "nils_texts",
  },
};

export type ServiceIntervalContext = {
  /** Kārbas kods / nosaukums (identifikācija, CSDD, dīleris) - «DQ381», «0GC», «GA8HP-75H», «ZF 8HP». */
  gearboxText?: string | null;
  /** Kanoniskais kārbas veids. */
  gearboxKind?: "manual" | "dct" | "torque_converter" | "automatic" | "unknown" | null;
  /** KB (`data/kb`) zobsiksnas ieteikuma diapazons šim dzinēja kodam (`timing_recommend_km`). */
  kbTimingRecommendKm?: readonly [number, number] | null;
  /** KB: dzinējam ir eļļā strādājoša eļļas sūkņa zobsiksna (`timing_secondary.location: in_oil`). */
  kbOilPumpBeltInOil?: boolean;
  /** Dīzelis ar DPF. */
  dieselDpf?: boolean;
};

function fmtKm(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** Šim auto piemērojamie ieraksti (bez minējumiem: nezināma kārba - nav kārbas skaitļa). */
export function resolveServiceIntervals(ctx: ServiceIntervalContext): ServiceIntervalEntry[] {
  const out: ServiceIntervalEntry[] = [];
  const g = (ctx.gearboxText ?? "").toUpperCase();
  if (/DQ381|(?<![A-Z0-9])0GC(?![A-Z0-9])/.test(g)) out.push(SERVICE_INTERVAL_TABLE.dsg_dq381_oil);
  else if (/DQ250|(?<![A-Z0-9])02E(?![A-Z0-9])/.test(g)) out.push(SERVICE_INTERVAL_TABLE.dsg_dq250_oil);
  else if (/8HP|GA8HP|ZF\s*8|8\s*(?:PAKĀPJU|-SPEED|SPEED)\s*ZF/.test(g)) out.push(SERVICE_INTERVAL_TABLE.zf8hp_oil);
  else if (ctx.gearboxKind === "torque_converter" || (ctx.gearboxKind === "automatic" && !/DSG|DQ\d|DCT|S[\s-]?TRONIC|PDK/.test(g))) {
    out.push(SERVICE_INTERVAL_TABLE.auto_gearbox_oil);
  }
  const belt = ctx.kbTimingRecommendKm;
  if (belt && belt[0] > 0 && belt[1] >= belt[0]) {
    const range = belt[0] === belt[1] ? `${fmtKm(belt[0])} km` : `${fmtKm(belt[0])}-${fmtKm(belt[1])} km`;
    out.push({
      ...SERVICE_INTERVAL_TABLE.timing_belt,
      recommendKm: belt,
      adviceLv: `Zobsiksnas maiņu rekomendējam plānot pie ${range} kopā ar ūdenssūkni un spriegotājiem.`,
    });
  }
  if (ctx.kbOilPumpBeltInOil) out.push(SERVICE_INTERVAL_TABLE.oil_pump_belt);
  if (ctx.dieselDpf) out.push(SERVICE_INTERVAL_TABLE.dpf_particles);
  return out;
}

/** Prompta bloks: tikai šie skaitļi; citus intervālus neraksta. */
export function serviceIntervalsPromptBlock(entries: readonly ServiceIntervalEntry[]): string {
  const head =
    "IETEIKUMU INTERVĀLI (Nila tabula - VIENĪGIE skaitļi, ko drīkst ieteikt; ja mezgla šeit nav - ieteikums bez skaitļa, «rekomendējam regulāri pārbaudīt / mainīt»):";
  if (entries.length === 0) return `${head} šim auto ierakstu nav - intervālus ar skaitļiem NERAKSTI.`;
  return [head, ...entries.filter((e) => e.adviceLv).map((e) => `- ${e.componentLv}: «${e.adviceLv}» (pēc servisa fakta par šo mezglu - burtiski)`)].join("\n");
}

/** Visi skaitļi, ko tabula šim auto atļauj (km un daļiņas). */
export function allowedIntervalFigures(entries: readonly ServiceIntervalEntry[]): Set<number> {
  const s = new Set<number>();
  for (const e of entries) {
    for (const n of e.recommendKm ?? []) s.add(n);
    if (e.manufacturerKm) s.add(e.manufacturerKm);
    if (e.maxParticles) s.add(e.maxParticles);
  }
  return s;
}

/**
 * Ieteikums ar intervālu: «rekomendējam / ieteicams / iesakām … ik pēc N km», «ik pēc 60-80 tūkst. km». «pie N km»
 * apzināti nav (tas bieži ir šī auto nobraukums - fakts); ražotāja normas teikumus vērtē eļļas likums (OEM).
 */
const ADVICE_RE = /(?<!\p{L})(?:rekomendējam|ieteicams|ieteicama|iesakām|vajadzētu|jāveic|ieteikums)(?!\p{L})/iu;
const MANUFACTURER_RE = /(?<!\p{L})(?:ražotāj\p{L}*|OEM|rūpnīc\p{L}*)(?!\p{L})/iu;
const INTERVAL_FIGURE_RE =
  /(?:ik\s+pēc|ik\s+pa|katrus|reizi\s+(?:pēc|uz))\s+((?:\d{1,3}(?:[   ]\d{3})+|\d{2,3}(?:[.,]\d)?)(?:\s*(?:-|līdz)\s*(?:\d{1,3}(?:[   ]\d{3})+|\d{2,3}(?:[.,]\d)?))?)\s*(tūkst\.?\s*)?km/giu;

function figuresOf(raw: string, thousands: boolean): number[] {
  return raw
    .split(/\s*(?:-|līdz)\s*/u)
    .map((p) => Number(p.replace(/[   ]/g, "").replace(",", ".")))
    .filter((n) => Number.isFinite(n) && n > 0)
    .map((n) => (thousands || n < 1000 ? Math.round(n * 1000) : n));
}

/** Teikumi, kas iesaka intervālu ar skaitli, kura tabulā nav (pirms PDF - brīdinājums). */
export function findInventedIntervalAdvice(text: string, entries: readonly ServiceIntervalEntry[]): string[] {
  const allowed = allowedIntervalFigures(entries);
  return lawSentencesOf(text).filter((s) => {
    if (!ADVICE_RE.test(s) || MANUFACTURER_RE.test(s)) return false;
    for (const m of s.matchAll(new RegExp(INTERVAL_FIGURE_RE.source, "giu"))) {
      if (figuresOf(m[1]!, Boolean(m[2])).some((n) => !allowed.has(n))) return true;
    }
    return false;
  });
}

/**
 * Pēc AI: ieteikuma skaitlis, kas nav no tabulas, ārā («rekomendējam mainīt ik pēc 50 000 km» -> «rekomendējam
 * mainīt regulāri»). Faktu skaitļi (dīlera ieraksta km bez ieteikuma vārda) netiek aiztikti. `keep` - operatora teksts.
 */
export function stripInventedIntervalFigures(text: string, entries: readonly ServiceIntervalEntry[], keep = ""): string {
  if (!text?.trim()) return text;
  const allowed = allowedIntervalFigures(entries);
  let out = text;
  for (const s of findInventedIntervalAdvice(text, entries)) {
    if (keep && keep.includes(s)) continue;
    const fixed = s
      .replace(new RegExp(INTERVAL_FIGURE_RE.source, "giu"), (m, raw: string, th: string | undefined) =>
        figuresOf(raw, Boolean(th)).every((n) => allowed.has(n)) ? m : "regulāri",
      )
      .replace(/\s+regulāri(\s+regulāri)+/gu, " regulāri")
      .replace(/[ \t]{2,}/g, " ");
    out = out.split(s).join(fixed);
  }
  return out;
}

/**
 * Pēc AI: ja teksts nosauc servisa faktu (piem. ātrumkārbas eļļas maiņu), bet ieteikuma nav - tieši aiz šī teikuma
 * kods pieliek tabulas teikumu (vienreiz). Bez fakta neko nepieliek.
 */
export function ensureServiceIntervalAdvice(text: string, entries: readonly ServiceIntervalEntry[], keep = ""): string {
  if (!text?.trim()) return text;
  let out = text;
  for (const e of entries) {
    if (!e.factRe || !e.adviceLv || out.includes(e.adviceLv)) continue;
    const sentences = lawSentencesOf(out);
    const i = sentences.findIndex((s) => e.factRe!.test(s));
    if (i < 0) continue;
    const fact = sentences[i]!;
    if (keep && keep.includes(fact)) continue;
    const next = sentences[i + 1] ?? "";
    // Ieteikums jau ir (pats teikums vai nākamais) - ar skaitli vai bez.
    if (ADVICE_RE.test(fact) || (ADVICE_RE.test(next) && /eļļ/iu.test(next))) continue;
    const at = out.indexOf(fact);
    if (at < 0) continue;
    out = `${out.slice(0, at + fact.length)} ${e.adviceLv}${out.slice(at + fact.length)}`;
  }
  return out;
}

/** Viss pēc-AI solis vienā: izdomātie skaitļi ārā, tad ieteikums pēc fakta. */
export function applyServiceIntervalGuards(text: string, entries: readonly ServiceIntervalEntry[], keep = ""): string {
  return ensureServiceIntervalAdvice(stripInventedIntervalFigures(text, entries, keep), entries, keep);
}
