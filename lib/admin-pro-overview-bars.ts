/**
 * PRO pasūtījuma skata joslas: valstu laika josla (visi avoti) un vienots nobraukuma diapazons katram avotam.
 * Tikai attēlošana no jau ievadītajiem datiem; nekas netiek izdomāts.
 */

import { parseDotOrIsoDateToMs } from "@/lib/clean-date-str";
import { countryLabelToIso2 } from "@/lib/country-names-lv";
import { parseOdometerKm } from "@/lib/unified-mileage";
import type { CountryTimeline } from "@/lib/vehicle-country-timeline";

export type CountryTimelineSegment = {
  country: string;
  startMs: number;
  endMs: number;
  startYear: number;
  endYear: number;
  /** `2022` vai `2023-25` */
  yearLabel: string;
  /** 03.12 (variants A): pilsētas šajā posmā (hronoloģiski, bez dublikātiem); tukšs - rindu nerāda. */
  cities?: string[];
};

function yearRangeLabel(startYear: number, endYear: number): string {
  if (startYear === endYear) return String(startYear);
  const sameCentury = Math.floor(startYear / 100) === Math.floor(endYear / 100);
  return sameCentury ? `${startYear}-${String(endYear).slice(2)}` : `${startYear}-${endYear}`;
}

/** Secīgi viena valsts ieraksti → viens posms. */
export function buildCountryTimelineSegments(timeline: CountryTimeline): CountryTimelineSegment[] {
  const out: CountryTimelineSegment[] = [];
  for (const p of timeline.points) {
    const last = out[out.length - 1];
    if (last && last.country === p.country) {
      last.endMs = p.ms;
      continue;
    }
    out.push({ country: p.country, startMs: p.ms, endMs: p.ms, startYear: 0, endYear: 0, yearLabel: "" });
  }
  for (const s of out) {
    s.startYear = new Date(s.startMs).getUTCFullYear();
    s.endYear = new Date(s.endMs).getUTCFullYear();
    s.yearLabel = yearRangeLabel(s.startYear, s.endYear);
  }
  return out;
}

/** Posma platums: pēc laika līdz nākamā posma sākumam; vismaz 1 vienība, lai īss posms paliek redzams. */
export function countryTimelineSegmentWeights(segments: CountryTimelineSegment[]): number[] {
  const DAY = 24 * 60 * 60 * 1000;
  return segments.map((s, i) => {
    const next = segments[i + 1];
    const end = next ? next.startMs : s.endMs;
    return Math.max(1, Math.round((end - s.startMs) / (30 * DAY)));
  });
}

export type MileageRangeInput = { date: string; km: string };

export type MileageRange = {
  firstYear: number;
  lastYear: number;
  firstKm: number;
  lastKm: number;
  readings: number;
};

/** Pirmais un pēdējais derīgais rādījums pēc datuma. Bez derīga datuma + km rindām: `null`. */
export function summarizeMileageRange(rows: readonly MileageRangeInput[]): MileageRange | null {
  const valid = rows
    .map((r) => ({ ms: parseDotOrIsoDateToMs(r.date), km: parseOdometerKm(r.km ?? "") }))
    .filter((r): r is { ms: number; km: number } => r.ms > 0 && r.km != null)
    .sort((a, b) => a.ms - b.ms || a.km - b.km);
  if (valid.length === 0) return null;
  const first = valid[0]!;
  const last = valid[valid.length - 1]!;
  return {
    firstYear: new Date(first.ms).getUTCFullYear(),
    lastYear: new Date(last.ms).getUTCFullYear(),
    firstKm: first.km,
    lastKm: last.km,
    readings: valid.length,
  };
}

export function formatKmLv(km: number): string {
  return String(Math.round(km)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
}

/** Admin joslā zem gadiem rāda ne vairāk kā tik pilsētu; pārējās «+N». */
export const COUNTRY_TIMELINE_CITIES_SHOWN = 2;

function evidenceMs(date: string): number {
  const t = date.trim();
  const month = t.match(/^(\d{1,2})\.(\d{4})$/);
  if (month) return Date.UTC(Number(month[2]), Number(month[1]) - 1, 1);
  return parseDotOrIsoDateToMs(t);
}

/**
 * 03.12 (Nils, variants A): katram posmam pilsētas no notikumu vietām (AutoDNA / CarVertical / dīleris).
 * Pilsēta pieder posmam, kura laikā [sākums; nākamā posma sākums) ir notikums; ja pilsētas valsts zināma
 * un nesakrīt ar posma valsti - neliek (nekas netiek izdomāts).
 */
export function attachCitiesToCountrySegments(
  segments: CountryTimelineSegment[],
  evidence: readonly { date: string; city: string; countryIso: string | null }[],
): CountryTimelineSegment[] {
  if (segments.length === 0 || evidence.length === 0) return segments;
  const sorted = evidence
    .map((e) => ({ ...e, ms: evidenceMs(e.date) }))
    .filter((e) => e.ms > 0 && e.city.trim())
    .sort((a, b) => a.ms - b.ms);
  return segments.map((s, i) => {
    const next = segments[i + 1];
    const segIso = countryLabelToIso2(s.country);
    const cities: string[] = [];
    const seen = new Set<string>();
    for (const e of sorted) {
      if (e.ms < s.startMs) continue;
      if (next && e.ms >= next.startMs) continue;
      if (e.countryIso && segIso && e.countryIso !== segIso) continue;
      const key = e.city.trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      cities.push(e.city.trim());
    }
    return cities.length > 0 ? { ...s, cities } : s;
  });
}

/** «Jelgava, Rīga +2» - teksts zem gadiem. */
export function countryTimelineCitiesLabel(cities: readonly string[] | undefined): string {
  const list = (cities ?? []).filter(Boolean);
  if (list.length === 0) return "";
  const shown = list.slice(0, COUNTRY_TIMELINE_CITIES_SHOWN).join(", ");
  const more = list.length - COUNTRY_TIMELINE_CITIES_SHOWN;
  return more > 0 ? `${shown} +${more}` : shown;
}
