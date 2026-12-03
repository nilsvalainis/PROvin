/**
 * 03.12 (galvenais): nobraukuma rindas valsts PDF attēlošanai (tabula, krituma bloks, skaitļi).
 *
 * - Ja rindas laukā ir viena atpazīstama valsts - tā.
 * - Apvienotā rinda («Dānija / Zviedrija / Dānija»): ja visas daļas ir viena valsts - tā.
 * - Citādi valsts no avota, TIKAI ja avots ir vienas valsts reģistrs (CSDD = LV, DĀNIJAS REĢISTRI / nummerplade = DK,
 *   Transportstyrelsen = SE, mnt.ee = EE u.c.) un tas nav pretrunā ar laukā minētajām valstīm.
 * - car.info (bloks «ZVIEDRIJAS REĢISTRI», arī «… (car.info)») NAV vienas valsts avots: tirgus var būt DK/SE/NO/FI
 *   (#1485 nosaka pēc lapas un labo rindas valsts lauku). Tam valsts tikai no rindas lauka, nekad no avota nosaukuma.
 * - Daudzvalstu avoti (AutoDNA, CarVertical, dīleris, CARFAX, sludinājums) valsti nedod - neizdomājam.
 */
import { countryLabelToIso2, iso2ToLvDisplayName } from "@/lib/country-names-lv";

const SINGLE_COUNTRY_SOURCES: Array<{ re: RegExp; iso: string }> = [
  { re: /^CSDD\b|e\.csdd\.lv/i, iso: "LV" },
  { re: /DĀNIJAS REĢISTRI|nummerplade|tjekbil|motorregister|applus bilsyn/i, iso: "DK" },
  { re: /transportstyrelsen/i, iso: "SE" },
  { re: /SOMIJAS REĢISTRI|traficom/i, iso: "FI" },
  { re: /NĪDERLANDES REĢISTRI|finnik|\bRDW\b/i, iso: "NL" },
  { re: /mnt\.ee|lkf\.ee|Igaunijas reģistrs/i, iso: "EE" },
  { re: /car-pass/i, iso: "BE" },
];

/** car.info avoti (bloka nosaukums vai «(car.info)» piezīme) - tirgus nav zināms no nosaukuma. */
const CARINFO_SOURCE_RE = /car\.info|ZVIEDRIJAS REĢISTRI|biluppgifter/i;

/** Vienas valsts reģistra avota ISO2; daudzvalstu / nezināms avots - null. */
export function singleCountrySourceIso(sourceLabel: string): string | null {
  const t = sourceLabel.trim();
  if (!t || CARINFO_SOURCE_RE.test(t)) return null;
  for (const s of SINGLE_COUNTRY_SOURCES) if (s.re.test(t)) return s.iso;
  return null;
}

/** Valsts nosaukums (LV) attēlošanai vai "" (nav zināma). */
export function mileageRowDisplayCountry(r: {
  country: string;
  sourceLabel: string;
  sourceLabels?: string[];
}): string {
  const raw = (r.country ?? "").trim();
  if (raw && countryLabelToIso2(raw)) return raw;
  const isos = [...new Set(raw.split("/").map((p) => countryLabelToIso2(p.trim())).filter((x): x is string => Boolean(x)))];
  if (isos.length === 1) return iso2ToLvDisplayName(isos[0]!);
  const fromSources = [
    ...new Set(
      [r.sourceLabel, ...(r.sourceLabels ?? [])].map(singleCountrySourceIso).filter((x): x is string => Boolean(x)),
    ),
  ];
  // Galvenais avots ir priekšroka; ja tas ir daudzvalstu, der tikai viennozīmīgs reģistrs.
  const primary = singleCountrySourceIso(r.sourceLabel);
  const pick = primary ?? (fromSources.length === 1 ? fromSources[0]! : null);
  if (!pick) return "";
  if (isos.length > 0 && !isos.includes(pick)) return "";
  return iso2ToLvDisplayName(pick);
}
