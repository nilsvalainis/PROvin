/**
 * Valstu pierādījumi no jau aizpildītajiem avotiem (CSDD, LTAB, AutoDNA, CarVertical, citi).
 *
 * Tos izmanto kā papildu „laikposmu”, lai aizpildītu tukšās valsts kolonnas jaunā PDF rindām,
 * kad pati atskaite valsti nenorāda (piem. CarVertical odometra tabula).
 */

import {
  ltabRowHasData,
  mergeSourceBlocksWithDefaults,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import { countryLabelToIso2, normalizeCountryNameLv } from "@/lib/country-names-lv";
import { eventLocationCity } from "@/lib/event-location-city";
import type { CountryTimelineEntry } from "@/lib/vehicle-country-timeline";

export function collectWorkspaceCountryTimeline(
  blocks: WorkspaceSourceBlocks,
): CountryTimelineEntry[] {
  const b = mergeSourceBlocksWithDefaults(blocks);
  const out: CountryTimelineEntry[] = [];

  const push = (date: string, country: string) => {
    const d = date.trim();
    const c = normalizeCountryNameLv(country.trim()) || country.trim();
    if (!d || !c || /nezināma/i.test(c)) return;
    out.push({ date: d, country: c });
  };

  const citi = b.citi_avoti.sections[0];
  const mileageRows = [
    ...b.autodna.serviceHistory,
    ...b.carvertical.serviceHistory,
    ...b.carfax.serviceHistory,
    ...b.auto_records.serviceHistory,
    ...(citi?.serviceHistory ?? []),
    ...(b.csdd.mileageHistory ?? []),
    ...(b.tjekbil.mileage ?? []),
    ...(b.mnt_ee.mileage ?? []),
    ...(b.lkf_ee.mileage ?? []),
    ...(b.carinfo.mileage ?? []),
  ];
  for (const r of mileageRows) push(r.date, r.country);

  const incidentRows = [
    ...b.autodna.incidents,
    ...b.carvertical.incidents,
    ...b.carfax.incidents,
    ...b.ltab.rows,
    ...(citi?.incidents ?? []),
  ].filter(ltabRowHasData);
  for (const r of incidentRows) push(r.csngDate, r.incidentNo);

  return out;
}

/** 03.12: notikuma pilsēta (datums + avota valsts, ja ir) admin laika joslai. */
export type CountryTimelineCityEvidence = {
  /** DD.MM.YYYY */
  date: string;
  city: string;
  /** ISO valsts no rindas valsts vai adreses («…, Germany»); null - nezināma. */
  countryIso: string | null;
};

/**
 * Pilsētas no avotu notikumu vietām: AutoDNA / CarVertical / CARFAX laikposms (`location`) un dīlera servisa
 * vizītes (`serviceWorks.location`). Tikai droša pilsēta (`eventLocationCity`); nekas netiek izdomāts.
 */
export function collectWorkspaceCityEvidence(blocks: WorkspaceSourceBlocks): CountryTimelineCityEvidence[] {
  const b = mergeSourceBlocksWithDefaults(blocks);
  const out: CountryTimelineCityEvidence[] = [];
  const push = (date: string, location: string | undefined, country: string) => {
    const d = date.trim();
    if (!d || !location?.trim()) return;
    const loc = eventLocationCity(location);
    if (!loc) return;
    const rowIso = country.trim() ? countryLabelToIso2(country) : null;
    // Adreses valsts un rindas valsts pretrunā - pilsētu neliek.
    if (rowIso && loc.countryIso && rowIso !== loc.countryIso) return;
    out.push({ date: d, city: loc.city, countryIso: rowIso ?? loc.countryIso });
  };
  for (const blk of [b.autodna, b.carvertical, b.carfax]) {
    for (const r of blk.vehicleHistoryTimeline ?? []) push(r.date, r.location, r.country);
  }
  for (const w of b.auto_records.serviceWorks ?? []) push(w.date, w.location, "");
  return out;
}
