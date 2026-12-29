/**
 * Izsoļu kritēriju pielaides. VIENĪGĀ vieta, kur šos skaitļus maina.
 * Nils 29.12.2026: pielaide ir tikai gadam un cenai, pārējais (km, jauda, tilpums, kārba, piedziņa, degviela, virsbūve) ir stingrs.
 * Attiecas uz izsoļu meklēšanu un jau ielasīto auto rādīšanu. mobile.de / AutoScout24 vaicājumus nemaina.
 */
import { listingSearchPriceBounds, type ListingCostParts } from "@/lib/iriss-listings-cost";
import { currentListingSearchCosts } from "@/lib/iriss-listings-search-costs";

export const IRISS_CRITERIA_TOLERANCE = {
  /** Gadi uz abām pusēm. */
  years: 1,
  /** Cena virs meklēšanas griestiem, bet nekad virs paša klienta budžeta. */
  priceToShare: 0.1,
} as const;

/** Nav pielaide, bet avotu noapaļojums: 150 PS = 110 vai 111 kW. */
export const IRISS_POWER_ROUNDING_KW = 1;

type Range = [number | null, number | null];
type Budget = { from: number | null; to: number | null };

function budgetTop(budget: Budget): number | null {
  const top = budget.to ?? budget.from;
  return top == null || !Number.isFinite(top) || top <= 0 ? null : top;
}

/**
 * Izsoles cenas griesti: klienta budžets ir KOPSUMMA Latvijā, tāpēc no tā atņem LIST «Izmaksu pieņēmumus»
 * (`listingSearchPriceBounds`, noklusējums 3 090 € + PVN no tiem). Budžeta «no» izsolēs neņem vērā.
 */
export function irissAuctionPriceCeiling(budget: Budget, costs: Partial<ListingCostParts> = currentListingSearchCosts()): number | null {
  return listingSearchPriceBounds({ from: null, to: budgetTop(budget) }, costs).to;
}

/** Griesti ar pielaidi: min(budžets, griesti × 1,10). */
export function withPriceTolerance(ceiling: number | null, budget: Budget): number | null {
  if (ceiling == null) return null;
  return Math.min(budgetTop(budget) ?? Infinity, Math.round(ceiling * (1 + IRISS_CRITERIA_TOLERANCE.priceToShare)));
}

export function widenYears(from: number | null, to: number | null): Range {
  const d = IRISS_CRITERIA_TOLERANCE.years;
  return [from == null ? null : from - d, to == null ? null : to + d];
}

export function roundPowerBounds(from: number | null, to: number | null): Range {
  const d = IRISS_POWER_ROUNDING_KW;
  return [from == null ? null : from - d, to == null ? null : to + d];
}

/** Nominālais tilpums litra desmitdaļās: 1968 cm3 un «2,0» ir viens un tas pats. */
export function nominalLiters(cc: number): number {
  return Math.round(cc / 100);
}
