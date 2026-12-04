/**
 * 04.12.2026 (WUAZZZF27MNZ00142, Audi RS 6, SE -> NL 2021): car.info rindām valsti nedrīkst piešķirt automātiski.
 *
 * Parseris visām lapas rindām liek lapas tirgus valsti («Zviedrija»), arī pēc eksporta / noņemšanas no
 * uzskaites un sludinājumiem, kas nav Zviedrijā. PDF laika joslā tas deva Zviedrijas karogu 2026. gada
 * sludinājumam, bet odometra rindā «Nīderlande / Zviedrija».
 *
 * Noteikums rindai, kurai valsts ir tikai lapas tirgus (pēc automātiskas piešķiršanas):
 * 1) valsts no paša ieraksta teksta («To an individual in Netherlands», «... in Lithuania»), ja tāda ir;
 * 2) citādi lapas tirgus valsts tikai līdz izvešanas datumam (eksports, īpašnieka maiņa uz citu valsti,
 *    noņemšana no uzskaites; ja lapa saka «previously been exported» bez datēta eksporta - pēdējā «noņemts
 *    no satiksmes»);
 * 3) pēc izvešanas datuma - valsts tukša (nav karoga, nav «X / Y»).
 * Bez izvešanas pierādījuma nekas nemainās. Funkcijas ir tīras un idempotentas.
 */
import { countryIsoFromLvLocative, countryLabelToIso2, iso2ToLvDisplayName } from "@/lib/country-names-lv";

type RowLike = { date?: string; country?: string };
type TimelineLike = RowLike & { event?: string };

function isoDay(raw: string | undefined): string {
  const t = (raw ?? "").trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const lv = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(t);
  if (lv) return `${lv[3]}-${lv[2]!.padStart(2, "0")}-${lv[1]!.padStart(2, "0")}`;
  return "";
}

const IN_COUNTRY_RE = /\b(?:in|to|from)\s+(?:the\s+)?([A-ZÅÄÖÜ][\p{L}]{3,}(?:\s+[A-Z][\p{L}]{2,})?)/gu;

/** Valsts no ieraksta teksta («... in Lithuania», «To an individual in Netherlands»); "" ja tekstā nav. */
export function carinfoEventTextCountry(event: string): string {
  const t = (event ?? "").replace(/\s+/g, " ");
  for (const m of t.matchAll(IN_COUNTRY_RE)) {
    const cand = m[1]!.trim();
    for (const part of [cand, cand.split(" ")[0]!]) {
      const iso = countryLabelToIso2(part);
      if (iso) return iso2ToLvDisplayName(iso);
    }
  }
  // Latviskais lokatīvs («privātpersonai Nīderlandē», «Lietuvā»), kā ieraksti glabājas pēc `cleanCarinfoEventText`.
  for (const w of t.match(/\p{L}{5,}/gu) ?? []) {
    if (!/[āē]$/u.test(w)) continue;
    const iso = countryIsoFromLvLocative(w.replace(/^./u, (c) => c.toUpperCase()));
    if (iso) return iso2ToLvDisplayName(iso);
  }
  return "";
}

const EXPORT_EVENT_RE = /^eksportēts|\beksportēts\b|^exported|vehicle exported/iu;
const DEREGISTERED_RE = /^noņemts no uzskaites|^deregistered/iu;
const OFF_TRAFFIC_RE = /^noņemts no satiksmes|^not in traffic/iu;
const PREVIOUSLY_EXPORTED_RE = /previously been exported|eksportēts/iu;

type DepartureInput = {
  timeline: TimelineLike[];
  rawUnprocessedData?: string;
  autoNotes?: string;
  /** Datēti eksporti no parsera (ISO). */
  exportDates?: string[];
};

/** Pirmā izvešanas diena (ISO) vai "" - nav pierādījuma, ka auto pametis lapas tirgus valsti. */
export function carinfoDepartureIso(input: DepartureInput, market: string): string {
  const days: string[] = [];
  for (const d of input.exportDates ?? []) if (isoDay(d)) days.push(isoDay(d));
  for (const r of input.timeline) {
    const day = isoDay(r.date);
    const ev = (r.event ?? "").trim();
    if (!day || !ev) continue;
    if (EXPORT_EVENT_RE.test(ev) || DEREGISTERED_RE.test(ev)) {
      days.push(day);
      continue;
    }
    const c = carinfoEventTextCountry(ev);
    if (c && c !== market && /īpašnieka maiņa|owner/iu.test(ev)) days.push(day);
  }
  const notes = input.autoNotes ?? "";
  for (const m of notes.matchAll(/Eksportēts[^.\n]*?\((\d{1,2}\.\d{1,2}\.\d{4})\)/gu)) {
    if (isoDay(m[1])) days.push(isoDay(m[1]));
  }
  if (days.length > 0) return days.sort()[0]!;
  const flagged = PREVIOUSLY_EXPORTED_RE.test(`${input.rawUnprocessedData ?? ""}\n${notes}`);
  if (!flagged) return "";
  const off = input.timeline
    .filter((r) => OFF_TRAFFIC_RE.test((r.event ?? "").trim()) && isoDay(r.date))
    .map((r) => isoDay(r.date))
    .sort();
  return off.length > 0 ? off[off.length - 1]! : "";
}

/**
 * Rindām ar automātiski piešķirto lapas tirgus valsti (`market`) - valsts pēc ieraksta teksta vai izvešanas datuma.
 * Citu valsti nesošas rindas netiek aiztiktas.
 */
export function assignCarinfoRowCountries<
  T extends {
    mileage: Array<RowLike>;
    timeline: Array<TimelineLike>;
    rawUnprocessedData?: string;
    autoNotes?: string;
  },
>(block: T, market: string, exportDates: string[] = []): T {
  if (!market) return block;
  const departure = carinfoDepartureIso(
    { timeline: block.timeline, rawUnprocessedData: block.rawUnprocessedData, autoNotes: block.autoNotes, exportDates },
    market,
  );
  let changed = false;
  const decide = (r: RowLike, event: string): string | null => {
    const cur = (r.country ?? "").trim();
    if (cur !== market) return null;
    const fromText = event ? carinfoEventTextCountry(event) : "";
    if (fromText && fromText !== market) return fromText;
    if (!departure) return null;
    const day = isoDay(r.date);
    // Bez datuma - lapas pašreizējais stāvoklis, tātad jau pēc izvešanas.
    if (day && day <= departure) return null;
    return "";
  };
  const fix = <R extends RowLike>(rows: R[], withEvent: boolean): R[] =>
    rows.map((r) => {
      const next = decide(r, withEvent ? ((r as TimelineLike).event ?? "") : "");
      if (next === null) return r;
      changed = true;
      return { ...r, country: next };
    });
  const mileage = fix(block.mileage, false);
  const timeline = fix(block.timeline, true);
  return changed ? { ...block, mileage, timeline } : block;
}
