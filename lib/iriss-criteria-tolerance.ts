/**
 * Izsoļu kritēriju pielaides (Nils 23.12.2026): kritērijiem jābūt nedaudz pielaidīgākiem, nekā klients norādījis,
 * jo uz daļu var pierunāt. VIENĪGĀ vieta, kur šos skaitļus maina.
 * Attiecas uz izsoļu meklēšanu un jau ielasīto auto rādīšanu. mobile.de / AutoScout24 vaicājumus nemaina.
 */
export const IRISS_CRITERIA_TOLERANCE = {
  /** Gadi uz abām pusēm. */
  years: 1,
  /** Nobraukums «līdz». «No» robeža neizmet: mazāks nobraukums der. */
  mileageToShare: 0.15,
  /** Jauda uz abām pusēm. */
  powerShare: 0.1,
  /** Cena virs meklēšanas griestiem, bet nekad virs paša klienta budžeta. */
  priceToShare: 0.1,
  /** Tilpums uz abām pusēm, cm3. */
  engineCc: 200,
} as const;

/**
 * Izsoles cenas griesti no klienta kopējā budžeta, pietuvināti Nila paša liktajiem saitēs:
 * budžets mīnus 20 %, bet ne vairāk kā mīnus 2 000 € (5 000 -> 4 000, 15 000 -> 13 000, 30 000 -> 28 000).
 * LIST izmaksu iestatījumus, maks. solījumu un tāmes tas neskar.
 */
export const IRISS_AUCTION_CEILING = { reserveShare: 0.2, reserveMaxEur: 2000 } as const;

type Budget = { from: number | null; to: number | null };

function budgetTop(budget: Budget): number | null {
  const top = budget.to ?? budget.from;
  return top == null || !Number.isFinite(top) || top <= 0 ? null : top;
}

export function irissAuctionPriceCeiling(budget: Budget): number | null {
  const top = budgetTop(budget);
  if (top == null) return null;
  const reserve = Math.min(top * IRISS_AUCTION_CEILING.reserveShare, IRISS_AUCTION_CEILING.reserveMaxEur);
  return Math.round(top - reserve);
}

/** Griesti ar pielaidi: min(budžets, griesti × 1,10). No ~22 000 € budžeta ierobežo pats budžets. */
export function withPriceTolerance(ceiling: number | null, budget: Budget): number | null {
  if (ceiling == null) return null;
  return Math.min(budgetTop(budget) ?? Infinity, Math.round(ceiling * (1 + IRISS_CRITERIA_TOLERANCE.priceToShare)));
}

/** Robežas ar pielaidi (saites veidošanai un sludinājuma vērtēšanai). */
export function widenYears(from: number | null, to: number | null): [number | null, number | null] {
  const d = IRISS_CRITERIA_TOLERANCE.years;
  return [from == null ? null : from - d, to == null ? null : to + d];
}
export function widenMileageTo(to: number | null): number | null {
  return to == null ? null : Math.round(to * (1 + IRISS_CRITERIA_TOLERANCE.mileageToShare));
}
export function widenPower(from: number | null, to: number | null): [number | null, number | null] {
  const s = IRISS_CRITERIA_TOLERANCE.powerShare;
  return [from == null ? null : Math.floor(from * (1 - s)), to == null ? null : Math.ceil(to * (1 + s))];
}
export function widenEngine(from: number | null, to: number | null): [number | null, number | null] {
  const d = IRISS_CRITERIA_TOLERANCE.engineCc;
  return [from == null ? null : from - d, to == null ? null : to + d];
}
