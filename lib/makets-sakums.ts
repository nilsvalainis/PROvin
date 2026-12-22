/**
 * Sākumlapas makets `/makets-sakums` (Nils 22.12): piecu punktu slēdži URL parametros.
 * Tikai priekšskatījumam - ražošanā lapa ir 404.
 */
export type MaketsHero = "tagad" | "a" | "b";
export type MaketsToggle = "seciba" | "bloks" | "apaksa" | "sikdatnes";
export type MaketsFlags = { sakums: MaketsHero } & Record<MaketsToggle, boolean>;

export const MAKETS_TOGGLES: readonly MaketsToggle[] = ["seciba", "bloks", "apaksa", "sikdatnes"];
export const MAKETS_ALL_NEW: MaketsFlags = { sakums: "a", seciba: true, bloks: true, apaksa: true, sikdatnes: true };
export const MAKETS_AS_NOW: MaketsFlags = { sakums: "tagad", seciba: false, bloks: false, apaksa: false, sikdatnes: false };

type Query = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function parseMaketsFlags(query: Query): MaketsFlags {
  const hero = one(query.sakums);
  const flags: MaketsFlags = { ...MAKETS_ALL_NEW };
  if (hero === "tagad" || hero === "a" || hero === "b") flags.sakums = hero;
  for (const key of MAKETS_TOGGLES) if (one(query[key]) === "0") flags[key] = false;
  return flags;
}

/** Pilns stāvoklis saitē, lai nosūtītā saite rāda to pašu arī tad, ja mainās noklusējums. */
export function maketsQuery(flags: MaketsFlags): string {
  const q = new URLSearchParams({ sakums: flags.sakums });
  for (const key of MAKETS_TOGGLES) q.set(key, flags[key] ? "1" : "0");
  return q.toString();
}

export function isMaketsAvailable(env: { VERCEL_ENV?: string } = process.env as { VERCEL_ENV?: string }): boolean {
  return env.VERCEL_ENV !== "production";
}

export type MaketsSection = "avoti" | "vertiba" | "atsauksmes" | "vin" | "sludinajums" | "dileris" | "buj" | "vinblogs";

const ORDER_NOW: MaketsSection[] = ["avoti", "vin", "dileris", "vertiba", "atsauksmes", "vinblogs", "sludinajums", "buj"];
const ORDER_NEW: MaketsSection[] = ["avoti", "vertiba", "atsauksmes", "vin", "sludinajums", "dileris", "buj", "vinblogs"];

export function maketsSectionOrder(flags: Pick<MaketsFlags, "seciba">): MaketsSection[] {
  return flags.seciba ? ORDER_NEW : ORDER_NOW;
}

/** SEO atzinums 07.11: šie pieci paliek sākumlapā, pārējie - BUJ lapā. */
export const MAKETS_FAQ_IDS = ["vs-standard-pdf", "mini-vs-audits", "dealer-data", "delivery-time", "data-completeness"] as const;
