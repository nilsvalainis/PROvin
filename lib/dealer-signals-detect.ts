/**
 * «Signāli ārpus dīlera datiem» - tīra noteikšana no pasūtījuma workspace datiem.
 * Atgriež tikai tipus (viens uz tipu neatkarīgi no avotu skaita); teksti - `lib/dealer-signals.ts`.
 * Avotu nosaukumi un datumi ārā netiek doti; skaitļi - tikai aptuvenais bilžu skaits foto signāliem (Nils 02.12).
 */

import {
  mergeSourceBlocksWithDefaults,
  toPdfLtabManualBlock,
  toPdfManualVendorBlocks,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import {
  DEALER_SIGNAL_KINDS,
  DEALER_SIGNAL_STATUS_VARIANTS,
  type DealerSignalKind,
  type DealerSignalPhotoKind,
  type DealerSignalStatusVariant,
} from "@/lib/dealer-signals-persist";
import { readVendorPdfAiContextText } from "@/lib/vendor-ai-context-fill";
import { vendorReportStatusHits } from "@/lib/vendor-report-warnings";
import { isVinScanWantedSource, vinScanSourceAppliesToVin } from "@/lib/vin-scan/wanted";
import { vinScanAuctionsToCcVinParsed } from "@/lib/order-vin-scan";
import type { SourceIssue } from "@/lib/source-consistency";
import { detectTotalLossFromPdfInput, textIndicatesTotalLoss } from "@/lib/total-loss-detect";
import { collectUnifiedIncidentRows } from "@/lib/unified-incidents";
import {
  AUTODNA_KEY_SECTIONS,
  autodnaSectionCount,
  parseAutodnaPrecheckDetail,
  type AutodnaPrecheck,
} from "@/lib/vin-scan/autodna-precheck";
import type { VinScanIndicator } from "@/lib/vin-scan/types";

export type DealerSignalsDetectInput = {
  sourceBlocks: WorkspaceSourceBlocks | null | undefined;
  /** `checkSourceConsistency` rezultāts (ar admina atzīmēm - noraidītie ir `info`). */
  sourceIssues?: readonly Pick<SourceIssue, "kind" | "severity">[] | null;
  /**
   * Pasūtījuma VIN SCAN rezultāts (Nils 27.11): izsoles, bojājumi, dokumenta statuss arī tad,
   * ja tie vēl nav importēti avotu blokos.
   */
  vinScan?: { indicators?: readonly VinScanIndicator[] | null } | null;
  /** Pasūtījuma VIN: ASV-tikai avoti (NICB) ne-ASV VIN nedod zādzības / bojāejas statusu. Nav - kā agrāk. */
  vin?: string | null;
  /**
   * AutoDNA priekšpārbaude no AutoDNA bloka paneļa (Nils 01.12, A7): tā var būt nolasīta svaigi (pirkuma pogai)
   * vai no kopīgā VIN SCAN momentuzņēmuma, ne pasūtījuma VIN SCAN. null skaits - nav zināms.
   */
  autodnaPrecheck?: { photos: number | null; history: number | null } | null;
};

/** Noteikšanas rezultāts: tipi + īpašā statusa veids (Nils 29.11). */
export type DealerSignalsDetection = {
  kinds: DealerSignalKind[];
  /** Tikai, ja `kinds` satur `special_status`; nav - veids nav nosakāms (neitrāls formulējums). */
  statusVariant?: DealerSignalStatusVariant;
  /** Aptuvenais pieejamo bilžu skaits (Nils 02.12): tikai, ja avotā skaits zināms un > 0. */
  photos?: Partial<Record<DealerSignalPhotoKind, number>>;
};

type Row = Record<string, unknown>;

/**
 * VIN SCAN avoti, kuru «found» ar izsoli nozīmē šī konkrētā auto ASV izsoļu vēsturi
 * (ne modeļa līmeņa datus kā NHTSA sūdzības / atsaukumi).
 */
const US_AUCTION_SCAN_IDS = new Set<string>(["bid_cars", "bidfax", "poctra", "stat_vin", "joj_copart_iaai"]);

/** ASV valsts nosaukums / kods avotu rindās (LV/EN/RU/DE). */
const US_COUNTRY_RE =
  /^(?:us|usa|u\.?s\.?a?\.?|asv|amerikas savienotās valstis|united states(?: of america)?|сша|соединённые штаты(?: америки)?|vereinigte staaten(?: von amerika)?)$/i;

/** ASV izsoļu platformas (cc_vin pārdošanas rindās). */
const US_AUCTION_VENUE_RE = /\b(?:iaai|insurance auto auctions)\b/i;

/** Bojājuma apraksts bez faktiska bojājuma (izsoļu «Normal wear», «None», «Unknown»). */
const NO_DAMAGE_PART_RE = /^(?:none|no damage|nav|nav bojājumu|normal wear(?:\s*(?:&|and)\s*tear)?|unknown|nezināms|n\/a|-)$/i;

/**
 * Īpašs dokumenta / titula statuss (salvage, rebuilt, flood, stolen u.c.). Tikai titula / zīmola / dokumenta laukos.
 */
const SPECIAL_STATUS_RE =
  /\b(?:salvage|rebuilt|rebuildable|reconstructed|flood|water damage|junk|total loss|totaled|non-repairable|irreparable|certificate of destruction|parts only|lemon|hail damage|fire damage|bojāej\p{L}*|totalschaden|stolen|theft|theft recovery)(?![\p{L}\p{N}])/iu;
const STATUS_NEGATION_RE = /\b(?:no|not|none|nav|netika|clean|without|nein|kein\p{L}*|0)\b|ierakst\p{L}* nav|not found|no record/iu;

/** VIN SCAN detaļu rindas ar dokumenta / titula statusu (piem. «Dokuments: Salvage (Georgia)»). */
const SCAN_DOC_LINE_RE = /^\s*(?:dokuments|document|sale document|title(?: \(detalizēts\))?|title type|title brand)\s*:\s*(.+)$/gimu;

/** Ārvalstu reģistri (lkf.ee - apdrošināšana, tā nonāk negadījumos). */
const FOREIGN_REGISTRY_KEYS = ["tjekbil", "finnik", "mnt_ee", "carinfo", "traficom_fi"] as const;

function filled(v: unknown): boolean {
  return typeof v === "string" && v.trim() !== "" && v.trim() !== "-";
}

/** Rinda ar faktu (datums + km vai notikums); tikai valsts / izcelsme neskaitās. */
function registryRowHasFact(row: { date?: string; odometer?: string; event?: string }): boolean {
  return filled(row.date) && (filled(row.odometer) || filled(row.event));
}

/**
 * Nobraukums: dīlera pret reģistru (#1305, ne «info») vai kritisks kritums starp avotiem.
 * Parastie «warn» kritumi (pārrakstīšanās, sludinājums, zema ticamība) netiek skaitīti.
 */
export function hasMileageMismatchSignal(issues: DealerSignalsDetectInput["sourceIssues"]): boolean {
  return (issues ?? []).some(
    (i) =>
      (i.kind === "dealer_registry_mileage" && i.severity !== "info") ||
      (i.kind === "registry_foreign_mileage" && i.severity !== "info") ||
      (i.kind === "mileage_drop" && i.severity === "critical"),
  );
}

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function scanIndicators(input: Pick<DealerSignalsDetectInput, "vinScan">): VinScanIndicator[] {
  return [...(input.vinScan?.indicators ?? [])].filter((i) => i && typeof i === "object");
}

/** VIN SCAN izsoles / bojājumi / tituli / nobraukums cc_vin formā (tas pats, ko imports ieliktu blokā). */
function scanParsed(input: Pick<DealerSignalsDetectInput, "vinScan">) {
  const ind = scanIndicators(input);
  return ind.length > 0 ? vinScanAuctionsToCcVinParsed(ind) : null;
}

/** Bojājuma apraksts ar vismaz vienu faktisku daļu («Front end + Unknown» - jā, «Normal wear» - nē). */
export function isMeaningfulDamageText(text: string): boolean {
  const parts = text
    .split(/\s*(?:\+|,|;|\/|·)\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.some((p) => !NO_DAMAGE_PART_RE.test(p));
}

/** Bojājuma rinda (cc_vin / ASV / VIN SCAN): summa vai faktisks apraksts. */
function damageRowCounts(d: Row): boolean {
  if (filled(d.amount)) return true;
  return isMeaningfulDamageText(str(d.description));
}

/**
 * Bojājumu vēsture: kopējās negadījumu tabulas rindas (ar summu) + rindas bez summas
 * (izsoļu / ASV bojājumi, apdrošināšanas ieraksti ar datumu) + VIN SCAN izsoļu bojājumi.
 */
export function hasIncidentSignal(blocks: WorkspaceSourceBlocks, input: Pick<DealerSignalsDetectInput, "vinScan"> = {}): boolean {
  const vendor = toPdfManualVendorBlocks(blocks);
  const rows = collectUnifiedIncidentRows({
    manualVendorBlocks: vendor,
    manualLtabBlock: toPdfLtabManualBlock(blocks.ltab, { csdd: blocks.csdd }),
    ccVinBlock: blocks.cc_vin,
    asvBlock: blocks.asv,
  });
  if (rows.length > 0) return true;
  // Negadījums ar datumu, bet bez summas (AutoDNA / CarVertical / citi avoti / reģistri).
  if (vendor.some((b) => (b.incidentRows ?? []).some((r) => filled(r.csngDate) || filled(r.lossAmount)))) return true;
  // LTAB (Nils 01.12, A7): rinda ar datumu ir OCTA atlīdzības gadījums arī bez summas («Dati nav pieejami» / tukšs).
  if ((blocks.ltab.rows ?? []).some((r) => /\d/.test(str(r.csngDate)))) return true;
  if (ltabCertificateIncidentCount(blocks.ltab.certificate) > 0) return true;
  if (csddCsngRecordCount(blocks.csdd) > 0) return true;
  if ([...(blocks.cc_vin.damages ?? []), ...(blocks.asv.damages ?? [])].some((d) => damageRowCounts(d as Row))) return true;
  const parsed = scanParsed(input);
  if ((parsed?.damages ?? []).some((d) => damageRowCounts(d as Row))) return true;
  // 04.12 (A7): izsoļu arhīva / ASV atskaites sarkanie karogi («Negadījumi: 2 problēmas», «Fiksētie bojājumi: 1»)
  // arī tad, ja rindas nav izvilktas, un apdrošinātāju / norakstīšanas ieraksti ar datumu.
  if (alertCheckLabels(blocks).some((l) => INCIDENT_CHECK_LABEL_RE.test(l))) return true;
  if ((blocks.cc_vin.insurance ?? []).some((r) => filled((r as Row).date) && (filled((r as Row).label) || filled((r as Row).detail)))) {
    return true;
  }
  if (scanIndicators(input).some((i) => i.status === "found" && (i.incidents ?? []).some((x) => scanIncidentCounts(x)))) return true;
  // 04.12 (A7): lkf.ee (Igaunijas OCTA) VIN SCAN atradums, ja bloks vēl nav ielasīts («Atrasti 2 OCTA atlīdzības gadījumi»).
  return scanIndicators(input).some((i) => i.status === "found" && i.id === "lkf_ee" && countIn(str(i.summary), /(\d+)\s*OCTA/i) > 0);
}

/** cc_vin / ASV pārbaužu rindas ar «alert» (izsoļu arhīva / ASV atskaites kopsavilkuma sarkanie karogi). */
function alertCheckLabels(blocks: WorkspaceSourceBlocks): string[] {
  const rows = [...((blocks.cc_vin.checks ?? []) as Row[]), ...(((blocks.asv as unknown as { checks?: Row[] }).checks ?? []) as Row[])];
  return rows
    .filter((c) => str(c.severity) === "alert" && filled(c.label) && !STATUS_NEGATION_ONLY_RE.test(str(c.status)))
    .map((c) => `${str(c.label)} ${str(c.status)}`.trim());
}

const INCIDENT_CHECK_LABEL_RE = /negadīj|bojājum|accident|damage|unfall|schaden/i;

/** Pārbaudes etiķete -> īpašā statusa veids (04.12, A7). */
const STATUS_CHECK_LABELS: readonly [DealerSignalStatusVariant, RegExp][] = [
  ["theft", /zādzīb|zagt|stolen|theft/i],
  ["flood", /plūd|flood|water/i],
  ["total_loss", /norakstīt|salvage|total loss|bojāej|write[- ]?off|junk/i],
  ["lien", /ķīl|arest|lien|encumbr/i],
  ["commercial", /taks|taxi|nom[aā]|rental|komerc/i],
];

/** VIN SCAN negadījuma rinda (piem. e.csdd CSNg): faktisks apraksts, ne «Nav» / «nav ierakstu». */
function scanIncidentCounts(x: { date?: string; summary?: string } | null | undefined): boolean {
  const t = str(x?.summary).replace(/^(?:policija|apdrošinātāji)\s*:\s*/i, "");
  if (!t) return false;
  return !/^(?:nav|none|no|-)\.?$/i.test(t) && !STATUS_NEGATION_ONLY_RE.test(t);
}

/** Noliegums visā rindā («Nav reģistrēts neviens negadījums», «No records found»). */
const STATUS_NEGATION_ONLY_RE = /^(?:nav\b|netika\b|not found|no records?\b|no data\b|neviens\b)/i;

/**
 * LTAB OCTA izziņa (relejs): «Negadījumu skaits» vai atlīdzību rindas. «0» / tukšs -> 0 (nav signāla).
 */
export function ltabCertificateIncidentCount(
  cert: { accidentCount?: string; claims?: readonly { date?: string; amount?: string }[] } | null | undefined,
): number {
  if (!cert) return 0;
  const claims = (cert.claims ?? []).filter((c) => filled(c?.date) || filled(c?.amount)).length;
  const n = Number(String(cert.accidentCount ?? "").replace(/\s+/g, ""));
  return Math.max(claims, Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
}

/**
 * CSDD (e.csdd) «Būtiski bojājumi CSNg»: policijas / apdrošinātāju ieraksti. Skaita tikai rindas ar datumu
 * tieši aiz «Informācija no policijas / apdrošinātājiem» (arī tajā pašā rindā); «Nav» -> 0.
 */
export function csddCsngRecordCount(csdd: { rawUnprocessedData?: string; aiContextRaw?: string } | null | undefined): number {
  let total = 0;
  for (const raw of [csdd?.rawUnprocessedData, csdd?.aiContextRaw]) {
    const text = str(raw);
    const at = text.search(/Būtiski\s+bojājumi\s+CSNg/i);
    if (at < 0) continue;
    const lines = text.slice(at).split("\n").map((l) => l.trim()).slice(1, 40);
    let inSection = false;
    let n = 0;
    for (const line of lines) {
      const head = /^Informācija\s+no\s+(?:policijas|apdrošinātājiem)\s*:?\s*(.*)$/i.exec(line);
      if (head) {
        inSection = true;
        const rest = head[1]!.trim();
        if (rest && CSNG_ROW_RE.test(rest)) n += 1;
        continue;
      }
      if (!inSection) continue;
      // Sadaļa beidzas pie tukšas rindas vai nākamā virsraksta (bez datuma).
      if (!line || !CSNG_ROW_RE.test(line)) {
        if (!line || !/^nav\.?$/i.test(line)) inSection = false;
        continue;
      }
      n += 1;
    }
    total = Math.max(total, n);
  }
  return total;
}

/** CSNg ieraksts: datums (DD.MM.GGGG vai GGGG-MM-DD) un nav noliegums. */
const CSNG_ROW_RE = /^(?!nav\b)(?=.*(?:\b\d{2}\.\d{2}\.\d{4}\b|\b\d{4}-\d{2}-\d{2}\b))/i;

/** Izsoļu fotogrāfijas: izsoļu arhīva bildes, izsoļu ierakstu (TheCarApi) bildes vai VIN SCAN izsoļu foto. */
export function hasAuctionPhotoSignal(blocks: WorkspaceSourceBlocks, input: Pick<DealerSignalsDetectInput, "vinScan"> = {}): boolean {
  const cc = blocks.cc_vin;
  if ((cc.photos ?? []).length > 0) return true;
  if ((cc.photoGroups ?? []).some((g) => (g.photos ?? []).length > 0)) return true;
  if ((cc.thecarapiRecords ?? []).some((r) => (r.photos ?? []).length > 0 || (r.photoUrls ?? []).some((u) => u.trim() !== ""))) {
    return true;
  }
  // VIN SCAN imports ieliek foto saites cc_vin RAW, arī ja bilžu augšupielāde neizdevās.
  if (/VIN SCAN izsoles foto:\s*\n\s*https?:\/\//i.test(cc.rawUnprocessedData ?? "")) return true;
  return scanIndicators(input).some(
    (i) =>
      i.status === "found" &&
      (i.auctions ?? []).some((a) => (a.photoCount ?? 0) > 0 || Boolean(str(a.photoUrl)) || (a.photoUrls ?? []).some((u) => str(u))),
  );
}

/**
 * Aptuvenais izsoļu bilžu skaits (Nils 02.12): izsoļu arhīva bildes, izsoļu ierakstu (TheCarApi) bildes vai VIN SCAN
 * izsoļu foto. Avoti bieži satur tās pašas bildes (imports), tāpēc lielākais no avotiem, ne summa. 0 - nav zināms.
 */
export function auctionPhotoCount(blocks: WorkspaceSourceBlocks, input: Pick<DealerSignalsDetectInput, "vinScan"> = {}): number {
  const cc = blocks.cc_vin;
  const own = Math.max(
    (cc.photos ?? []).length,
    (cc.photoGroups ?? []).reduce((n, g) => n + (g.photos ?? []).length, 0),
  );
  // VIN SCAN imports ieliek foto saites cc_vin RAW (arī ja bilžu augšupielāde neizdevās).
  const rawSection = /VIN SCAN izsoles foto:\s*\n((?:[ \t]*https?:\/\/\S+[ \t]*(?:\n|$))+)/i.exec(cc.rawUnprocessedData ?? "");
  const raw = rawSection ? (rawSection[1]!.match(/https?:\/\//g) ?? []).length : 0;
  const records = (cc.thecarapiRecords ?? []).reduce(
    (n, r) => n + Math.max((r.photos ?? []).length, (r.photoUrls ?? []).filter((u) => u.trim() !== "").length),
    0,
  );
  const scan = scanIndicators(input)
    .filter((i) => i.status === "found")
    .reduce(
      (n, i) =>
        n +
        (i.auctions ?? []).reduce(
          (m, a) => m + Math.max(a.photoCount ?? 0, (a.photoUrls ?? []).filter((u) => str(u)).length, str(a.photoUrl) ? 1 : 0),
          0,
        ),
      0,
    );
  return Math.max(own, raw, records, scan);
}

/** ASV vēsture: ASV rindas avotos, ASV vēstures bloks ar datiem vai ASV izsoļu ieraksts VIN SCAN. */
export function hasUsHistorySignal(blocks: WorkspaceSourceBlocks, input: Pick<DealerSignalsDetectInput, "vinScan"> = {}): boolean {
  const isUs = (v: unknown) => US_COUNTRY_RE.test(str(v));
  const cc = blocks.cc_vin;
  if ((cc.mileage ?? []).some((r) => isUs(r.country) && (filled(r.date) || filled(r.odometer)))) return true;
  if ((cc.sales ?? []).some((r) => US_AUCTION_VENUE_RE.test(str(r.venue)))) return true;
  if ((cc.damages ?? []).some((r) => US_AUCTION_VENUE_RE.test(str(r.region)) && damageRowCounts(r as Row))) return true;
  // ASV vēstures bloks (CARFAX / AutoCheck ASV atskaite): jebkura aizpildīta faktu rinda.
  const asv = blocks.asv as unknown as Record<string, Row[] | undefined>;
  const asvFact = (r: Row) => filled(r.date) && Object.entries(r).some(([k, v]) => k !== "date" && filled(v));
  if (["mileage", "damages", "titles", "sales", "brands"].some((k) => (asv[k] ?? []).some(asvFact))) return true;
  for (const b of toPdfManualVendorBlocks(blocks)) {
    if ((b.mileageRows ?? []).some((r) => isUs(r.country))) return true;
    if ((b.incidentRows ?? []).some((r) => isUs(r.incidentNo) && (filled(r.csngDate) || filled(r.lossAmount)))) return true;
    if ((b.vehicleHistoryTimeline ?? []).some((r) => isUs(r.country) && filled(r.date))) return true;
  }
  for (const i of scanIndicators(input)) {
    if (i.status !== "found") continue;
    if (US_AUCTION_SCAN_IDS.has(i.id) && ((i.auctions ?? []).length > 0 || (i.jojFacts?.sales ?? []).length > 0)) return true;
    if ((i.flags?.countries ?? []).some((c) => isUs(c))) return true;
    // CARFAX.eu priekšskats: ASV atskaites ieraksti («ASV vēsture: N»), arī ja valstu sadalījumā US nav.
    if (i.id === "carfax_eu" && countIn(str(i.detail), /^ASV vēsture:\s*(\d+)/m) > 0) return true;
  }
  return false;
}

function statusTextPositive(text: string): boolean {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t || !SPECIAL_STATUS_RE.test(t)) return false;
  if (STATUS_NEGATION_RE.test(t)) return false;
  return true;
}

/**
 * Statusa veids no titula / dokumenta teksta (jau zināms, ka pozitīvs). Pirmais trāpījums šajā secībā.
 * Neatpazīts, bet `SPECIAL_STATUS_RE` trāpījums (lemon, krusa, ugunsgrēks) -> `other`.
 */
const STATUS_TEXT_VARIANTS: readonly [DealerSignalStatusVariant, RegExp][] = [
  ["theft", /(?<![\p{L}\p{N}])(?:stolen|theft|zagt\p{L}*|zādzīb\p{L}*|gestohlen|diebstahl)(?![\p{L}\p{N}])/iu],
  ["flood", /(?<![\p{L}\p{N}])(?:flood\p{L}*|water damage|plūd\p{L}*|hochwasser\p{L}*|wasserschaden)(?![\p{L}\p{N}])/iu],
  ["rebuilt", /(?<![\p{L}\p{N}])(?:rebuilt|rebuildable|reconstructed|restored salvage)(?![\p{L}\p{N}])/iu],
  [
    "total_loss",
    /(?<![\p{L}\p{N}])(?:salvage|junk|total loss|totaled|non-repairable|irreparable|certificate of destruction|parts only|bojāej\p{L}*|totalschaden)(?![\p{L}\p{N}])/iu,
  ],
];

export function specialStatusVariantFromText(text: string): DealerSignalStatusVariant | null {
  if (!statusTextPositive(text)) return null;
  for (const [variant, re] of STATUS_TEXT_VARIANTS) if (re.test(text)) return variant;
  return "other";
}

/**
 * Smaguma secība, ja avotos vairāki statusi (viena rinda uz tipu): sarkanie (bojāeja, plūdi, atjaunots, zādzība),
 * tad oranžie (komerciāla izmantošana, cits, nezināms), tad zilie (līzings, ķīla).
 */
const STATUS_VARIANT_SEVERITY: readonly DealerSignalStatusVariant[] = DEALER_SIGNAL_STATUS_VARIANTS;

function mostSevere(variants: Iterable<DealerSignalStatusVariant>): DealerSignalStatusVariant | null {
  const set = new Set(variants);
  return STATUS_VARIANT_SEVERITY.find((v) => set.has(v)) ?? null;
}

/** AutoDNA / CarVertical atskaites teksts (#1354 loģika): tikai pozitīvi statusi, nekad sadaļas virsraksts vai noliegums. */
function vendorReportStatusVariants(blocks: WorkspaceSourceBlocks): DealerSignalStatusVariant[] {
  const out: DealerSignalStatusVariant[] = [];
  const reports: [VendorBlockLike | undefined, string][] = [
    [blocks.autodna as VendorBlockLike | undefined, "AutoDNA"],
    [blocks.carvertical as VendorBlockLike | undefined, "CarVertical"],
  ];
  for (const [block, label] of reports) {
    if (!block) continue;
    const text = readVendorPdfAiContextText(block, label);
    if (!text.trim()) continue;
    for (const hit of vendorReportStatusHits(text)) {
      if (hit.key === "theft") out.push("theft");
      else if (hit.key === "total_loss") out.push("total_loss");
      else if (hit.key === "taxi" || hit.key === "rental") out.push("commercial");
      else if (hit.key === "special_use") out.push("unknown");
      else if (hit.key === "lien") out.push(/lizing|leasing|lease/.test(hit.ctx) ? "leasing" : "lien");
    }
  }
  return out;
}

type VendorBlockLike = Parameters<typeof readVendorPdfAiContextText>[0];

/**
 * Īpašā statusa veids (Nils 29.11) no strukturētiem avotu laukiem: tituli, zīmoli, negadījumu rindas, reģistru statusi,
 * VIN SCAN dokumenta lauks un karogi (zagts / meklēšanā / ķīla), AutoDNA / CarVertical atskaites statusi.
 * Komentāri (AI / admina) netiek skatīti. Nekas pozitīvs -> `null` (signāla nav).
 */
export function detectSpecialStatusVariant(
  blocks: WorkspaceSourceBlocks,
  input: Pick<DealerSignalsDetectInput, "vinScan" | "vin"> = {},
): DealerSignalStatusVariant | null {
  const found: DealerSignalStatusVariant[] = [];
  const parsed = scanParsed(input);
  const asv = blocks.asv as unknown as { brands?: Row[]; titles?: Row[]; damages?: Row[] };
  const titleLike: Row[] = [
    ...(blocks.cc_vin.brands ?? []),
    ...(blocks.cc_vin.titles ?? []),
    ...(asv.brands ?? []),
    ...(asv.titles ?? []),
    ...(parsed?.titles ?? []),
  ] as Row[];
  for (const r of titleLike) {
    const v = specialStatusVariantFromText([r.label, r.detail, r.note].map(str).join(" "));
    if (v) found.push(v);
  }
  const loss = detectTotalLossFromPdfInput({
    manualVendorBlocks: toPdfManualVendorBlocks(blocks),
    manualLtabBlock: { rows: blocks.ltab.rows ?? [] },
    ccVinBlock: {
      damages: [...(blocks.cc_vin.damages ?? []), ...(parsed?.damages ?? [])],
      brands: [...(blocks.cc_vin.brands ?? []), ...((asv.brands ?? []) as never[])],
      titles: [...(blocks.cc_vin.titles ?? []), ...((asv.titles ?? []) as never[]), ...(parsed?.titles ?? [])],
    },
    asvBlock: { damages: (asv.damages ?? []) as never[] },
  });
  // Pilnīgs zaudējums (bojāeja / salvage) bez konkrētāka titula (plūdi / atjaunots) -> totālā bojāeja.
  if (loss.found && !found.some((v) => v === "flood" || v === "rebuilt" || v === "total_loss")) found.push("total_loss");
  const vin = str(input.vin);
  for (const i of scanIndicators(input)) {
    if (i.status !== "found") continue;
    const applies = !vin || vinScanSourceAppliesToVin(i.id, vin);
    for (const m of str(i.detail).matchAll(SCAN_DOC_LINE_RE)) {
      const v = specialStatusVariantFromText(m[1] ?? "");
      if (v) found.push(v);
    }
    if (!applies) continue;
    // NICB «total loss / salvage ieraksts» (bez noliegumu filtriem kopsavilkumā).
    if (i.id === "nicb" && textIndicatesTotalLoss(str(i.summary))) found.push("total_loss");
    // Policijas meklēto datubāze ar atradumu («Meklēšanā»). NICB «iespējams zagts» nav apstiprināts fakts - neskaita.
    if (isVinScanWantedSource(i.id) && i.id !== "nicb") found.push("theft");
    if (i.flags?.lien === true) found.push("lien");
  }
  found.push(...vendorReportStatusVariants(blocks));
  // 04.12 (A7): izsoļu arhīva / ASV atskaites sarkanie karogi («Norakstīto auto izsoles», «Ķīlas, aresta … ieraksti»).
  for (const label of alertCheckLabels(blocks)) {
    const hit = STATUS_CHECK_LABELS.find(([, re]) => re.test(label));
    if (hit) found.push(hit[0]);
  }
  found.push(...registryStatusVariants(blocks));
  return mostSevere(found);
}

/**
 * Ārvalstu reģistru statusa rindas (04.12, A7): līzings (DK «Līzings: periodi», car.info «Īpašais statuss: Līzings»),
 * komerciāla izmantošana (taksometrs / noma), izņemšana no reģistra bojājumu dēļ (Traficom «Deregistrated due to a damage»).
 */
function registryStatusVariants(blocks: WorkspaceSourceBlocks): DealerSignalStatusVariant[] {
  const out: DealerSignalStatusVariant[] = [];
  for (const k of REGISTRY_STATUS_KEYS) {
    const b = blocks[k] as unknown as { statusRecords?: string; autoNotes?: string } | undefined;
    for (const line of [str(b?.statusRecords), str(b?.autoNotes)].join("\n").split("\n")) {
      const t = line.trim();
      if (!t || STATUS_NEGATION_ONLY_RE.test(t)) continue;
      if (/^(?:līzings|leasing)\s*:\s*\S|^īpašais statuss\s*:\s*līzing/i.test(t)) out.push("leasing");
      else if (/^(?:izmantošanas veids|use|usage)\s*:.*(?:taks|taxi|nom[aā]|rental|udlejning|hyr)/i.test(t)) out.push("commercial");
      else if (/due to (?:a )?damage|bojājumu dēļ/i.test(t) && /deregist|decommission|noņemts|izņemts|norakstīt/i.test(t)) out.push("other");
    }
  }
  return out;
}

const REGISTRY_STATUS_KEYS = ["tjekbil", "carinfo", "mnt_ee", "finnik", "traficom_fi"] as const;

/** Vai ir īpašs statuss (jebkura veida). */
export function hasSpecialStatusSignal(
  blocks: WorkspaceSourceBlocks,
  input: Pick<DealerSignalsDetectInput, "vinScan" | "vin"> = {},
): boolean {
  return detectSpecialStatusVariant(blocks, input) != null;
}

/** Ārvalstu reģistru VIN SCAN avoti (04.12, A7): atradums ar datētu rādījumu / apskati = reģistra fakts. */
const FOREIGN_REGISTRY_SCAN_IDS = new Set<string>([
  "tjekbil", "esyn", "carpass", "mnt_ee", "nummerplade", "carinfo", "rdw", "vegvesen", "biluppgifter",
  "regitra", "traficom", "cz_rsv", "dvsa_mot", "kfz_at", "autoistorija_lt",
]);

/**
 * Citas valsts reģistrs: kādā ārvalstu reģistrā ir nobraukuma vai hronoloģijas ieraksts. 04.12 (A7): arī VIN SCAN
 * ārvalstu reģistra atradums ar datētu rādījumu / apskati, ja bloks vēl nav ielasīts.
 */
export function hasForeignRegistrySignal(blocks: WorkspaceSourceBlocks, input: Pick<DealerSignalsDetectInput, "vinScan"> = {}): boolean {
  const inBlocks = FOREIGN_REGISTRY_KEYS.some((k) => {
    const b = blocks[k];
    return (b.mileage ?? []).some(registryRowHasFact) || (b.timeline ?? []).some(registryRowHasFact);
  });
  if (inBlocks) return true;
  return scanIndicators(input).some(
    (i) =>
      i.status === "found" &&
      FOREIGN_REGISTRY_SCAN_IDS.has(i.id) &&
      ((i.mileage ?? []).some((r) => filled(r?.date) && filled(r?.odometer)) || (i.inspections ?? []).some((r) => filled(r?.date))),
  );
}

/* ---------- Maksas atskaišu bezmaksas priekšskatījumi (Nils 27.11) ---------- */

/** AutoDNA priekšskata sadaļas ar negadījumiem / bojājumiem (ja lapa tādas rāda). */
const PREVIEW_INCIDENT_SECTION_RE = /bojāj|negadīj|avārij|damage|accident|unfall|schaden/i;

function scanRow(input: Pick<DealerSignalsDetectInput, "vinScan">, id: string): VinScanIndicator | undefined {
  return scanIndicators(input).find((i) => i.id === id);
}

/** AutoDNA priekšskats (`autodna_precheck`): sadaļas un ierakstu skaits. Nav nolasīts -> null. */
function autodnaPreview(input: Pick<DealerSignalsDetectInput, "vinScan">): AutodnaPrecheck | null {
  const row = scanRow(input, "autodna_precheck");
  if (!row || (row.status !== "found" && row.status !== "none")) return null;
  return parseAutodnaPrecheckDetail(row.detail);
}

function countIn(text: string, re: RegExp): number {
  const n = Number(re.exec(text)?.[1] ?? NaN);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Arhīva fotogrāfijas: maksas atskaites priekšskatā ir vēsturiskas bildes (AutoDNA «Auto arhīva fotogrāfijas»,
 * CheckCar.vin atskaitē foto). Kas tieši tur ir, nav zināms (bojājumi, izsoles, sludinājumi u.c.).
 */
export function hasArchivePhotoSignal(input: Pick<DealerSignalsDetectInput, "vinScan" | "autodnaPrecheck">): boolean {
  if ((autodnaSectionCount(autodnaPreview(input), AUTODNA_KEY_SECTIONS[1]) ?? 0) > 0) return true;
  if ((input.autodnaPrecheck?.photos ?? 0) > 0) return true;
  const cc = scanRow(input, "checkcar_vin");
  return cc?.status === "found" && countIn(str(cc.summary), /(\d+)\s*foto/i) > 0;
}

/**
 * Aptuvenais arhīva bilžu skaits maksas atskaišu priekšskatos (AutoDNA «Auto arhīva fotogrāfijas», CheckCar foto).
 * Lielākais no avotiem; 0 - nav zināms.
 */
export function archivePhotoCount(input: Pick<DealerSignalsDetectInput, "vinScan" | "autodnaPrecheck">): number {
  const cc = scanRow(input, "checkcar_vin");
  return Math.max(
    autodnaSectionCount(autodnaPreview(input), AUTODNA_KEY_SECTIONS[1]) ?? 0,
    input.autodnaPrecheck?.photos ?? 0,
    cc?.status === "found" ? countIn(str(cc.summary), /(\d+)\s*foto/i) : 0,
  );
}

/**
 * Papildu vēstures ieraksti: maksas atskaites priekšskatā ir vēstures ieraksti (AutoDNA «Transportlīdzekļa vēsture»,
 * CARFAX.eu nobraukums / apskates / serviss vai vairāki ieraksti), ko dīlera dati nesatur.
 */
export function hasExtraHistorySignal(input: Pick<DealerSignalsDetectInput, "vinScan" | "autodnaPrecheck">): boolean {
  if ((autodnaSectionCount(autodnaPreview(input), AUTODNA_KEY_SECTIONS[0]) ?? 0) > 0) return true;
  if ((input.autodnaPrecheck?.history ?? 0) > 0) return true;
  // 04.12 (A7): Dānijas servisa vēsture (DSB) - «N servisa ieraksti … Pilns pārskats ir maksas».
  const dsb = scanRow(input, "dsb");
  if (dsb?.status === "found" && countIn(str(dsb.summary), /(\d+)\s*servisa ierakst/i) > 0) return true;
  const cf = scanRow(input, "carfax_eu");
  if (cf?.status !== "found") return false;
  const detail = str(cf.detail);
  // Viens ieraksts bez nobraukuma / apskates / servisa parasti ir tikai pati reģistrācija - nav pārdodama vēsture.
  const records = Math.max(countIn(detail, /^Ieraksti:\s*(\d+)/m), countIn(str(cf.summary), /(\d+)\s*ierakst/i));
  return (
    records >= 2 ||
    [/^Nobraukuma rādījumi:\s*(\d+)/m, /^Tehniskās apskates:\s*(\d+)/m, /^Serviss un remonti:\s*(\d+)/m].some((re) => countIn(detail, re) > 0)
  );
}

/** Priekšskatā ir negadījumu / bojājumu sadaļa ar ierakstiem. */
export function hasPreviewIncidentSignal(input: Pick<DealerSignalsDetectInput, "vinScan">): boolean {
  const data = autodnaPreview(input);
  return (data?.sections ?? []).some((s) => PREVIEW_INCIDENT_SECTION_RE.test(s.name) && s.available && (s.count ?? 0) > 0);
}

/** Atrastie signālu tipi kanoniskā secībā + īpašā statusa veids. Viena pārbaude ar dīvainiem datiem neaptur pārējās. */
export function detectDealerSignalsFull(input: DealerSignalsDetectInput): DealerSignalsDetection {
  const blocks = mergeSourceBlocksWithDefaults(input.sourceBlocks ?? {});
  let statusVariant: DealerSignalStatusVariant | null = null;
  const checks: Record<DealerSignalKind, () => boolean> = {
    mileage_mismatch: () => hasMileageMismatchSignal(input.sourceIssues),
    special_status: () => (statusVariant = detectSpecialStatusVariant(blocks, input)) != null,
    incidents: () => hasIncidentSignal(blocks, input) || hasPreviewIncidentSignal(input),
    us_history: () => hasUsHistorySignal(blocks, input),
    auction_photos: () => hasAuctionPhotoSignal(blocks, input),
    archive_photos: () => hasArchivePhotoSignal(input),
    foreign_registry: () => hasForeignRegistrySignal(blocks, input),
    extra_history: () => hasExtraHistorySignal(input),
  };
  const found = DEALER_SIGNAL_KINDS.filter((k) => {
    try {
      return checks[k]();
    } catch {
      return false;
    }
  });
  // Izsoļu + arhīva foto -> viena rinda «Arhīva fotogrāfijas» (tās teksts min arī izsoles), bez dublēšanās.
  const kinds = found.includes("archive_photos") ? found.filter((k) => k !== "auction_photos") : found;
  const photos = detectPhotoCounts(blocks, input, found);
  return {
    kinds,
    ...(statusVariant && kinds.includes("special_status") ? { statusVariant } : {}),
    ...(photos ? { photos } : {}),
  };
}

/**
 * Bilžu skaits foto signāliem (Nils 02.12). Arhīva rinda aizstāj izsoļu rindu (tās teksts min arī izsoles) -
 * tad arhīva skaits ir lielākais no abiem. Kļūda datos -> bez skaita (signāls paliek).
 */
function detectPhotoCounts(
  blocks: WorkspaceSourceBlocks,
  input: DealerSignalsDetectInput,
  found: readonly DealerSignalKind[],
): Partial<Record<DealerSignalPhotoKind, number>> | null {
  const safe = (f: () => number) => {
    try {
      const n = f();
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    } catch {
      return 0;
    }
  };
  const auction = found.includes("auction_photos") ? safe(() => auctionPhotoCount(blocks, input)) : 0;
  const archive = found.includes("archive_photos") ? Math.max(safe(() => archivePhotoCount(input)), auction) : 0;
  const out: Partial<Record<DealerSignalPhotoKind, number>> = {};
  if (auction > 0) out.auction_photos = auction;
  if (archive > 0) out.archive_photos = archive;
  return Object.keys(out).length > 0 ? out : null;
}

/** Atrastie signālu tipi kanoniskā secībā (bez statusa veida). */
export function detectDealerSignals(input: DealerSignalsDetectInput): DealerSignalKind[] {
  return detectDealerSignalsFull(input).kinds;
}
