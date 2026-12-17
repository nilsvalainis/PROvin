/**
 * Odometra anomālija pēc TRAJEKTORIJAS (Nils 17.12.2026, Vivaro FlashMax).
 *
 * Vivaro: DE dīleris 08.2018 148 053 km, CSDD ārvalstu DE 20.03.2020 90 409 km, 16.03.2022 214 553 km,
 * 10.04.2024 254 062 km, LV 266 163 km. Kopsavilkums rakstīja «manipulāciju pazīmju nav» (aizliegts), noslēguma
 * pārbaude to pārrakstīja uz «visticamāk ievades kļūda» (pārāk kategoriski).
 *
 * Deterministiski:
 * - IZOLĒTS ZEMS RĀDĪJUMS: rādījums zem iepriekšējā maksimuma, pēc kura secība atgriežas IEPRIEKŠĒJĀ līknē
 *   (tilts no pēdējā rādījuma pirms krituma līdz nākamajam pēc tā atbilst iepriekšējam tempam) - kanonisks teksts
 *   «… visticamāk, tā ir ieraksta kļūda, taču ieteicams pārbaudīt …».
 * - ĪSTS SAMAZINĀJUMS: pēc krituma secība turpinās no ZEMĀKĀ līmeņa (BMW 230 000 -> 215 078 -> 244 636) -
 *   cits kanonisks teksts.
 * Abos gadījumos aizliegts «manipulāciju pazīmju nav» / «bez neatbilstībām» kopsavilkumā un nobraukuma laukā.
 *
 * Tīrs fails.
 */

export type TrajectoryReading = { date: string; km: number };

export type OdometerLowReading = {
  kind: "isolated_low" | "real_drop";
  /** Zemā rādījuma datums (DD.MM.GGGG vai kā avotā). */
  date: string;
  km: number;
  prevDate: string;
  prevKm: number;
  nextDate?: string;
  nextKm?: number;
};

/** Kritums, ko ņem vērā (km un daļa no iepriekšējā). */
export const LOW_READING_MIN_DROP_KM = 5000;
export const LOW_READING_MIN_DROP_SHARE = 0.05;
/** Atgriešanās pie iepriekšējā līmeņa pusgada laikā - izolēts rādījums neatkarīgi no tempa. */
const QUICK_RETURN_DAYS = 183;
/** Tilts pāri zemajam rādījumam atbilst iepriekšējam tempam, ja attiecība ir šajās robežās. */
const BRIDGE_MIN_RATIO = 0.4;
const BRIDGE_MAX_RATIO = 2.5;
const YEAR_MS = 365.25 * 24 * 3600 * 1000;

