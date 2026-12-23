/**
 * Sludinājuma vēsture kodā: sākuma cena / km, tagadējā cena / km, izmaiņu skaits (Nils 23.12.2026, BMW 530d).
 *
 * Cēlonis: AI redzēja cenu rindas BEZ km un vienu «sludinājuma km» (jaunāko, 188 000), tāpēc to nosauca par sākotnējo;
 * vēsturē 22.08 bija 187 000 km.
 *
 * Dienas pārdošanā rēķina `market-facts.ts`. Tīrs fails.
 */
import type { TirgusPriceHistoryRow } from "@/lib/adify-listing-history";
import { parseDotOrIsoDateToMs } from "@/lib/clean-date-str";
import { splitIntoSentences } from "@/lib/lv-sentences";

export type ListingPoint = { t: number; date: string; price: number | null; km: number | null };
export type ListingHistoryFacts = { start: ListingPoint; end: ListingPoint; priceChanges: number };

type TirgusLike = { priceHistory?: readonly TirgusPriceHistoryRow[] | null };

export function listingHistoryFacts(tirgus: TirgusLike): ListingHistoryFacts | null {
  const pts: ListingPoint[] = (tirgus.priceHistory ?? [])
    .map((r) => ({
      t: parseDotOrIsoDateToMs(r.date ?? ""),
      date: (r.date ?? "").trim(),
      price: r.price > 0 ? r.price : null,
      km: r.mileage != null && r.mileage > 0 ? r.mileage : null,
    }))
    .filter((p) => p.t > 0)
    .sort((a, b) => a.t - b.t);
  if (pts.length < 2) return null;
  const prices = pts.flatMap((p) => (p.price != null ? [p.price] : []));
  const start = pts[0]!;
  const end = pts[pts.length - 1]!;
  return {
    start,
    end,
    priceChanges: prices.filter((p, i) => i > 0 && p !== prices[i - 1]).length,
  };
}

function grouped(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function pointLv(p: ListingPoint): string {
  return [`${p.date}:`, [p.price != null ? `${grouped(p.price)} €` : "", p.km != null ? `${grouped(p.km)} km` : ""].filter(Boolean).join(", ")].join(" ");
}

export function listingHistoryFactLines(tirgus: TirgusLike): string[] {
  const f = listingHistoryFacts(tirgus);
  if (!f) return [];
  const km =
    f.start.km != null && f.end.km != null && f.start.km !== f.end.km
      ? ` Sākotnējais nobraukums ir ${grouped(f.start.km)} km, ne ${grouped(f.end.km)} km.`
      : "";
  return [
    `Sludinājuma vēsture (kods, NEPĀRRĒĶINI): sākumā ${pointLv(f.start)}; pēdējais ieraksts ${pointLv(f.end)}; cenas izmaiņas: ${f.priceChanges}.${km}`,
  ];
}

// -------------------------------------------------------------------------------------------
// Pēc AI
// -------------------------------------------------------------------------------------------

const MONTH_STEMS = ["janvār", "februār", "mart", "aprīl", "maij", "jūnij", "jūlij", "august", "septembr", "oktobr", "novembr", "decembr"];
const START_WORD_RE = /sākotnēj\p{L}*|ievietot\p{L}*|publicēt\p{L}*|(?<!\p{L})sākumā(?!\p{L})/iu;
const NOW_WORD_RE = /šobrīd|(?<!\p{L})tagad|pašlaik|pašreiz|jaunāk|pēdēj|vēlāk|beigās|palielin|pieaug/iu;

function mentionsDate(s: string, p: ListingPoint): boolean {
  const d = new Date(p.t);
  return s.includes(p.date) || new RegExp(`(?<!\\d)${d.getUTCDate()}\\.\\s*${MONTH_STEMS[d.getUTCMonth()]}`, "iu").test(s);
}

export type ListingStartKmMismatch = { sentence: string; found: number; expected: number };

/** Teikums par sludinājuma SĀKUMU ar beigu nobraukumu. */
export function findListingStartKmMismatches(text: string, tirgus: TirgusLike): ListingStartKmMismatch[] {
  const f = listingHistoryFacts(tirgus);
  const from = f?.start.km;
  const to = f?.end.km;
  if (!f || from == null || to == null || from === to) return [];
  const has = (s: string, km: number) => new RegExp(`(?<!\\d)${grouped(km).replace(/ /g, "[ \\u00a0\\u202f]?")}\\s*km`, "u").test(s);
  return (text ?? "")
    .split("\n")
    .flatMap((l) => splitIntoSentences(l))
    .map((s) => s.trim())
    .filter((s) => START_WORD_RE.test(s) && !NOW_WORD_RE.test(s) && has(s, to) && !has(s, from) && !mentionsDate(s, f.end))
    .map((sentence) => ({ sentence, found: to, expected: from }));
}

export function enforceListingStartKm(text: string, tirgus: TirgusLike, keep = ""): string {
  let out = text;
  for (const m of findListingStartKmMismatches(text, tirgus)) {
    if (keep && keep.includes(m.sentence)) continue;
    const re = new RegExp(`(?<!\\d)${grouped(m.found).replace(/ /g, "[ \\u00a0\\u202f]?")}(?=\\s*km)`, "u");
    out = out.replace(m.sentence, m.sentence.replace(re, grouped(m.expected)));
  }
  return out;
}
