/**
 * Sadales piedziņas tabula (Nils 17.12, B): «ķēde vai siksna» un citi dzinēja koda fakti TIKAI no
 * pārbaudītas tabulas - attiecas uz VISIEM auditiem. Ne modeļa, ne cilvēka atmiņas lieta.
 *
 * - Tabulā tikai kodi ar ≥2 neatkarīgiem publiskiem avotiem (detaļu katalogs / TecDoc komplekts /
 *   ražotāja SSP). Pretrunīgus kodus NELIEK.
 * - Koda nav tabulā -> verifikācija ar diviem neatkarīgiem modeļiem (`lib/tech-risk-verify.ts`);
 *   rezultāts kešā kā «neapstiprināts», līdz operators apstiprina (`lib/timing-drive-cache-store.ts`).
 * - Deterministisks sargs `checkTimingDriveText`: «ķēde» pret «siksna» pretruna ar tabulu jebkurā laukā
 *   (arī ar roku labotā, pirms PDF).
 *
 * Tīrs fails (klients + serveris).
 */
import { splitIntoSentences } from "@/lib/lv-sentences";

export type TimingDriveKind = "belt" | "chain" | "gears";

/**
 * verified - tabula (≥2 avoti) vai operatora apstiprināts keša ieraksts;
 * unconfirmed - divi modeļi sakrīt, operators vēl nav apstiprinājis;
 * mismatch - modeļi nesakrīt / operators noraidīja: tekstā ķēdi/siksnu nenosauc.
 */
export type TimingDriveStatus = "verified" | "unconfirmed" | "mismatch";

export type TimingDriveSource = { title: string; url: string; accessed: string };

export type TimingDriveEntry = {
  id: string;
  /** Precīzi dzinēja kodi (lielie burti, bez atstarpēm). */
  codes: readonly string[];
  /** Koda saimes prefiksi (piem. «N57D30» -> N57D30O1, N57D30T0). Tikai, ja visai saimei vienāds. */
  prefixes?: readonly string[];
  /** Saimes nosaukums adminam (piem. «VW EA111 1.4 16V MPI»). */
  family: string;
  drive: TimingDriveKind;
  /** Siksnu / ķēžu skaits, ja avoti to saka. */
  count?: number;
  /** front = piedziņas/skriemeļu pusē; rear = kārbas/spararata pusē. */
  location?: "front" | "rear";
  sources: readonly TimingDriveSource[];
  addedAt: string;
};

/** Viens atrisināts fakts konkrētam pasūtījumam (tabula vai kešs). */
export type TimingDriveFact = {
  code: string;
  drive: TimingDriveKind | null;
  count?: number;
  location?: "front" | "rear";
  status: TimingDriveStatus;
  origin: "table" | "cache";
  family?: string;
  sources: TimingDriveSource[];
};

/**
 * SĒKLAS TABULA (17.12.2026). Katram ierakstam ≥2 neatkarīgi avoti; pretrunīgie kodi nav iekļauti.
 * Jaunu ierakstu pievieno tikai ar avotiem (sk. `timing-drive.test.ts` - formas sargs).
 */
const A = "2026-12-17";
const src = (title: string, url: string, accessed = A): TimingDriveSource => ({ title, url, accessed });

