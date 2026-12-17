/**
 * Kopsavilkuma NĀKAMAIS SOLIS pēc valsts (Nils 17.12.2026, Golf etalons).
 *
 * Nila etalonā robu nobraukuma vēsturē beidz konkrēts, adresātam izpildāms solis («Car-Pass no iepriekšējā
 * īpašnieka» / «numuru salīdzināšana CSDD») un godīgi «citos veidos šie dati nav iegūstami». Modelis valstu
 * dokumentus nezina (FlashMax rakstīja vispārīgi «var pieprasīt no importētāja»), tāpēc tie ir šeit - tabulā.
 *
 * Tīrs fails (bez servera importiem).
 */

export type CountryNextStepEntry = {
  iso: string;
  /** Dokuments / pārbaude (drīkst minēt kopsavilkumā kā dokumenta nosaukumu). */
  document: string;
  /** Kas izsniedz vai kur pieejams. */
  issuer: string;
  /** Vai pircējs to var iegūt bez pārdevēja / iepriekšējā īpašnieka. */
  obtainableWithoutSeller: boolean;
  /** Gatavs teikuma kodols modelim (latviski, bez avotu nosaukumiem). */
  stepLv: string;
};

export const COUNTRY_NEXT_STEP_TABLE: Readonly<Record<string, CountryNextStepEntry>> = {
  BE: {
    iso: "BE",
    document: "Car-Pass",
    issuer: "izsniedz Beļģijas īpašniekam (pārdevējam Beļģijā tas jānodod pircējam)",
    obtainableWithoutSeller: false,
    stepLv:
      "Car-Pass dokuments, kurā ir visi Beļģijā fiksētie nobraukuma rādījumi - to var saņemt tikai no iepriekšējā īpašnieka vai pārdevēja; citos veidos šie dati nav iegūstami",
  },
  NL: {
    iso: "NL",
    document: "NAP tellerrapport",
    issuer: "Nīderlandes nobraukuma reģistrs (NAP); pilnu rādījumu vēsturi izsniedz īpašniekam",
    obtainableWithoutSeller: false,
    stepLv:
      "NAP tellerrapport (Nīderlandes nobraukuma reģistra izraksts ar visiem rādījumiem) - pilno izrakstu saņem iepriekšējais īpašnieks vai pārdevējs; publiski redzams tikai vērtējums „loģisks / neloģisks”",
  },
  DE: {
    iso: "DE",
    document: "TÜV (HU) protokoli un servisa grāmatiņa",
    issuer: "centrāla nobraukuma reģistra Vācijā nav; dokumenti ir īpašnieka rīcībā",
    obtainableWithoutSeller: false,
    stepLv:
      "Vācijas tehniskās apskates (TÜV / HU) protokoli un servisa grāmatiņa - centrāla nobraukuma reģistra Vācijā nav, tāpēc tos var saņemt tikai no iepriekšējā īpašnieka vai pārdevēja; citos veidos šie dati nav iegūstami",
  },
  SE: {
    iso: "SE",
    document: "Zviedrijas reģistra apskates rādījumi",
    issuer: "Zviedrijas transportlīdzekļu reģistrs; pēc numura publiski",
    obtainableWithoutSeller: true,
    stepLv: "Zviedrijas reģistra tehniskās apskates rādījumi, kas pēc Zviedrijas numura ir pieejami publiski",
  },
  FI: {
    iso: "FI",
    document: "Somijas reģistra apskates rādījumi",
    issuer: "Somijas transportlīdzekļu reģistrs; pēc numura vai VIN",
    obtainableWithoutSeller: true,
    stepLv: "Somijas reģistra tehniskās apskates rādījumi, ko var pieprasīt pēc Somijas numura vai VIN",
  },
  EE: {
    iso: "EE",
    document: "Igaunijas reģistra apskates rādījumi",
    issuer: "Igaunijas Transporta pārvalde; pēc numura vai VIN publiski",
    obtainableWithoutSeller: true,
    stepLv: "Igaunijas reģistra tehniskās apskates rādījumi, kas pēc numura vai VIN ir pieejami publiski",
  },
  DK: {
    iso: "DK",
    document: "Dānijas reģistra apskates (syn) rādījumi",
    issuer: "Dānijas motorreģistrs; pēc numura publiski",
    obtainableWithoutSeller: true,
    stepLv: "Dānijas reģistra tehniskās apskates rādījumi, kas pēc Dānijas numura ir pieejami publiski",
  },
};

