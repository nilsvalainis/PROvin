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
  /**
   * 17.12 (reālais tests): kanonisks pilns teikums - kods to ieliek, ja modelis soli izlaida vai sajauca
   * ar citas valsts soli («Car-Pass … kā arī kopā ar pārdevēju numuru salīdzināšana CSDD»).
   */
  sentenceLv: string;
  /** Pazīme, ka teksts šo soli jau min. */
  keyRe: RegExp;
};

export const COUNTRY_NEXT_STEP_TABLE: Readonly<Record<string, CountryNextStepEntry>> = {
  BE: {
    iso: "BE",
    document: "Car-Pass",
    issuer: "izsniedz Beļģijas īpašniekam (pārdevējam Beļģijā tas jānodod pircējam)",
    obtainableWithoutSeller: false,
    stepLv:
      "Car-Pass dokuments, kurā ir visi Beļģijā fiksētie nobraukuma rādījumi - to var saņemt tikai no iepriekšējā īpašnieka vai pārdevēja; citos veidos šie dati nav iegūstami",
    sentenceLv:
      "Beļģijas perioda nobraukuma rādījumus apliecina Car-Pass dokuments - to var saņemt tikai no iepriekšējā īpašnieka vai pārdevēja, citos veidos šie dati nav iegūstami.",
    keyRe: /Car-?Pass/i,
  },
  NL: {
    iso: "NL",
    document: "NAP tellerrapport",
    issuer: "Nīderlandes nobraukuma reģistrs (NAP); pilnu rādījumu vēsturi izsniedz īpašniekam",
    obtainableWithoutSeller: false,
    stepLv:
      "NAP tellerrapport (Nīderlandes nobraukuma reģistra izraksts ar visiem rādījumiem) - pilno izrakstu saņem iepriekšējais īpašnieks vai pārdevējs; publiski redzams tikai vērtējums „loģisks / neloģisks”",
    sentenceLv:
      "Nīderlandes perioda rādījumus apliecina NAP tellerrapport - pilno izrakstu var saņemt tikai iepriekšējais īpašnieks vai pārdevējs.",
    keyRe: /\bNAP\b|tellerrapport/i,
  },
  DE: {
    iso: "DE",
    document: "HU apskašu protokoli (TÜV / GTÜ / DEKRA) un servisa grāmatiņa vai rēķini",
    issuer: "centrāla nobraukuma reģistra Vācijā nav; dokumenti ir īpašnieka rīcībā",
    obtainableWithoutSeller: false,
    stepLv:
      "Vācijas tehnisko apskašu (HU - TÜV, GTÜ, DEKRA) protokoli un servisa grāmatiņa vai servisa rēķini - centrāla nobraukuma reģistra Vācijā nav, tāpēc tos var saņemt tikai no iepriekšējā īpašnieka vai pārdevēja; citos veidos šie dati nav iegūstami",
    sentenceLv:
      "Vācijas perioda nobraukumu var apliecināt HU apskašu protokoli (TÜV, GTÜ, DEKRA) un servisa grāmatiņa vai rēķini - centrāla reģistra Vācijā nav, tos var saņemt tikai no iepriekšējā īpašnieka vai pārdevēja.",
    keyRe: /T[ÜU]V|\bHU\b|DEKRA|GTÜ/u,
  },
  SE: {
    iso: "SE",
    document: "Zviedrijas reģistra apskates rādījumi",
    issuer: "Zviedrijas transportlīdzekļu reģistrs; pēc numura publiski",
    obtainableWithoutSeller: true,
    stepLv: "Zviedrijas reģistra tehniskās apskates rādījumi, kas pēc Zviedrijas numura ir pieejami publiski",
    sentenceLv:
      "Zviedrijas perioda rādījumus var pārbaudīt Zviedrijas reģistra tehniskās apskates datos, kas pēc Zviedrijas numura ir pieejami publiski.",
    keyRe: /Zviedrijas\s+reģistr/iu,
  },
  FI: {
    iso: "FI",
    document: "Somijas reģistra apskates rādījumi",
    issuer: "Somijas transportlīdzekļu reģistrs; pēc numura vai VIN",
    obtainableWithoutSeller: true,
    stepLv: "Somijas reģistra tehniskās apskates rādījumi, ko var pieprasīt pēc Somijas numura vai VIN",
    sentenceLv:
      "Somijas perioda rādījumus var pārbaudīt Somijas reģistra tehniskās apskates datos, ko var pieprasīt pēc Somijas numura vai VIN.",
    keyRe: /Somijas\s+reģistr/iu,
  },
  EE: {
    iso: "EE",
    document: "Igaunijas reģistra apskates rādījumi",
    issuer: "Igaunijas Transporta pārvalde; pēc numura vai VIN publiski",
    obtainableWithoutSeller: true,
    stepLv: "Igaunijas reģistra tehniskās apskates rādījumi, kas pēc numura vai VIN ir pieejami publiski",
    sentenceLv:
      "Igaunijas perioda rādījumus var pārbaudīt Igaunijas reģistra tehniskās apskates datos, kas pēc numura vai VIN ir pieejami publiski.",
    keyRe: /Igaunijas\s+reģistr/iu,
  },
  DK: {
    iso: "DK",
    document: "Dānijas reģistra apskates (syn) rādījumi",
    issuer: "Dānijas motorreģistrs; pēc numura publiski",
    obtainableWithoutSeller: true,
    stepLv: "Dānijas reģistra tehniskās apskates rādījumi, kas pēc Dānijas numura ir pieejami publiski",
    sentenceLv:
      "Dānijas perioda rādījumus var pārbaudīt Dānijas reģistra tehniskās apskates datos, kas pēc Dānijas numura ir pieejami publiski.",
    keyRe: /Dānijas\s+reģistr/iu,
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
  sentenceLv:
    "Pirms reģistrācijas Latvijā auto identitāti un pašreizējo odometra rādījumu oficiāli fiksē numuru salīdzināšana CSDD.",
  keyRe: /numuru\s+salīdzināšan|agregātu\s+numur/iu,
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
  /** 17.12 (BMW): valsts (ISO2), kurā bija PĒDĒJAIS rādījums pirms krituma pie ievešanas - tās dokumenti kritumu izskaidro. */
  dropCountryIso?: string | null;
};

export type ReportNextStep = { steps: CountryNextStepEntry[] };

export const NEXT_STEP_MIN_GAP_MONTHS = 36;

/**
 * Izvēle (17.12: TIKAI VIENS solis - reālajā testā modelis sajauca Car-Pass ar numuru salīdzināšanu «kopā ar pārdevēju»):
 * 1) kritums pie ievešanas no ārvalsts -> tās valsts dokuments (izskaidro kritumu);
 * 2) robs ≥ 3 gadi ārvalstī -> tās valsts dokuments (publisku reģistru iesaka tikai, ja no tā vēl nav rādījumu);
 * 3) citādi LV nereģistrēts -> numuru salīdzināšana CSDD. Nekā nav -> tukšs (rindkopu izlaiž).
 */
export function resolveReportNextStep(input: ReportNextStepInput): ReportNextStep {
  const dropIso = (input.dropCountryIso || "").toUpperCase();
  if (dropIso && dropIso !== "LV" && COUNTRY_NEXT_STEP_TABLE[dropIso]) {
    return { steps: [COUNTRY_NEXT_STEP_TABLE[dropIso]!] };
  }
  const iso = (input.gapCountryIso || input.lastForeignIso || "").toUpperCase();
  if (input.longestGapMonths >= NEXT_STEP_MIN_GAP_MONTHS && iso && iso !== "LV") {
    const entry = COUNTRY_NEXT_STEP_TABLE[iso];
    if (entry && !(entry.obtainableWithoutSeller && input.readingCountryIsos?.has(iso))) return { steps: [entry] };
  }
  if (input.lvStatus === "unregistered") return { steps: [LV_UNREGISTERED_NEXT_STEP] };
  return { steps: [] };
}

/** Visi tabulas soļi (arī LV) - pretrunu tīrīšanai tekstā. */
export const ALL_NEXT_STEP_ENTRIES: readonly CountryNextStepEntry[] = [
  ...Object.values(COUNTRY_NEXT_STEP_TABLE),
  LV_UNREGISTERED_NEXT_STEP,
];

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
    lines.push(`- Kanonisks teikums (vari lietot burtiski): „${s.sentenceLv}”`);
  }
  lines.push("- Tikai šis viens solis; citu valstu dokumentus vai numuru salīdzināšanu šajā teikumā NEJAUC.");
  return lines.join("\n");
}