export const TIMING_DRIVE_TABLE: readonly TimingDriveEntry[] = [
  {
    id: "vag_ea111_14_16v_mpi_two_belts",
    codes: ["BBY", "BUD", "BXW", "CGGA", "CGGB"],
    family: "VW EA111 1.4 16V MPI",
    drive: "belt",
    count: 2,
    sources: [
      src(
        "Gates K025565XS (1.4 16V BBY): divas zobsiksnas 5565XS + 5516XS, 2 spriegotāji, 2 vadrullīši",
        "https://www.supercheapauto.com.au/p/gates-k025565xs-timing-component-kit/SPO6389430.html",
      ),
      src(
        "Gates K025565XS zobsiksnas komplekts - der BUD, BXW, CGGB",
        "https://www.winparts.co.uk/engine-parts-accessories/timing-and-belts/timing-belt/c606/timing-belt-set-powergrip-k025565xs-gates/p186876.html",
      ),
      src(
        "Gates K045565XS zobsiksnas komplekts - der CGGA (Golf VI, Octavia II), BUD, BXW, BBY",
        "https://www.winparts.co.uk/engine-parts-accessories/timing-and-belts/timing-belt/c606/timing-belt-kit-k045565xs-gates/p1614725.html",
      ),
    ],
    addedAt: A,
  },
  {
    id: "vag_ea111_12_tsi_chain",
    codes: ["CBZA", "CBZB", "CBZC"],
    family: "VW EA111 1.2 TSI",
    drive: "chain",
    sources: [
      src(
        "febi bilstein sadales ķēdes komplekts (150 posmi) Golf 6 1.2 TSI CBZA / CBZB",
        "https://www.mecatechnic.com/en-GB/p/timing-chain-kit-febi-bilstein-for-volkswagen-golf-6-1.2-tsi-before-112011_GC60470",
      ),
      src("Wikipedia: VW EA111 1.2 TSI - roller chain-driven SOHC", "https://en.wikipedia.org/wiki/Volkswagen_EA111_engine"),
    ],
    addedAt: A,
  },
  {
    id: "vag_ea111_14_tsi_chain",
    codes: ["BMY", "BLG", "CAXA", "CAVA"],
    family: "VW EA111 1.4 TSI",
    drive: "chain",
    sources: [
      src(
        "febi 171596 sadales ķēdes komplekts - BMY, BLG, CAXA, CAVA, CAVD, CTHA",
        "https://www.winparts.co.uk/engine-parts-accessories/timing-and-belts/timing-chain/c1175/timing-chain-kit-171596-febi/p1327611.html",
      ),
      src(
        "ET Engineteam RS0049 sadales ķēdes komplekts 1.4 TSI (BLG, BMY, CAVA, CAXA)",
        "https://engineteam.com/en/article-detail/view/124453",
      ),
    ],
    addedAt: A,
  },
  {
    id: "vag_ea288_belt",
    codes: ["CRLB", "CRBC", "CUNA", "DFGA", "DFFA", "DFSF", "DTUA"],
    family: "VW EA288 2.0 TDI",
    drive: "belt",
    sources: [
      src("Gates TechTips #020 - VAG timing system replacement intervals", "https://www.techtips.ie/Gates/vag-timing-system-replacement-intervals.pdf", "2026-10-17"),
      src("RWC Motorsport - VW TDI maintenance schedule by engine code", "https://www.rwcmotorsport.com/tech/tdi-maintenance.php", "2026-10-17"),
    ],
    addedAt: A,
  },
  {
    id: "vag_ea189_20cr_belt",
    codes: ["CBDB", "CBAB", "CFFB", "CFHC", "CBBB"],
    family: "VW EA189 2.0 TDI CR",
    drive: "belt",
    sources: [
      src("ContiTech - VW 2.0L CBDB common rail timing belt guide", "https://www.techtips.ie/Contitech/vw-20l-cbdb-common-rail-engines-timing-belt-guide-1.pdf", "2026-10-17"),
      src("RWC Motorsport - VW TDI maintenance schedule by engine code", "https://www.rwcmotorsport.com/tech/tdi-maintenance.php", "2026-10-17"),
    ],
    addedAt: A,
  },
  {
    id: "vag_30tdi_ea896_four_chains",
    codes: ["ASB", "BKS", "BKN", "BMK", "BUG", "BUN", "CASA", "CASB", "CATA", "CCWA", "CCWB", "CDYA", "CDYC"],
    family: "VAG 3.0 V6 TDI EA896 (1. paaudze)",
    drive: "chain",
    count: 4,
    location: "rear",
    sources: [
      src("Audi SSP 479 - ķēžu skaits samazināts no četrām (1. paaudze) uz divām", "https://www.vag-technique.fr/ext_files/ssp/vw/SSP_479_Audi_3.0_L_V6_TDI_engine_seconde_g%C3%A9n%C3%A9ration_EN.pdf", "2026-10-17"),
      src("PowerUP: Audi 3.0 TDI EA896 vs EA897 - četras ķēdes 1. paaudzei", "https://powerupszczecin.pl/en/audi-3-0-v6-tdi-ea896-ea897-faults-timing-chains/", "2026-10-17"),
    ],
    addedAt: A,
  },
  {
    id: "vag_30tdi_ea897_two_chains",
    codes: ["CDTA", "CDTB", "CDUC", "CDUD", "CJMA", "CJGD", "CKVB", "CKVC", "CLAA", "CLAB", "CRCA", "CRCD", "CNRB", "CPNB", "CTBA", "CVVA", "CVWA"],
    family: "VAG 3.0 V6 TDI EA897",
    drive: "chain",
    count: 2,
    location: "rear",
    sources: [
      src("Audi SSP 479, Chain drive and valvegear: divas ķēdes", "https://www.vag-technique.fr/ext_files/ssp/vw/SSP_479_Audi_3.0_L_V6_TDI_engine_seconde_g%C3%A9n%C3%A9ration_EN.pdf", "2026-10-17"),
      src("VW Workshop Manual Touareg 3.0 TDI CR gen II, RG15 camshaft timing chain", "https://www.scribd.com/document/709620189/Engine-Crca-Cjma-Cjgd-Cnrb-Cvva-Cvwa-Crcd-Repair-Manual-Eng", "2026-10-17"),
      src("Lymm Engine Parts: 059109229AA (206 un 136 posmu ķēde) CLAA, CRCA, CDUC", "https://www.lymmengineparts.co.uk/timing-chain-kits/audi-timing-chain-kit-059109229AA-45008", "2026-10-17"),
    ],
    addedAt: A,
  },
  {
    id: "bmw_n47_chain_rear",
    codes: ["N47"],
    prefixes: ["N47D20", "N47D16"],
    family: "BMW N47",
    drive: "chain",
    location: "rear",
    sources: [
      src("febi FTEC015: N47 timing chain is located at the rear of the engine, close to the transmission", "https://cdn.partsfinder.bilsteingroup.com/pf-document/FTEC015_GB.PDF"),
      src("Burch Motor Works - N47 timing chain replacement", "https://burchmotorworks.co.uk/performance-and-maintenance/timing-chain-replacement/", "2026-10-17"),
      src("ScegliAuto - N47 ķēžu maiņa bez dzinēja izcelšanas nav iespējama", "https://www.scegliauto.com/en/video/bmw/tutorial/87666/", "2026-10-17"),
    ],
    addedAt: A,
  },
  {
    id: "bmw_n57_b47_chain_rear",
    codes: ["N57", "B47"],
    prefixes: ["N57D30", "B47D20"],
    family: "BMW N57 / B47",
    drive: "chain",
    location: "rear",
    sources: [
      src("bmwengines.uk: N57 timing chain, rear-mounted", "https://bmwengines.uk/technical/n57-timing-chain-or-belt", "2026-10-17"),
      src("PowerUP: BMW N47/B47 timing chains (rear)", "https://powerupszczecin.pl/en/bmw-n47-and-b47-timing-chains-symptoms-and-replacement/", "2026-10-17"),
      src("Meksta: BMW B47 (chain at flywheel end)", "https://meksta.com/en/engines/bmw-b47", "2026-10-17"),
    ],
    addedAt: A,
  },
  {
    id: "bmw_m57_chain_front",
    codes: ["M57"],
    prefixes: ["M57D25", "M57D30", "M57TU"],
    family: "BMW M57",
    drive: "chain",
    location: "front",
    sources: [
      src("bmwengines.uk: M57 timing chain (front)", "https://bmwengines.uk/technical/m57-timing-chain-or-belt", "2026-10-17"),
      src("cargeek: BMW M57 specs and common faults", "https://cargeek.org/engines/bmw-m57", "2026-10-17"),
    ],
    addedAt: A,
  },
  {
    id: "mb_om651_chain_rear",
    codes: [],
    prefixes: ["OM651"],
    family: "Mercedes OM651",
    drive: "chain",
    location: "rear",
    sources: [
      src("Mercedes-Benz OM651 Service Manual", "https://manualmachine.com/mercedes/om651/28654484-service-manual/", "2026-10-17"),
      src("MOTOR-TALK: OM651 Steuerkette-Wechsel ohne Getriebe- und Motorausbau", "https://www.motor-talk.de/forum/om651-steuerkette-wechsel-ohne-getriebe-motorausbau-t7149228.html", "2026-10-17"),
    ],
    addedAt: A,
  },
  {
    id: "mb_om642_chain",
    codes: [],
    prefixes: ["OM642"],
    family: "Mercedes OM642",
    drive: "chain",
    sources: [
      src("MB LI05.10-P-049909: Engine 642 noises after engine start (ķēdes izstiepšanās)", "https://dot.report/bulletins/10135867", "2026-10-17"),
      src("Jeep WK OM642 3.0 CRD service information: chain-driven DOHC", "https://johnmeister.com/jeep/WK-old/WK-OM642-TECH/OM642-WK-CRD-engine.pdf", "2026-10-17"),
    ],
    addedAt: A,
  },
  {
    id: "renault_m9r_chain",
    codes: [],
    prefixes: ["M9R"],
    family: "Renault/Nissan/Opel M9R 2.0 dCi",
    drive: "chain",
    sources: [
      src(
        "febi 30639 sadales ķēdes komplekts - Vivaro A 2.0 CDTI M9R 782 / M9R 630",
        "https://www.winparts.co.uk/engine-parts-accessories/timing-and-belts/timing-chain/c1175/timing-chain-kit-30639-febi/p118296.html",
      ),
      src("AutoHints: Renault M9R 2.0 - camshaft drive timing chain", "https://www.autohints.com/renault-m9r-2l-160hp-inline-4-cylinder-engine-13203"),
    ],
    addedAt: A,
  },
  {
    id: "renault_r9m_chain",
    codes: [],
    prefixes: ["R9M"],
    family: "Renault/Nissan/Opel R9M 1.6 dCi",
    drive: "chain",
    sources: [
      src("Dolz: timing chain kit for R9M engine (R9M uses a timing chain)", "https://www.idolz.com/en/timing-chain-kit-for-r9m-engine/"),
      src(
        "febi 106357 sadales ķēdes komplekts - R9M 402/408/409/413/450/452",
        "https://www.winparts.co.uk/engine-parts-accessories/timing-and-belts/timing-chain/c1175/timing-chain-kit-106357-febi/p1067902.html",
      ),
    ],
    addedAt: A,
  },
];