/** LV: ievests, Latvijā vēl nav reģistrēts. */
export const LV_UNREGISTERED_NEXT_STEP: CountryNextStepEntry = {
  iso: "LV",
  document: "numuru salīdzināšana CSDD",
  issuer: "CSDD, ar auto klātienē pirms reģistrācijas Latvijā",
  obtainableWithoutSeller: false,
  stepLv:
    "numuru salīdzināšana CSDD pirms reģistrācijas Latvijā (oficiāli fiksē identitāti un pašreizējo odometra rādījumu) - to var izdarīt tikai kopā ar pārdevēju un auto",
};

export const NEXT_STEP_BLOCK_HEADER = "NĀKAMAIS SOLIS";

export type ReportNextStepInput = {
  /** Valsts (ISO2), kurā ir garākais nobraukuma robs; ja nav zināma - pēdējā ārvalsts. */
  gapCountryIso?: string | null;
  lastForeignIso?: string | null;
  /** Garākais posms bez rādījumiem (mēn.). */
  longestGapMonths: number;
  lvStatus?: "registered" | "deregistered" | "unregistered" | "unknown";
  /** Valstis (ISO2), no kurām jau ir nobraukuma rādījumi pasūtījumā. */
  readingCountryIsos?: ReadonlySet<string>;
};

export type ReportNextStep = { steps: CountryNextStepEntry[] };

export const NEXT_STEP_MIN_GAP_MONTHS = 36;

/**
 * Izvēle: robs ≥ 3 gadi ārvalstī -> tās valsts dokuments (publisku reģistru iesaka tikai, ja no tā vēl nav rādījumu);
 * LV nereģistrēts -> numuru salīdzināšana CSDD. Nekā nav -> tukšs (rindkopu izlaiž).
 */
export function resolveReportNextStep(input: ReportNextStepInput): ReportNextStep {
  const steps: CountryNextStepEntry[] = [];
  const iso = (input.gapCountryIso || input.lastForeignIso || "").toUpperCase();
  if (input.longestGapMonths >= NEXT_STEP_MIN_GAP_MONTHS && iso && iso !== "LV") {
    const entry = COUNTRY_NEXT_STEP_TABLE[iso];
    if (entry && !(entry.obtainableWithoutSeller && input.readingCountryIsos?.has(iso))) steps.push(entry);
  }
  if (input.lvStatus === "unregistered") steps.push(LV_UNREGISTERED_NEXT_STEP);
  return { steps };
}

/** Uzvednes bloks. Tukšs, ja soļa nav. */
export function formatReportNextStepBlock(next: ReportNextStep): string {
  if (next.steps.length === 0) {
    return `${NEXT_STEP_BLOCK_HEADER}: nav - rindkopu par nākamo soli NERAKSTI.`;
  }
  const lines = [
    `${NEXT_STEP_BLOCK_HEADER} (no valstu dokumentu tabulas; vienā teikumā: konkrētā darbība, kas to var izdarīt, un godīgi, ja citādi dati nav iegūstami; dokumentu nosaukumus drīkst minēt):`,
  ];
  for (const s of next.steps) {
    lines.push(`- ${s.stepLv}${s.obtainableWithoutSeller ? "" : " [bez pārdevēja nav iegūstams]"}`);
  }
  if (next.steps.length > 1) lines.push("- Ja ir vairāki: apvieno vienā teikumā ar „vai”.");
  return lines.join("\n");
}
