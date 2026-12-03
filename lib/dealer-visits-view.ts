/**
 * 03.12.2026 (Nils «jā», makets A): admin dīlera datu viena vizīšu tabula.
 *
 * Datu formāts NEMAINĀS: `serviceHistory` (odometra rādījumi: datums, km, valsts) un `serviceWorks`
 * (vizītes: datums, km, serviss, darbi). Šis modulis tikai apvieno abus sarakstus skatam un raksta labojumus
 * atpakaļ abos sarakstos.
 *
 * - Vizīte + odometra rādījums ar to pašu datumu un to pašu km (vai vienā no tiem km nav) = viena rinda;
 *   valsts nāk no odometra rādījuma.
 * - Odometra rādījums bez vizītes = rinda «Tikai odometrs».
 */
import {
  autoRecordsRowHasData,
  normalizeAutoRecordsOdometer,
  sortAutoRecordsDescending,
  type AutoRecordsServiceRow,
} from "@/lib/auto-records-paste-parse";
import {
  autoRecordsServiceWorkRowHasData,
  sortAutoRecordsServiceWorkRows,
  type AutoRecordsServiceWorkRow,
} from "@/lib/auto-records-service-works";
import {
  detectOdometerEntryErrors,
  type OdometerEntryError,
} from "@/lib/odometer-entry-errors";

export type DealerVisitRowKind = "visit" | "odometer";

export type DealerVisitViewRow = {
  /** Stabila atslēga vienam renderim (indeksi sarakstos). */
  key: string;
  kind: DealerVisitRowKind;
  workIndex: number | null;
  odoIndex: number | null;
  date: string;
  odometer: string;
  country: string;
  /** Valsts secināta no citiem avotiem (nav saglabāta). */
  countryInferred: boolean;
  location: string;
  works: string;
};

export type DealerVisitsState = {
  serviceHistory: AutoRecordsServiceRow[];
  serviceWorks: AutoRecordsServiceWorkRow[];
};

export type DealerVisitPatch = Partial<{
  date: string;
  odometer: string;
  country: string;
  location: string;
  works: string;
}>;

function digits(raw: string | null | undefined): string {
  return (raw ?? "").replace(/\D/g, "");
}

/** `01.02.2020` un `1.2.2020` ir viens datums. */
export function dealerVisitDateKey(raw: string | null | undefined): string {
  const t = (raw ?? "").trim();
  const m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) return `${Number(m[1])}.${Number(m[2])}.${m[3]}`;
  return t.toLowerCase();
}

function dateSortMs(raw: string): number {
  const t = raw.trim();
  const d = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (d) return Date.UTC(Number(d[3]), Number(d[2]) - 1, Number(d[1]));
  const m = t.match(/^(\d{1,2})\.(\d{4})$/);
  if (m) return Date.UTC(Number(m[2]), Number(m[1]) - 1, 1);
  const iso = t.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
  if (iso) return Date.UTC(Number(iso[1]), Number(iso[2]) - 1, iso[3] ? Number(iso[3]) : 1);
  return 0;
}

/**
 * Apvieno odometra rādījumus un vizītes vienā sarakstā (jaunākais augšā).
 * `inferredCountries[i]` - secinātā valsts vizītei `serviceWorks[i]`, ja tai nav odometra rādījuma.
 */
export function buildDealerVisitRows(
  serviceHistory: readonly AutoRecordsServiceRow[],
  serviceWorks: readonly AutoRecordsServiceWorkRow[],
  inferredCountries?: readonly ({ country: string; countryInferred?: boolean } | undefined)[],
): DealerVisitViewRow[] {
  const usedOdo = new Set<number>();
  const rows: DealerVisitViewRow[] = [];
  const odoRows = serviceHistory.map((r, i) => ({ r, i })).filter(({ r }) => autoRecordsRowHasData(r));

  serviceWorks.forEach((w, wi) => {
    if (!autoRecordsServiceWorkRowHasData(w)) return;
    const dk = dealerVisitDateKey(w.date);
    const wk = digits(w.odometer);
    let link: number | null = null;
    if (dk) {
      // Vispirms tas pats datums un tie paši km, tad tas pats datums, kur vienā pusē km nav.
      const exact = odoRows.find(({ r, i }) => !usedOdo.has(i) && dealerVisitDateKey(r.date) === dk && digits(r.odometer) === wk);
      const loose =
        exact ??
        odoRows.find(
          ({ r, i }) => !usedOdo.has(i) && dealerVisitDateKey(r.date) === dk && (!wk || !digits(r.odometer)),
        );
      if (loose) {
        link = loose.i;
        usedOdo.add(loose.i);
      }
    }
    const odo = link != null ? serviceHistory[link]! : null;
    const inferred = inferredCountries?.[wi];
    const ownCountry = odo?.country?.trim() ?? "";
    rows.push({
      key: `w${wi}-o${link ?? "x"}`,
      kind: "visit",
      workIndex: wi,
      odoIndex: link,
      date: w.date || odo?.date || "",
      odometer: digits(w.odometer) ? w.odometer : odo?.odometer ?? "",
      country: ownCountry || (inferred?.country ?? ""),
      countryInferred: !ownCountry && Boolean(inferred?.country) && inferred?.countryInferred !== false,
      location: w.location,
      works: w.works,
    });
  });

  for (const { r, i } of odoRows) {
    if (usedOdo.has(i)) continue;
    rows.push({
      key: `wx-o${i}`,
      kind: "odometer",
      workIndex: null,
      odoIndex: i,
      date: r.date,
      odometer: r.odometer,
      country: r.country,
      countryInferred: false,
      location: "",
      works: "",
    });
  }

  return rows.sort((a, b) => {
    const ka = dateSortMs(a.date);
    const kb = dateSortMs(b.date);
    if (ka !== kb) {
      if (ka === 0) return 1;
      if (kb === 0) return -1;
      return kb - ka;
    }
    const na = Number.parseInt(digits(a.odometer), 10) || 0;
    const nb = Number.parseInt(digits(b.odometer), 10) || 0;
    if (na !== nb) return nb - na;
    if (a.kind !== b.kind) return a.kind === "visit" ? -1 : 1;
    return 0;
  });
}

