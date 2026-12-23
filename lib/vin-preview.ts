/**
 * Priekšskats pirms apmaksas: cik ierakstu par KONKRĒTO auto jau ir atrasts (Nils 25.11., 26.11., «Sāc» 23.12.2026).
 * Tikai datu veids, skaits un gadu robežas - bez avotu nosaukumiem, vērtībām, VIN, numurzīmēm un prognozēm.
 *
 * Tīrā, kopīgā daļa (serveris + pārlūks). Avoti: `lib/vin-preview-sources.ts`; izpēte: `docs/prieksskats-izpete.md`.
 */

/** Ieslēgt visiem: Vercel env NEXT_PUBLIC_VIN_PREVIEW=1 (vajag jaunu būvi). Noklusējumā izslēgts. */
export function vinPreviewEnabled(): boolean {
  return process.env.NEXT_PUBLIC_VIN_PREVIEW === "1";
}

/** Testa slēdzis `?priekšskats` (vai bez garumzīmes); serveris to pieņem tikai ar admin sesiju. */
export function vinPreviewTestRequested(params: Pick<URLSearchParams, "has">): boolean {
  return params.has("priekšskats") || params.has("prieksskats");
}

/** Kopējais laika limits serverī; kas nepaspēj, to nerāda. */
export const VIN_PREVIEW_BUDGET_MS = 6_000;

/** Secība = secība ekrānā. */
export const VIN_PREVIEW_TYPES = ["mileage", "inspections", "service", "damage", "auctions", "photos"] as const;
export type VinPreviewType = (typeof VIN_PREVIEW_TYPES)[number];

export type VinPreviewItem = {
  type: VinPreviewType;
  count: number;
  /** Pirmā un pēdējā ieraksta gads, ja zināms. */
  from?: number;
  to?: number;
};

/**
 * found - ir vismaz viens ieraksts; empty - VISI avoti atbildēja un ierakstu nav;
 * unavailable - nekas nav atrasts un kāds avots neatbildēja (klients neko neredz: kļūda nav nulle).
 */
export type VinPreviewState = "found" | "empty" | "unavailable";

export type VinPreviewEvent = { items: VinPreviewItem[] } | { items: VinPreviewItem[]; state: VinPreviewState };

/** Pilns 17 zīmju VIN; numurzīmei un nepilnam VIN priekšskata nav. */
export function isPreviewVin(vin: string): boolean {
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(vin);
}

function year(v: unknown): number | undefined {
  return typeof v === "number" && Number.isInteger(v) && v >= 1950 && v <= 2100 ? v : undefined;
}

/** Neuzticamas ievades (tīkls, avota adapters) attīrīšana: tikai zināmi veidi, veseli pozitīvi skaiti, nekas lieks. */
export function cleanVinPreviewItems(raw: unknown): VinPreviewItem[] {
  if (!Array.isArray(raw)) return [];
  const out: VinPreviewItem[] = [];
  for (const row of raw as Array<Partial<VinPreviewItem> | null>) {
    if (!row || !(VIN_PREVIEW_TYPES as readonly unknown[]).includes(row.type)) continue;
    if (typeof row.count !== "number" || !Number.isInteger(row.count) || row.count <= 0) continue;
    const from = year(row.from);
    const to = year(row.to);
    out.push({
      type: row.type as VinPreviewType,
      count: Math.min(row.count, 999),
      ...(from && to ? { from: Math.min(from, to), to: Math.max(from, to) } : {}),
    });
  }
  return out;
}

/**
 * Apvieno avotus. Viens notikums var būt vairākos avotos, tāpēc skaitus NESUMMĒ, bet ņem lielāko:
 * labāk parādīt par maz nekā solīt vairāk, nekā ir.
 */
export function mergeVinPreviewItems(...lists: VinPreviewItem[][]): VinPreviewItem[] {
  const best = new Map<VinPreviewType, VinPreviewItem>();
  for (const item of lists.flat()) {
    const prev = best.get(item.type);
    if (!prev || item.count > prev.count) best.set(item.type, item);
  }
  return VIN_PREVIEW_TYPES.flatMap((t) => best.get(t) ?? []);
}

/** Viena NDJSON rinda no servera; `null`, ja tā nav derīga. */
export function parseVinPreviewLine(line: string): VinPreviewEvent | null {
  let raw: { items?: unknown; state?: unknown } | null;
  try {
    raw = JSON.parse(line) as typeof raw;
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.items)) return null;
  const items = cleanVinPreviewItems(raw.items);
  if (raw.state === undefined) return { items };
  if (raw.state === "found") return { items, state: items.length ? "found" : "unavailable" };
  if (raw.state === "empty") return { items: [], state: "empty" };
  return { items: [], state: "unavailable" };
}
