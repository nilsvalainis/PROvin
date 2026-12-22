/**
 * Tirgus skaitļi KODĀ, ne AI (likumi kā formulas, 2. daļa, 22.12.2026).
 *
 * Dienas pārdošanā, cenas izmaiņa un cenas novirze no līdzīgu sludinājumu mediānas. AI saņem gatavus skaitļus un tos
 * tikai noformē; pēc AI un pirms PDF tekstā nosauktos skaitļus salīdzina ar šiem.
 *
 * Tīrs fails (klients + serveris).
 */
import { adifyDurationDays, formatAdifyGroupedNumber, formatAdifySignedEur, normalizeSignedEurText } from "@/lib/adify-listing-history";
import type { TirgusFormFields } from "@/lib/admin-source-blocks";
import type { IrissListingVehicle } from "@/lib/iriss-listings-types";
import type { ListingMarketSnapshot } from "@/lib/listing-scrape";
import { splitIntoSentences } from "@/lib/lv-sentences";

export type MarketComparison = { count: number; medianEur: number; deviationEur: number; deviationPct: number };

export type MarketFacts = {
  /** Agrākais zināmais sludinājuma datums DD.MM.YYYY («» - nav). */
  firstSeen: string;
  daysListed: number | null;
  firstPriceEur: number | null;
  currentPriceEur: number | null;
  /** Jaunākā mīnus pirmā cena; null, ja nav vismaz divu cenu punktu. */
  priceChangeEur: number | null;
  priceChangePct: number | null;
  /** Starpības starp visiem zināmajiem cenas punktiem (absolūtās) - tekstā drīkst nosaukt arī atsevišķu soli. */
  priceStepsEur: number[];
  comparison: MarketComparison | null;
};

export type MarketFactsInput = {
  tirgus: Pick<TirgusFormFields, "listingCreated" | "listedForSale" | "priceHistory" | "priceDrop">;
  snapshot?: Pick<ListingMarketSnapshot, "ok" | "daysListed" | "postedDateRaw" | "currentPriceEur" | "priceChanges"> | null;
  comps?: readonly IrissListingVehicle[];
  makeModel?: string;
  year?: string;
  mileageKm?: number | null;
  now?: Date;
};

/** Salīdzinājumam vajag vismaz tik līdzīgu sludinājumu; citādi novirzi nerēķina (nav ko apgalvot). */
export const MARKET_COMPARISON_MIN_COUNT = 3;
const COMPARISON_YEAR_SPAN = 1;
const COMPARISON_KM_SPAN = 0.35;

/** Divvārdu marku otrā daļa un vispārīgi sērijas vārdi - pēc tiem vien auto nav «tas pats modelis». */
const NOT_A_MODEL_WORD = new Set(["benz", "rover", "romeo", "martin", "series", "serie", "sērija", "class", "klasse", "klase", "reihe"]);

