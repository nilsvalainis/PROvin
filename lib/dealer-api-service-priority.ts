/**
 * Dīlera API prioritāte servisa vēsturē (Nila «jā» 03.12.2026, VW Touareg gadījums).
 *
 * Ja pasūtījumā ir dīlera API servisa vēsture (OneAuto OE Service History → `oneautoIngest.serviceTimelineOriginal`,
 * vai CheckThisReg dīlera sistēmas izdrukas), tad:
 * 1) AutoDNA / CarVertical / Carfax (vendoru) atskaites NEDRĪKST pievienot vai pārrakstīt `auto_records.serviceWorks` rindas;
 * 2) ja vendora rinda (mēnesis + km ±50) sakrīt ar API notikumu, tā ir tā pati vizīte - datums / vieta / valsts no API.
 *
 * Specifikācijas lauki (Nila precizējums 03.12): OneAuto OE VIN Lookup bieži neizdodas, tāpēc vendori drīkst aizpildīt
 * TUKŠOS dīlera specifikācijas laukus, bet jau aizpildītos nepārraksta (sk. `applyDealerVehicleInfo`).
 */

import type { AutoRecordsBlockState } from "@/lib/admin-source-blocks";
import { countryLabelToIso2, normalizeCountryNameLv } from "@/lib/country-names-lv";
import { countryFromDealerName } from "@/lib/dealer-report-extract";
import { filledOneautoServiceEvents } from "@/lib/oneauto-catalog";

/** Vendora un API km starpība, ko uzskata par to pašu vizīti (CarVertical mēdz rādīt par ~33 km mazāk). */
export const DEALER_API_MATCH_MAX_KM_DIFF = 50;

export type DealerApiServiceEvent = {
  date: string;
  odometer: string;
  place: string;
  /** Latviskais valsts nosaukums no API vietas; tukšs, ja nevar noteikt. */
  country: string;
};

type DealerApiSource = Pick<AutoRecordsBlockState, "oneautoIngest" | "rawUnprocessedData"> | null | undefined;

/** CheckThisReg ievade (`ctrRawText`) raksta šo frāzi `rawUnprocessedData` sākumā. */
const CTR_RAW_MARKER_RE = /dīlera sistēmas izdrukas/i;

/** Lielākās pilsētas, ko dīlera API raksta adresē bez valsts („Krasta iela 54, Rīga”). */
const CITY_COUNTRY: { re: RegExp; country: string }[] = [
  { re: /\b(R[īi]ga|Riga|J[ūu]rmala|Jelgava|Daugavpils|Liep[āa]ja|Valmiera|Ventspils|Tukums|Ogre|C[ēe]sis|M[āa]rupe)\b/i, country: "Latvija" },
  { re: /\b(Vilnius|Kaunas|Klaip[ėe]da|[ŠS]iauliai|Panev[ėe][žz]ys)\b/i, country: "Lietuva" },
  { re: /\b(Tallinn|Tartu|P[äa]rnu)\b/i, country: "Igaunija" },
];

/** Valsts no API servisa vietas: tieši nosaukta valsts vai zināma pilsēta. */
export function dealerApiPlaceCountry(place: string): string {
  const raw = place.replace(/\s+/g, " ").trim();
  if (!raw) return "";
  const named = countryFromDealerName(raw);
  if (named) return normalizeCountryNameLv(named) || named;
  const segs = raw.split(",").map((s) => s.trim()).filter(Boolean);
  const last = segs[segs.length - 1] ?? "";
  if (last && countryLabelToIso2(last)) return normalizeCountryNameLv(last) || last;
  return CITY_COUNTRY.find(({ re }) => re.test(raw))?.country ?? "";
}

/** API servisa notikumi (OneAuto OE Service History oriģinālvalodā). */
export function dealerApiServiceEvents(ar: DealerApiSource): DealerApiServiceEvent[] {
  return filledOneautoServiceEvents(ar?.oneautoIngest?.serviceTimelineOriginal).map((e) => ({
    date: e.date.trim(),
    odometer: e.odometer.trim(),
    place: e.place.trim(),
    country: dealerApiPlaceCountry(e.place),
  }));
}

/** Vai pasūtījumā ir dīlera API servisa vēsture (OneAuto vai CheckThisReg). */
export function hasDealerApiServiceHistory(ar: DealerApiSource): boolean {
  if (dealerApiServiceEvents(ar).length > 0) return true;
  return CTR_RAW_MARKER_RE.test(ar?.rawUnprocessedData ?? "");
}

/** Vai pasūtījumā ir dīlera API dati vispār (servisa vēsture vai OneAuto produktu rezultāti). */
export function hasDealerApiData(ar: DealerApiSource): boolean {
  if (hasDealerApiServiceHistory(ar)) return true;
  return Object.keys(ar?.oneautoIngest?.results ?? {}).length > 0;
}

/** Mēneša indekss (gads*12 + mēnesis) no DD.MM.YYYY, MM.YYYY vai YYYY-MM(-DD). */
function monthIndex(raw: string): number | null {
  const t = raw.trim();
  let m = t.match(/\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/);
  if (m) return Number(m[3]) * 12 + Number(m[2]) - 1;
  m = t.match(/\b(\d{4})-(\d{1,2})(?:-\d{1,2})?\b/);
  if (m) return Number(m[1]) * 12 + Number(m[2]) - 1;
  m = t.match(/^(\d{1,2})[./](\d{4})$/);
  if (m) return Number(m[2]) * 12 + Number(m[1]) - 1;
  return null;
}

function kmOf(raw: string | undefined): number | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (!digits) return null;
  const n = Number.parseInt(digits, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * API notikums, kas ir tā pati vizīte kā vendora rinda:
 * - abiem km: starpība ≤ 50 km un mēneši sakrīt vai blakus (AutoDNA dod tikai mēnesi);
 * - kādam km nav: tas pats mēnesis (piem. AutoDNA „09.2021 Pirms piegādes sagatavošana” = API 02.09.2021 Delivery inspection).
 */
export function matchDealerApiServiceEvent(
  events: readonly DealerApiServiceEvent[],
  row: { date: string; odometer?: string },
): DealerApiServiceEvent | null {
  const mv = monthIndex(row.date);
  if (mv == null) return null;
  const kv = kmOf(row.odometer);
  let best: { e: DealerApiServiceEvent; score: number } | null = null;
  for (const e of events) {
    const me = monthIndex(e.date);
    if (me == null) continue;
    const dm = Math.abs(me - mv);
    const ke = kmOf(e.odometer);
    let score: number;
    if (kv != null && ke != null) {
      const dk = Math.abs(kv - ke);
      if (dk > DEALER_API_MATCH_MAX_KM_DIFF || dm > 1) continue;
      score = dk + dm * 100;
    } else {
      if (dm !== 0) continue;
      score = 1_000;
    }
    if (!best || score < best.score) best = { e, score };
  }
  return best?.e ?? null;
}

/** Valsts vendora rindai attēlošanā: ja tā ir API vizīte ar zināmu valsti - API valsts, citādi sava. */
export function dealerApiCountryForRow(
  events: readonly DealerApiServiceEvent[],
  row: { date: string; odometer?: string; country: string },
): string {
  if (events.length === 0) return row.country;
  const hit = matchDealerApiServiceEvent(events, row);
  return hit?.country || row.country;
}