export function normalizeEngineCode(raw: string | null | undefined): string {
  return (raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function entryMatches(entry: TimingDriveEntry, code: string): boolean {
  if (entry.codes.some((c) => normalizeEngineCode(c) === code)) return true;
  return (entry.prefixes ?? []).some((p) => code.startsWith(normalizeEngineCode(p)));
}

/** Tabulas ieraksts dzinēja kodam (vai null). Precīzs kods uzvar pār prefiksu. */
export function findTimingDriveEntry(rawCode: string | null | undefined): TimingDriveEntry | null {
  const code = normalizeEngineCode(rawCode);
  if (code.length < 3) return null;
  const exact = TIMING_DRIVE_TABLE.find((e) => e.codes.some((c) => normalizeEngineCode(c) === code));
  if (exact) return exact;
  return TIMING_DRIVE_TABLE.find((e) => entryMatches(e, code)) ?? null;
}

export function timingDriveFactFromEntry(code: string, entry: TimingDriveEntry): TimingDriveFact {
  return {
    code: normalizeEngineCode(code),
    drive: entry.drive,
    ...(entry.count ? { count: entry.count } : {}),
    ...(entry.location ? { location: entry.location } : {}),
    status: "verified",
    origin: "table",
    family: entry.family,
    sources: [...entry.sources],
  };
}

/** Tabulas fakts kodam (verified) vai null. */
export function lookupTimingDrive(rawCode: string | null | undefined): TimingDriveFact | null {
  const entry = findTimingDriveEntry(rawCode);
  return entry ? timingDriveFactFromEntry(rawCode ?? "", entry) : null;
}

/**
 * Pārbaudēm (critic, pirms PDF): tabula uzvar; citādi kartē saglabātais verifikācijas rezultāts.
 * Kartes fakts der tikai, ja tas ir par to pašu kodu.
 */
export function resolveTimingDriveForCheck(
  engineCode: string | null | undefined,
  stored?: TimingDriveFact | null,
): TimingDriveFact | null {
  const table = lookupTimingDrive(engineCode);
  if (table) return table;
  if (!stored) return null;
  const code = normalizeEngineCode(engineCode);
  if (code && normalizeEngineCode(stored.code) !== code) return null;
  return stored;
}

// ---------------------------------------------------------------------------------------------
// Teksts
// ---------------------------------------------------------------------------------------------

const DRIVE_LV: Record<TimingDriveKind, string> = {
  belt: "zobsiksna",
  chain: "sadales ķēde",
  gears: "zobratu piedziņa",
};

export function timingDriveLabelLv(fact: Pick<TimingDriveFact, "drive" | "count" | "location">): string {
  if (!fact.drive) return "nav pārbaudīts";
  const base = DRIVE_LV[fact.drive];
  const count =
    fact.count && fact.count > 1
      ? fact.drive === "belt"
        ? ` (${fact.count} siksnas)`
        : fact.drive === "chain"
          ? ` (${fact.count} ķēdes)`
          : ""
      : "";
  const loc = fact.location === "rear" ? ", dzinēja aizmugurē (kārbas pusē)" : fact.location === "front" ? ", dzinēja priekšā" : "";
  return `${base}${count}${loc}`;
}

/** Bloks kartes / teksta / QA promptam. */
export function timingDrivePromptBlock(fact: TimingDriveFact | null, rawCode?: string | null): string {
  const code = fact?.code || normalizeEngineCode(rawCode) || "kods nav zināms";
  if (!fact || fact.status === "mismatch" || !fact.drive) {
    return `SADALES PIEDZIŅA (${code}): NAV PĀRBAUDĪTA. Neraksti «ķēde», «zobsiksna» vai «sadales siksna» un nesauc sadales piedziņas tipu vai maiņu kā faktu. Kartē sadales piedziņu neliec kā risku ar konkrētu tipu.`;
  }
  const label = timingDriveLabelLv(fact);
  const opposite = fact.drive === "belt" ? "ķēde" : fact.drive === "chain" ? "zobsiksna" : "ķēde vai siksna";
  if (fact.status === "unconfirmed") {
    return `SADALES PIEDZIŅA (${code}): ${DRIVE_LV[fact.drive]} - divu neatkarīgu modeļu verifikācija, operators vēl nav apstiprinājis. Drīkst rakstīt tikai «${DRIVE_LV[fact.drive]}», bez skaita un novietojuma detaļām. Vārdu «${opposite}» šim dzinējam NELIETO.`;
  }
  return `SADALES PIEDZIŅA (${code}, pārbaudīta tabula - avoti ir svarīgāki par meklēšanu): ${label}. Vārdu «${opposite}» šim dzinējam NELIETO.`;
}

// Teikuma līmeņa atpazīšana ----------------------------------------------------------------

/** «ķēde», kas nav sadales ķēde (starpnieku ķēde, eļļas sūkņa ķēde, balansvārpstu ķēde…). */
const NON_TIMING_CHAIN_RE =
  /(?:starpnieku|īpašnieku|piegādes|pārdevēju|tirdzniecības|loģistikas|eļļas\s+sūkņa|balansvārpst\p{L}*|balansēšanas\s+vārpst\p{L}*|sniega|pārnesumkārbas|kārbas|reduktora|kardāna|notikumu|darījumu)\s+ķēd\p{L}*|ķēdes\s+reakcij\p{L}*/giu;
const CHAIN_WORD_RE = /(?<!\p{L})ķēd\p{L}*|\btiming\s+chain\b|steuerkette/giu;
/** Bez šī konteksta «ķēde» teikumā nav sadales ķēde. */
const TIMING_CONTEXT_RE = /sadal|dzinēj|motor|spriegotāj|vadotn|izstiep|fāz|vārpst|timing|steuer/iu;
const BELT_WORD_RE = /zobsiksn\p{L}*|sadales\s+siksn\p{L}*|\btiming\s+belt\b|zahnriemen/giu;
/** Noliegums tieši pirms vārda: «nevis ķēde», «nav zobsiksnas», «ne ķēde». */
const NEGATED_BEFORE_RE = /(?:^|[\s,(])(?:nevis|ne|nav|nekā|bez)\s+(?:\p{L}+\s+){0,1}$/iu;

function nonNegatedMatches(sentence: string, re: RegExp): string[] {
  const out: string[] = [];
  for (const m of sentence.matchAll(re)) {
    const before = sentence.slice(Math.max(0, (m.index ?? 0) - 30), m.index ?? 0);
    if (NEGATED_BEFORE_RE.test(before)) continue;
    out.push(m[0]);
  }
  return out;
}

export function sentenceMentionsTimingChain(sentence: string, engineCode?: string | null): boolean {
  const cleaned = sentence.replace(NON_TIMING_CHAIN_RE, " ");
  if (nonNegatedMatches(cleaned, CHAIN_WORD_RE).length === 0) return false;
  if (/timing\s+chain|steuerkette|sadales\s+ķēd/iu.test(cleaned)) return true;
  const code = normalizeEngineCode(engineCode);
  return TIMING_CONTEXT_RE.test(cleaned) || (code.length >= 3 && cleaned.toUpperCase().includes(code));
}

export function sentenceMentionsTimingBelt(sentence: string): boolean {
  return nonNegatedMatches(sentence, BELT_WORD_RE).length > 0;
}

function sentencesOf(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split("\n")) {
    for (const raw of splitIntoSentences(line)) {
      const s = raw.trim();
      if (s) out.push(s);
    }
  }
  return out;
}

export type TimingDriveIssue = {
  kind: "contradiction" | "both_words" | "unverified_mention";
  level: "E" | "W";
  sentence: string;
  /** Īss LV paskaidrojums operatoram (bija / būs). */
  message: string;
};

/**
 * Sargs pret «ķēde» / «siksna» pretrunu ar tabulu vienā laukā.
 * - tabula/kešs: belt + teksts «ķēde» -> E; chain + teksts «zobsiksna» -> E;
 * - mismatch (modeļi nesakrīt / operators noraidīja): jebkura ķēde/siksna -> E «nerakstīt»;
 * - nav fakta: abi vārdi vienam dzinējam -> E; viens vārds -> W «nepārbaudīts».
 * Palīgagregātu (piedziņas) siksna, starpnieku ķēde u.c. netiek skaitīti.
 */
export function checkTimingDriveText(
  text: string,
  fact: TimingDriveFact | null,
  engineCode?: string | null,
): TimingDriveIssue[] {
  const code = fact?.code || normalizeEngineCode(engineCode);
  const codeLabel = code || "šim dzinējam";
  const out: TimingDriveIssue[] = [];
  const chainSentences: string[] = [];
  const beltSentences: string[] = [];
  for (const s of sentencesOf(text)) {
    if (sentenceMentionsTimingChain(s, code)) chainSentences.push(s);
    if (sentenceMentionsTimingBelt(s)) beltSentences.push(s);
  }
  if (chainSentences.length === 0 && beltSentences.length === 0) return out;

  if (fact && fact.drive && fact.status !== "mismatch") {
    const want = timingDriveLabelLv(fact);
    const wrong = fact.drive === "belt" ? chainSentences : fact.drive === "chain" ? beltSentences : [...chainSentences, ...beltSentences];
    const saidLv = fact.drive === "belt" ? "ķēde" : fact.drive === "chain" ? "zobsiksna" : "ķēde/siksna";
    const tag = fact.status === "unconfirmed" ? "divu modeļu verifikācija (neapstiprināta)" : "pārbaudīta tabula";
    for (const s of new Set(wrong)) {
      out.push({
        kind: "contradiction",
        level: "E",
        sentence: s,
        message: `Sadales piedziņa ${codeLabel}: bija «${saidLv}», būs «${want}» (${tag}). Teikumu labo vai dzēs; ja šaubas - pārbaudi ETKA pēc VIN.`,
      });
    }
    return out;
  }

  if (fact && fact.status === "mismatch") {
    for (const s of new Set([...chainSentences, ...beltSentences])) {
      out.push({
        kind: "unverified_mention",
        level: "E",
        sentence: s,
        message: `Sadales piedziņa ${codeLabel} nav droša (avoti / modeļi nesakrīt) - ķēdi vai siksnu nenosauc. Pārbaudi ETKA pēc VIN.`,
      });
    }
    return out;
  }

  if (chainSentences.length > 0 && beltSentences.length > 0) {
    out.push({
      kind: "both_words",
      level: "E",
      sentence: beltSentences[0]!,
      message: `Tekstā ${codeLabel} ir gan «ķēde», gan «zobsiksna» - vienam dzinējam nekad abi. Pārbaudi ETKA pēc VIN.`,
    });
    return out;
  }
  for (const s of new Set([...chainSentences, ...beltSentences])) {
    out.push({
      kind: "unverified_mention",
      level: "W",
      sentence: s,
      message: `Sadales piedziņa ${codeLabel} nav tabulā - nepārbaudīts fakts. Pārbaudi ETKA pēc VIN.`,
    });
  }
  return out;
}

function isHeadingLine(line: string): boolean {
  const t = line.trim();
  return t.length > 0 && t.length <= 70 && !/[.!?:;,]$/.test(t);
}

/**
 * Ģenerēšanas gala sargs: izmet teikumus ar E līmeņa ķēdes/siksnas problēmu (pretruna tabulai,
 * nedrošs fakts). Teksts, kur nekas nav jāmet, atgriežas nemainīts.
 */
export function stripTimingDriveContradictions(
  text: string,
  fact: TimingDriveFact | null,
  engineCode?: string | null,
): string {
  const bad = new Set(
    checkTimingDriveText(text, fact, engineCode)
      .filter((i) => i.level === "E" && i.kind !== "both_words")
      .map((i) => i.sentence),
  );
  if (bad.size === 0) return text;
  const src = text.split("\n");
  const emptied = new Set<number>();
  const lines = src.map((line, i) => {
    const parts = splitIntoSentences(line);
    const kept = parts.filter((p) => !bad.has(p.trim()));
    if (kept.length === parts.length) return line;
    const next = kept.join("").replace(/\s+/g, " ").trim();
    if (!next) emptied.add(i);
    return next;
  });
  // Virsraksts, kura vienīgā rindkopa izmesta, arī ārā (nav «tukšas» sadaļas).
  for (const i of emptied) {
    const h = i - 1;
    if (h < 0) continue;
    const head = lines[h]!.trim();
    const nextNonEmpty = lines.slice(i + 1).find((l) => l.trim());
    const bodyGone = nextNonEmpty === undefined || lines[i + 1]?.trim() === "" || isHeadingLine(nextNonEmpty);
    if (head && isHeadingLine(head) && bodyGone) lines[h] = "";
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

// ---------------------------------------------------------------------------------------------
// 17.12 (2. kārta): pārbaudītu faktu raksta tieši - «M9R dzinējam ir sadales ķēde.»
// ---------------------------------------------------------------------------------------------

/** Koda forma tekstam: precīzs tabulas kods vai saimes prefikss (M9R630 -> «M9R»). */
export function timingDriveDisplayCode(rawCode: string | null | undefined): string {
  const code = normalizeEngineCode(rawCode);
  const entry = findTimingDriveEntry(code);
  if (!entry) return code;
  if (entry.codes.some((c) => normalizeEngineCode(c) === code)) return code;
  const prefix = (entry.prefixes ?? []).map(normalizeEngineCode).find((p) => code.startsWith(p));
  return prefix || code;
}

const COUNT_LV: Record<number, string> = { 2: "divas", 3: "trīs", 4: "četras" };

/** «M9R dzinējam ir sadales ķēde.» / «CGGA dzinējam ir divas zobsiksnas.» / «… dzinēja aizmugurē (kārbas pusē).» */
export function timingDriveCanonicalSentence(fact: TimingDriveFact | null, rawCode?: string | null): string {
  if (!fact || fact.status !== "verified" || !fact.drive) return "";
  const code = timingDriveDisplayCode(rawCode || fact.code);
  if (!code) return "";
  const what =
    fact.drive === "belt"
      ? fact.count && fact.count > 1
        ? `${COUNT_LV[fact.count] ?? fact.count} zobsiksnas`
        : "zobsiksna"
      : fact.drive === "chain"
        ? fact.count && fact.count > 1
          ? `${fact.count} sadales ķēdes`
          : "sadales ķēde"
        : "zobratu sadales piedziņa";
  const loc = fact.location === "rear" ? " dzinēja aizmugurē (kārbas pusē)" : "";
  return `${code} dzinējam ir ${what}${loc}.`;
}

const VAGUE_TIMING_SENTENCE_RE =
  /^(?:Saskaņā\s+ar|Pēc|Atbilstoši)\s+(?:tehnisk|ražotāj|pieejam|specifikācij)\p{L}*(?:\s+(?:dat|specifikācij|informācij)\p{L}*)?,?\s+(?:šim\s+|šī\s+)?(?:\S+\s+)?(?:dzinēj\p{L}*\s+)?(?:ir|izmanto|izmantota|tiek\s+izmantota)\s+[^.!?]*?(?:ķēd|zobsiksn|siksn)[^.!?]*[.!?]/iu;

/**
 * «Saskaņā ar tehniskajiem datiem dzinējam ir sadales ķēde.» -> «M9R dzinējam ir sadales ķēde.», ja fakts tabulā
 * pārbaudīts. Citādi teksts netiek mainīts.
 */
export function canonicalizeTimingDriveSentences(text: string, fact: TimingDriveFact | null, rawCode?: string | null): string {
  const canonical = timingDriveCanonicalSentence(fact, rawCode);
  if (!canonical || !text) return text;
  return text
    .split("\n")
    .map((line) =>
      line
        .split(/(?<=[.!?])\s+(?=\p{Lu})/u)
        .map((s) => (VAGUE_TIMING_SENTENCE_RE.test(s.trim()) ? canonical : s))
        .join(" "),
    )
    .join("\n");
}