/** Saglabāšanas forma: sakārtots, bez tukšām rindām; tukšs saraksts = viena tukša rinda (kā līdz šim). */
function finalize(state: DealerVisitsState): DealerVisitsState {
  const odo = sortAutoRecordsDescending(state.serviceHistory.filter(autoRecordsRowHasData));
  const works = sortAutoRecordsServiceWorkRows(state.serviceWorks.filter(autoRecordsServiceWorkRowHasData));
  return {
    serviceHistory: odo.length > 0 ? odo : [{ date: "", odometer: "", country: "" }],
    serviceWorks: works.length > 0 ? works : [{ date: "", odometer: "", location: "", works: "" }],
  };
}

/** Labojums vienai apvienotajai rindai - raksta vizītē un / vai odometra rādījumā. */
export function applyDealerVisitPatch(
  state: DealerVisitsState,
  row: Pick<DealerVisitViewRow, "workIndex" | "odoIndex" | "date" | "odometer" | "country" | "location" | "works">,
  patch: DealerVisitPatch,
): DealerVisitsState {
  const serviceHistory = [...state.serviceHistory];
  const serviceWorks = [...state.serviceWorks];
  const km = patch.odometer != null ? normalizeAutoRecordsOdometer(patch.odometer) : undefined;
  const date = patch.date != null ? patch.date.trim() : undefined;
  const next = {
    date: date ?? row.date,
    odometer: km ?? row.odometer,
    country: patch.country != null ? patch.country.trim() : row.country,
    location: patch.location != null ? patch.location : row.location,
    works: patch.works != null ? patch.works : row.works,
  };

  let workIndex = row.workIndex;
  if (workIndex != null && serviceWorks[workIndex]) {
    const cur = serviceWorks[workIndex]!;
    serviceWorks[workIndex] = {
      ...cur,
      ...(date != null ? { date } : {}),
      ...(km != null ? { odometer: km } : {}),
      ...(patch.location != null ? { location: patch.location } : {}),
      ...(patch.works != null ? { works: patch.works } : {}),
    };
  } else if ((patch.location ?? "").trim() || (patch.works ?? "").trim()) {
    // «Tikai odometrs» kļūst par vizīti.
    serviceWorks.push({ date: next.date, odometer: next.odometer, location: next.location, works: next.works });
    workIndex = serviceWorks.length - 1;
  }

  if (row.odoIndex != null && serviceHistory[row.odoIndex]) {
    const cur = serviceHistory[row.odoIndex]!;
    serviceHistory[row.odoIndex] = {
      ...cur,
      ...(date != null ? { date } : {}),
      ...(km != null ? { odometer: km } : {}),
      ...(patch.country != null ? { country: patch.country.trim() } : {}),
    };
  } else if (patch.country != null && patch.country.trim() && digits(next.odometer) && next.date.trim()) {
    // Vizītei bez odometra rādījuma valsts glabājas jaunā rādījumā ar to pašu datumu un km.
    serviceHistory.push({ date: next.date.trim(), odometer: digits(next.odometer), country: patch.country.trim() });
  }

  return finalize({ serviceHistory, serviceWorks });
}

/** Jauna rinda: ar servisu / darbiem - vizīte (+ rādījums, ja ir km); citādi tikai odometra rādījums. */
export function addDealerVisit(state: DealerVisitsState, input: DealerVisitPatch): DealerVisitsState {
  const date = (input.date ?? "").trim();
  const km = normalizeAutoRecordsOdometer(input.odometer ?? "");
  const country = (input.country ?? "").trim();
  const location = input.location ?? "";
  const works = input.works ?? "";
  const serviceHistory = [...state.serviceHistory];
  const serviceWorks = [...state.serviceWorks];
  const isVisit = Boolean(location.trim() || works.trim());
  if (isVisit) {
    serviceWorks.push({ date, odometer: km, location, works });
    if (km && date) serviceHistory.push({ date, odometer: km, country });
  } else if (date || km || country) {
    serviceHistory.push({ date, odometer: km, country });
  }
  return finalize({ serviceHistory, serviceWorks });
}

/** Dzēš rindu: vizīti un tai piesaistīto odometra rādījumu. */
export function deleteDealerVisitRow(
  state: DealerVisitsState,
  row: Pick<DealerVisitViewRow, "workIndex" | "odoIndex">,
): DealerVisitsState {
  return finalize({
    serviceHistory: state.serviceHistory.filter((_, i) => i !== row.odoIndex),
    serviceWorks: state.serviceWorks.filter((_, i) => i !== row.workIndex),
  });
}

/** Ievades kļūdu atzīmes apvienotajām rindām (atslēga -> kļūda). */
export function dealerVisitEntryErrors(
  rows: readonly DealerVisitViewRow[],
  opts: { now?: Date } = {},
): Map<string, OdometerEntryError> {
  const readings = rows.map((r) => ({
    date: r.date,
    km: digits(r.odometer) ? r.odometer : null,
    country: r.countryInferred ? "" : r.country,
  }));
  const out = new Map<string, OdometerEntryError>();
  for (const e of detectOdometerEntryErrors(readings, opts)) {
    const row = rows[e.index];
    if (row) out.set(row.key, e);
  }
  return out;
}
