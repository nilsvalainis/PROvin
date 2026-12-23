import "server-only";

import { readDayCounts, writeDayCounts } from "@/lib/day-counts-store";
import { applyEvent, rigaDate, rigaMonthDates, summarizeVinCheckDays, type VinCheckDay, type VinCheckEvent } from "@/lib/vin-check-stats";

/**
 * VIN pārbaužu skaitītāji pa dienām (`lib/day-counts-store.ts`, mape `vin-checks`). Pazudis +1 CSDD dienas
 * limitam nozīmē dažu zvanu pielaidi. Kļūda uzskaitē nekad neaptur pašu pārbaudi.
 */
const readDay = (date: string) => readDayCounts("vin-checks", date);
const writeDay = (day: VinCheckDay) => writeDayCounts("vin-checks", day);

/** Pieraksta notikumu; nekad nemet kļūdu. Vercel preview (testi pirms produkcijas) statistiku nepiesārņo. */
export async function recordVinCheckEvent(e: VinCheckEvent, now: Date = new Date()): Promise<void> {
  if (process.env.VERCEL_ENV === "preview") return;
  try {
    const date = rigaDate(now);
    await writeDay(applyEvent(await readDay(date), e));
  } catch (err) {
    console.warn("[vin-check-stats] neizdevās pierakstīt", err instanceof Error ? err.message : err);
  }
}

export async function readVinCheckDays(dates: string[]): Promise<VinCheckDay[]> {
  return Promise.all(dates.map((d) => readDay(d)));
}

/** Iepriekšējo šī mēneša dienu CSDD kopsumma (tās vairs nemainās); instances kešs 10 min. */
let pastMonthCache: { key: string; at: number; total: number } | null = null;
const PAST_CACHE_MS = 10 * 60 * 1000;

/**
 * CSDD lietojums dekodera griestiem: šodienas dekodera zvani un kopējais mēneša lietojums
 * (dekoders + MINI + admin). Šodiena vienmēr lasīta svaigi, iepriekšējās dienas no keša.
 */
export async function csddUsage(now: Date = new Date()): Promise<{ decoderToday: number; monthTotal: number }> {
  const today = rigaDate(now);
  const past = rigaMonthDates(now).filter((d) => d !== today);
  const key = `${today}|${past.length}`;
  let pastTotal: number;
  if (pastMonthCache && pastMonthCache.key === key && Date.now() - pastMonthCache.at < PAST_CACHE_MS) {
    pastTotal = pastMonthCache.total;
  } else {
    pastTotal = summarizeVinCheckDays(await readVinCheckDays(past)).csddTotal;
    pastMonthCache = { key, at: Date.now(), total: pastTotal };
  }
  const t = summarizeVinCheckDays([await readDay(today)]);
  const decoderToday = Object.values(t.csdd.decoder).reduce((n, v) => n + v, 0);
  return { decoderToday, monthTotal: pastTotal + t.csddTotal };
}
