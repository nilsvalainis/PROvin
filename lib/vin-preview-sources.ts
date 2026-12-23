import "server-only";

import type { VinObservation } from "@/lib/vin-memory";
import { readVinMemoryStrict } from "@/lib/vin-memory-store";
import {
  VIN_PREVIEW_BUDGET_MS,
  cleanVinPreviewItems,
  mergeVinPreviewItems,
  type VinPreviewItem,
  type VinPreviewState,
} from "@/lib/vin-preview";
import { emptyVinScanPlates } from "@/lib/vin-scan/plates";
import type { VinScanIndicator } from "@/lib/vin-scan/types";

/**
 * Priekšskata avoti. `permission`:
 *  - "public": drīkst rādīt publiski, un tas mums neko nemaksā - TIKAI šos izsauc;
 *  - "ask": tehniski gatavs, bet publiskai rādīšanai vēl nav piegādātāja atļaujas - NETIEK izsaukts.
 * Lai avotu ieslēgtu, vajag atļauju un Nila «jā», tad šeit "ask" -> "public" (PR). Pamatojums: `docs/prieksskats-izpete.md`.
 */
export type VinPreviewSource = {
  id: string;
  permission: "public" | "ask";
  /** Tukšs saraksts = avots atbildēja, ka ierakstu nav. Kļūda = avots neatbildēja (nav nulle). */
  read: (vin: string) => Promise<VinPreviewItem[]>;
};

function span(dates: readonly string[]): { from?: number; to?: number } {
  const years = dates.map((d) => Number(/^(\d{4})/.exec(d)?.[1])).filter((y) => y > 0);
  return years.length ? { from: Math.min(...years), to: Math.max(...years) } : {};
}

/**
 * Mūsu arhīva avoti, ko drīkst skaitīt. Bez `thecarapi` (maksas API, publiska rādīšana nav noskaidrota) un bez
 * `order` / `quick_eval` / `logistics`: svešiniekam nav jāredz, ka kāds šo auto jau ir pārbaudījis.
 */
const ARCHIVE_SOURCES: ReadonlySet<VinObservation["source"]> = new Set(["auto1", "autobid", "openline", "ecarstrade"]);

/** Viens un tas pats auto izsolē bieži redzams vairākas naktis: atkārtotu rādījumu skaita vienreiz. */
export function archivePreviewItems(observations: readonly VinObservation[]): VinPreviewItem[] {
  const own = observations.filter((o) => ARCHIVE_SOURCES.has(o.source));
  const withKm = own.filter((o) => o.km !== null);
  return cleanVinPreviewItems([
    { type: "mileage", count: new Set(withKm.map((o) => o.km)).size, ...span(withKm.map((o) => o.date)) },
    { type: "auctions", count: new Set(own.map((o) => `${o.source}|${o.auctionId ?? o.km ?? ""}`)).size, ...span(own.map((o) => o.date)) },
    { type: "photos", count: own.reduce((n, o) => n + (o.photos?.length ?? 0), 0) },
  ]);
}

/** VIN SCAN rinda -> skaiti. Viss, kas nav skaidrs «ir» vai «nav», ir kļūda, nevis nulle. */
export function indicatorPreviewItems(row: Pick<VinScanIndicator, "id" | "status" | "summary" | "mileage" | "inspections">): VinPreviewItem[] {
  if (row.status === "none") return [];
  if (row.status !== "found") throw new Error("source_unavailable");
  if (row.id === "esyn") {
    // «found» bez saraksta: auto ir, bet apskates neizdevās nolasīt.
    if (!row.inspections) throw new Error("source_unavailable");
    return cleanVinPreviewItems([
      { type: "mileage", count: row.mileage?.length ?? 0, ...span((row.mileage ?? []).map((m) => m.date)) },
      { type: "inspections", count: row.inspections.length, ...span(row.inspections.map((i) => i.date)) },
    ]);
  }
  const services = row.id === "dsb" ? Number(/^(\d+) /.exec(row.summary)?.[1]) : NaN;
  if (!(services > 0)) throw new Error("source_unavailable");
  return cleanVinPreviewItems([{ type: "service", count: services }]);
}

/** VIN SCAN zondes ielādē tikai tad, ja avots tiešām ir ieslēgts (publiskais maršruts paliek viegls). */
function fromProbe(name: "probeEsyn" | "probeDsb"): VinPreviewSource["read"] {
  return async (vin) => {
    const probe = (await import("@/lib/vin-scan/probes"))[name];
    return indicatorPreviewItems(await probe({ vin, plates: emptyVinScanPlates(), listingUrl: "" }));
  };
}

export const VIN_PREVIEW_SOURCES: readonly VinPreviewSource[] = [
  { id: "archive", permission: "public", read: async (vin) => archivePreviewItems((await readVinMemoryStrict(vin))?.observations ?? []) },
  { id: "esyn", permission: "ask", read: fromProbe("probeEsyn") },
  { id: "dsb", permission: "ask", read: fromProbe("probeDsb") },
];

export type VinPreviewResult = { items: VinPreviewItem[]; state: VinPreviewState };

/**
 * Izsauc atļautos avotus paralēli. `onItems` - pēc katra avota, kas kaut ko pievienoja; pēc `budgetMs` rezultāts ir
 * tas, kas paspēts, un vēlākas atbildes ignorē. Nekad nemet kļūdu.
 */
export async function runVinPreview(
  vin: string,
  opts: { onItems?: (items: VinPreviewItem[]) => void; sources?: readonly VinPreviewSource[]; budgetMs?: number } = {},
): Promise<VinPreviewResult> {
  const sources = (opts.sources ?? VIN_PREVIEW_SOURCES).filter((s) => s.permission === "public");
  let items: VinPreviewItem[] = [];
  let answered = 0;
  let closed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const all = Promise.all(
    sources.map(async (source) => {
      try {
        const got = cleanVinPreviewItems(await source.read(vin));
        if (closed) return;
        answered += 1;
        if (!got.length) return;
        items = mergeVinPreviewItems(items, got);
        opts.onItems?.(items);
      } catch {
        // Avots klusē: ne nulle, ne kļūdas teksts klientam. VIN žurnālā nerakstām.
        console.warn(`[vin-preview] avots neatbildēja: ${source.id}`);
      }
    }),
  );
  await Promise.race([all, new Promise<void>((resolve) => (timer = setTimeout(resolve, opts.budgetMs ?? VIN_PREVIEW_BUDGET_MS)))]);
  closed = true;
  clearTimeout(timer);
  if (items.length) return { items, state: "found" };
  return { items: [], state: sources.length > 0 && answered === sources.length ? "empty" : "unavailable" };
}