/** DD.MM.YYYY vai YYYY-MM-DD -> UTC ms; citādi null. */
function dayMs(raw: string | null | undefined): number | null {
  const t = (raw ?? "").trim();
  let m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(t);
  if (m) return Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

function lvDay(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.${d.getUTCFullYear()}`;
}

/** «14 500 €», «EUR 14500», «14 500.00» -> 14500. */
export function parseEurInt(raw: string | null | undefined): number | null {
  const m = /\d{1,3}(?:[ \u00a0\u202f.,]\d{3})+(?!\d)|\d+/.exec(raw ?? "");
  if (!m) return null;
  const n = Number(m[0].replace(/\D/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function yearOf(raw: string | null | undefined): number | null {
  const m = /(?:19|20)\d{2}/.exec(raw ?? "");
  return m ? Number(m[0]) : null;
}

function median(xs: readonly number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/**
 * Tikai tirgus sludinājumi (mobile.de, AutoScout24) ar to pašu modeli, gads ±1, nobraukums ±35 %.
 * Izsoļu cenas ir sākuma cenas - novirzei tās neder.
 */
function compareWithListings(price: number, input: MarketFactsInput): MarketComparison | null {
  const year = yearOf(input.year);
  const km = input.mileageKm ?? null;
  const model = (input.makeModel ?? "")
    .toLowerCase()
    .split(/[\s,./|-]+/)
    .slice(1)
    .find((t) => t.length >= 2 && !NOT_A_MODEL_WORD.has(t));
  if (year == null || km == null || km <= 0 || !model) return null;
  const prices: number[] = [];
  for (const v of input.comps ?? []) {
    if (v.change === "gone" || (v.platform !== "mobilede" && v.platform !== "autoscout24")) continue;
    const words = `${v.title} ${v.manufacturer}`.toLowerCase().split(/[^\p{L}\p{N}]+/u);
    if (!words.includes(model)) continue;
    const y = yearOf(v.year) ?? yearOf(v.firstRegistration);
    if (y == null || Math.abs(y - year) > COMPARISON_YEAR_SPAN) continue;
    if (v.mileageKm == null || Math.abs(v.mileageKm - km) > km * COMPARISON_KM_SPAN) continue;
    const p = v.priceBuyNow ?? v.priceCurrent;
    if (p != null && p > 0) prices.push(p);
  }
  if (prices.length < MARKET_COMPARISON_MIN_COUNT) return null;
  const medianEur = Math.round(median(prices));
  const deviationEur = Math.round(price - medianEur);
  return { count: prices.length, medianEur, deviationEur, deviationPct: Math.round((deviationEur / medianEur) * 100) };
}

export function computeMarketFacts(input: MarketFactsInput): MarketFacts {
  const now = input.now ?? new Date();
  const snap = input.snapshot?.ok ? input.snapshot : null;
  const points = [
    ...(input.tirgus.priceHistory ?? []).map((r) => ({ t: dayMs(r.date), price: r.price > 0 ? r.price : null })),
    ...(snap?.priceChanges ?? []).map((r) => ({ t: dayMs(r.date), price: parseEurInt(r.priceEur) })),
  ].filter((p): p is { t: number; price: number } => p.t != null && p.price != null);
  points.sort((a, b) => a.t - b.t);

  const dates = [dayMs(input.tirgus.listingCreated), dayMs(snap?.postedDateRaw), points[0]?.t ?? null].filter(
    (t): t is number => t != null && t <= now.getTime(),
  );
  const first = dates.length ? Math.min(...dates) : null;
  const firstSeen = first != null ? lvDay(first) : "";
  const daysListed = first != null ? adifyDurationDays(firstSeen, now) : (snap?.daysListed ?? null);

  // Šodienas cena no sludinājuma ir jaunāka par pēdējo vēstures punktu.
  const livePrice = parseEurInt(snap?.currentPriceEur);
  const firstPriceEur = points[0]?.price ?? null;
  const currentPriceEur = livePrice ?? points[points.length - 1]?.price ?? null;
  const pricePoints = points.length + (livePrice != null ? 1 : 0);
  const priceChangeEur =
    pricePoints >= 2 && firstPriceEur != null && currentPriceEur != null ? currentPriceEur - firstPriceEur : null;
  const prices = [...points.map((p) => p.price), ...(livePrice != null ? [livePrice] : [])];
  const priceStepsEur = [...new Set(prices.flatMap((a, i) => prices.slice(i + 1).map((b) => Math.abs(b - a))))].filter((n) => n > 0);
  return {
    firstSeen,
    daysListed,
    firstPriceEur,
    currentPriceEur,
    priceChangeEur,
    priceChangePct: priceChangeEur != null && firstPriceEur ? Math.round((priceChangeEur / firstPriceEur) * 100) : null,
    priceStepsEur,
    comparison: currentPriceEur != null ? compareWithListings(currentPriceEur, input) : null,
  };
}

/** Tirgus lauku vērtības (tās pašas formas kā Adify ielasei); tukšs - datu nav, lauku neaiztiek. */
export function marketFactsToTirgusFields(f: MarketFacts): Pick<TirgusFormFields, "listedForSale" | "listingCreated" | "priceDrop"> {
  return {
    listedForSale: f.daysListed != null ? String(f.daysListed) : "",
    listingCreated: f.firstSeen,
    priceDrop: f.priceChangeEur != null ? formatAdifySignedEur(f.priceChangeEur) : "",
  };
}

export const MARKET_FACTS_HEADER = "TIRGUS APRĒĶINS (kods)";

/** Bloks AI uzvednei: gatavi skaitļi; ko kods nezina, to AI nerēķina. */
export function marketFactsPromptBlock(f: MarketFacts): string {
  const eur = (n: number) => `${formatAdifyGroupedNumber(n)} €`;
  const lines = [
    f.daysListed != null
      ? `- Dienas pārdošanā: ${f.daysListed}${f.firstSeen ? ` (kopš ${f.firstSeen})` : ""}`
      : "- Dienas pārdošanā: nav zināms - neraksti",
    f.priceChangeEur != null
      ? `- Cenas izmaiņa: ${formatAdifySignedEur(f.priceChangeEur)}${f.priceChangePct != null ? ` (${f.priceChangePct} %)` : ""}, no ${eur(f.firstPriceEur!)} uz ${eur(f.currentPriceEur!)}`
      : "- Cenas izmaiņa: nav zināma - neraksti",
    f.comparison
      ? `- Cena pret līdzīgu sludinājumu mediānu: ${formatAdifySignedEur(f.comparison.deviationEur)} (${f.comparison.deviationPct} %), mediāna ${eur(f.comparison.medianEur)}, ${f.comparison.count} sludinājumi (tas pats modelis, gads ±1, līdzīgs nobraukums)`
      : "- Cena pret tirgus mediānu: par maz līdzīgu sludinājumu - novirzi eiro vai procentos NERAKSTI",
  ];
  return `=== ${MARKET_FACTS_HEADER}: skaitļus NEPĀRRĒĶINI, raksti tieši tādus ===\n${lines.join("\n")}`;
}

// -------------------------------------------------------------------------------------------
// Pārbaude pēc AI / pirms PDF
// -------------------------------------------------------------------------------------------

/**
 * Tikai nepārprotama forma par ŠO auto: «(ir) pārdošanā N dienas» / «N dienas pārdošanā». «Atjaunots pirms 5 dienām»,
 * «14 dienu garantija» un tirgus vidējais nav šī sludinājuma ilgums.
 */
const DAYS_ON_SALE_RE =
  /(?<=(?<!\p{L})pārdošanā\s+(?:(?:ir|jau|ap|aptuveni|kopumā)\s+){0,2})(\d{1,4})(?=\s+dien(?:a|as|u)(?!\p{L}))|(?<!\d)(\d{1,4})(?=\s+dien(?:a|as)\s+(?:ir\s+|jau\s+)?pārdošanā(?!\p{L}))/giu;
const NOT_THIS_CAR_RE = /vidēj\p{L}*|līdzīg\p{L}*|parasti|tipisk\p{L}*|cit[iua]\p{L}*\s+(?:auto|sludināj)|konkur|(?<!\p{L})(?:bija|bijis|iepriekš|agrāk)(?!\p{L})|(?<!\d)(?:19|20)\d{2}\.?\s*gad/iu;
const EUR = String.raw`(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d{3,6})\s?(?:€|EUR|eiro)`;
/** «cena samazināta par 1 500 €», «cenas kritums 1 500 €». «Samazināta līdz 8 390 €» ir jaunā cena, ne izmaiņa. */
const PRICE_CHANGE_RE = new RegExp(
  String.raw`(?<!\p{L})cen(?:a|u|as|ai|ām)(?!\p{L})[^.!?\n]{0,50}?(?:(?:samazinā|pazemin|nokrit|krit|kāp|pieaug|paaugstin|palielin)\p{L}*\s+(?:kopumā\s+)?par|kritums(?:\s+(?:ir|bija|kopumā))?|samazinājums(?:\s+(?:ir|bija|kopumā))?)\s+(?:ap\s+|aptuveni\s+)?-?${EUR}`,
  "giu",
);

export type MarketNumberMismatch = { kind: "days" | "price_change"; sentence: string; found: number; expected: number };

/**
 * Tekstā nosauktās dienas / cenas izmaiņa pret kodu. Derīgs ir arī tas, kas ierakstīts tirgus laukā (to rāda PDF
 * kartīte blakus tekstam) un atsevišķie cenas soļi. Dienām pielaide ±1.
 */
export function findMarketNumberMismatches(
  text: string,
  f: MarketFacts,
  field?: Pick<TirgusFormFields, "listedForSale" | "priceDrop" | "priceHistory"> | null,
): MarketNumberMismatch[] {
  const out: MarketNumberMismatch[] = [];
  const fieldDays = Number(/\d+/.exec(field?.listedForSale ?? "")?.[0] ?? NaN);
  const days = [f.daysListed, Number.isFinite(fieldDays) ? fieldDays : null].filter((n): n is number => n != null);
  const fieldChange = parseEurInt(normalizeSignedEurText(field?.priceDrop ?? ""));
  const total = f.priceChangeEur != null ? Math.abs(f.priceChangeEur) : null;
  // Derīgs ir jebkurš kritums starp diviem zināmiem cenas punktiem, ne tikai kopējais.
  const changes = [total, fieldChange, ...f.priceStepsEur, ...(field?.priceHistory ?? []).map((r) => Math.abs(r.delta))].filter(
    (n): n is number => n != null,
  );
  for (const line of (text ?? "").split("\n")) {
    for (const raw of splitIntoSentences(line)) {
      const sentence = raw.trim();
      if (days.length && !NOT_THIS_CAR_RE.test(sentence)) {
        for (const m of sentence.matchAll(DAYS_ON_SALE_RE)) {
          const n = Number(m[1] ?? m[2]);
          if (!days.some((d) => Math.abs(d - n) <= 1)) out.push({ kind: "days", sentence, found: n, expected: days[0]! });
        }
      }
      if (changes.length) {
        for (const m of sentence.matchAll(PRICE_CHANGE_RE)) {
          const n = parseEurInt(m[1]);
          if (n != null && !changes.includes(n)) out.push({ kind: "price_change", sentence, found: n, expected: changes[0]! });
        }
      }
    }
  }
  return out;
}

/**
 * Pēc AI: izlabo TIKAI nepārprotamu «pārdošanā N dienas». Cenas izmaiņas un procentus kods tekstā nemaina (par tiem brīdina
 * `marketTextWarnings`). `keep` - ar roku rakstīts teksts, to neaiztiek.
 */
export function enforceMarketNumbers(text: string, f: MarketFacts, keep = ""): string {
  const days = f.daysListed;
  if (!text || days == null) return text;
  return text
    .split("\n")
    .map((line) =>
      splitIntoSentences(line)
        .map((s) =>
          NOT_THIS_CAR_RE.test(s) || (keep && keep.includes(s.trim()))
            ? s
            : s.replace(DAYS_ON_SALE_RE, (n) => (Math.abs(Number(n) - days) <= 1 ? n : String(days))),
        )
        .join(""),
    )
    .join("\n");
}

/** Piezīmes operatoram pēc ģenerēšanas (teksts netiek mainīts). */
export function marketTextWarnings(text: string, f: MarketFacts): string[] {
  return findMarketNumberMismatches(text, f).map((m) =>
    m.kind === "days"
      ? `Dienas pārdošanā tekstā ${m.found}, aprēķināts ${m.expected}. «${m.sentence.slice(0, 120)}»`
      : `Cenas izmaiņa tekstā ${m.found} €, aprēķināts ${m.expected} €. «${m.sentence.slice(0, 120)}»`,
  );
}