function parseMs(raw: string): number {
  const t = (raw ?? "").trim();
  let m = t.match(/\b(\d{1,2})[./-](\d{1,2})[./-]((?:19|20)\d{2})\b/);
  if (m) return Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = t.match(/\b((?:19|20)\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = t.match(/\b(\d{1,2})[./]((?:19|20)\d{2})\b/);
  if (m) return Date.UTC(Number(m[2]), Number(m[1]) - 1, 1);
  return 0;
}

type Pt = { t: number; km: number; date: string };

/** Klasificē rādījumus zem iepriekšējā maksimuma. Pēdējo rādījumu (nav nākamā) klasificē kā īstu samazinājumu. */
export function classifyLowOdometerReadings(readings: readonly TrajectoryReading[]): OdometerLowReading[] {
  const raw: Pt[] = readings
    .filter((r) => r.km > 0)
    .map((r) => ({ t: parseMs(r.date), km: r.km, date: r.date.trim() }))
    .filter((p) => p.t > 0)
    .sort((a, b) => a.t - b.t || b.km - a.km);
  // Viens punkts uz datumu (lielākais).
  const pts: Pt[] = [];
  for (const p of raw) {
    const last = pts[pts.length - 1];
    if (last && last.t === p.t) continue;
    pts.push(p);
  }
  const out: OdometerLowReading[] = [];
  let peakIdx = 0;
  for (let i = 1; i < pts.length; i++) {
    const peak = pts[peakIdx]!;
    const cur = pts[i]!;
    if (cur.km >= peak.km) {
      peakIdx = i;
      continue;
    }
    const drop = peak.km - cur.km;
    if (drop < LOW_READING_MIN_DROP_KM || drop < peak.km * LOW_READING_MIN_DROP_SHARE) continue;
    const next = pts.slice(i + 1).find((p) => p.t > cur.t);
    const base: OdometerLowReading = {
      kind: "real_drop",
      date: cur.date,
      km: cur.km,
      prevDate: peak.date,
      prevKm: peak.km,
      ...(next ? { nextDate: next.date, nextKm: next.km } : {}),
    };
    if (!next) {
      out.push(base);
      continue;
    }
    // Iepriekšējais temps: no pirmā rādījuma līdz maksimumam.
    const first = pts[0]!;
    const prevYears = (peak.t - first.t) / YEAR_MS;
    const prevRate = prevYears > 0.25 ? (peak.km - first.km) / prevYears : null;
    const bridgeYears = (next.t - peak.t) / YEAR_MS;
    const bridgeRate = bridgeYears > 0 ? (next.km - peak.km) / bridgeYears : -1;
    const quick = (next.t - cur.t) / (24 * 3600 * 1000) <= QUICK_RETURN_DAYS;
    const rateOk =
      prevRate == null || prevRate <= 0
        ? true
        : bridgeRate / prevRate >= BRIDGE_MIN_RATIO && bridgeRate / prevRate <= BRIDGE_MAX_RATIO;
    const returns = next.km >= peak.km && (quick || rateOk);
    out.push({ ...base, kind: returns ? "isolated_low" : "real_drop" });
    if (!returns) peakIdx = i; // turpmākā līkne no zemākā līmeņa
  }
  return out;
}

function fmtKm(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** Kanonisks klienta teksts (kopsavilkums, nobraukuma lauks). */
export function odometerLowReadingSentenceLv(r: OdometerLowReading): string {
  if (r.kind === "isolated_low") {
    return `${r.date} rādījums (${fmtKm(r.km)} km) neiekļaujas pārējo rādījumu secībā. Tā kā turpmākie rādījumi turpina iepriekšējo līkni, visticamāk, tā ir ieraksta kļūda, taču ieteicams pārbaudīt šī perioda dokumentus un diagnostikā salīdzināt nobraukumu vadības blokos.`;
  }
  return `Pēc ${r.prevDate} rādījuma (${fmtKm(r.prevKm)} km) ${r.date} fiksēti ${fmtKm(r.km)} km, un turpmākie rādījumi turpina zemāko līkni - tas ir nobraukuma samazinājums par ${fmtKm(r.prevKm - r.km)} km.`;
}

/** Apgalvojumi «nav anomāliju», kas ir aizliegti, ja anomālija IR. */
export const NO_ANOMALY_CLAIM_RE =
  /manipulācij\p{L}*\s+(?:pazīm\p{L}*\s+)?(?:nav|netika|nekonstatē|nav\s+konstatēt)|(?:nav|bez)\s+(?:\p{L}+\s+){0,2}(?:manipulācij|neatbilstīb|anomālij|kritum)\p{L}*|(?:kritumu|neatbilstību|anomāliju)\s+nav|vienmērīg\p{L}*\s+(?:un\s+)?(?:bez|loģisk)/iu;

function sentencesOf(p: string): string[] {
  return p
    .split(/(?<=[.!?…])\s+(?=[\p{Lu}„"«(\d])/u)
    .map((x) => x.trim())
    .filter(Boolean);
}

/**
 * Teksts ar anomāliju: teikumi «manipulāciju pazīmju nav / bez neatbilstībām / kritumu nav» ārā; ja kanoniskā teksta
 * (pēc datuma) nav - ieliek to `insertAt` rindkopā (kopsavilkumā 2.; nobraukuma laukā - pirmā). Bez anomālijas - nemaina.
 */
export function enforceOdometerLowReadingText(
  text: string,
  lows: readonly OdometerLowReading[],
  opts: { insertParagraph?: number } = {},
): string {
  if (!text?.trim() || lows.length === 0) return text;
  const canon = lows.map(odometerLowReadingSentenceLv);
  const paras = text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p, idx) =>
      idx === 0 && (opts.insertParagraph ?? 0) > 0
        ? p
        : sentencesOf(p)
            .filter((s) => !NO_ANOMALY_CLAIM_RE.test(s) || canon.some((c) => c.includes(s)))
            .join(" "),
    )
    .filter(Boolean);
  const missing = lows.filter((l, i) => !paras.some((p) => p.includes(l.date) && p.includes(canon[i]!.slice(0, 40))));
  if (missing.length === 0) return paras.join("\n\n");
  const add = missing.map(odometerLowReadingSentenceLv).join(" ");
  const at = Math.min(opts.insertParagraph ?? 0, Math.max(0, paras.length - 1));
  // Modeļa paša teikumi par šo datumu (pārāk kategoriski) - ārā, ieliek kanonisko.
  const cleaned = paras.map((p, idx) =>
    idx === 0 && at > 0
      ? p
      : sentencesOf(p)
          .filter((s) => !missing.some((l) => s.includes(l.date) || s.includes(fmtKm(l.km))))
          .join(" "),
  );
  const target = cleaned[at] ?? "";
  cleaned[at] = `${target} ${add}`.trim();
  return cleaned.filter(Boolean).join("\n\n");
}
