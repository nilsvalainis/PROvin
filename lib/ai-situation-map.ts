/**
 * SITUĀCIJAS KARTE (Nils 17.12.2026, AI komentāru labojuma 2. daļa).
 *
 * Problēma: katrs ✨ lauks redzēja faktus atsevišķi, bez kopainas - rodas neizpildāmi ieteikumi
 * (piem. «pajautājiet pārdevējam par 2014. g. remontu», kad auto SI -> DE -> LV neregistrēts, pārdod autoplacis).
 *
 * Risinājums: deterministiska kopaina no jau esošajiem pasūtījuma datiem (bez AI izsaukuma, bez maksas):
 * valstu ķēde ar gadiem, LV statuss, pārdevēja tips un ko viņš var zināt (starpnieku ķēde), vecums + garantija,
 * datu robi, klienta tips (B2B / privātpircējs). Teksts latviski, ~600 zīmes, ✨ kontekstā PIRMS faktu lapas.
 * `intermediaryImport` padod `applyExpertFieldGuards` (nevis tikai regex no prompta teksta).
 */
import {
  autoRecordsBlockHasContent,
  carfaxBlockHasContent,
  mergeSourceBlocksWithDefaults,
  vendorAvotuBlockHasContent,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import { buildCanonicalFacts, type CanonicalFacts, type CanonicalFactsInput } from "@/lib/canonical-facts-sheet";
import { b2bPartnerAiContextLine, clientVisibleComment } from "@/lib/client-comment-sanitize";
import { countryLabelToIso2, countryNameLvGenitive, iso2ToLvDisplayName } from "@/lib/country-names-lv";
import { dealerServiceWorksFromSources } from "@/lib/admin-ai-dealer-facts";
import {
  damageAmountFacts,
  damageAmountKindsLine,
  damageSeverityFacts,
  damageSeverityLine,
  type DamageAmountFact,
  type DamageSeverityFacts,
} from "@/lib/damage-severity";
import { NEW_CAR_MAP_LINE, isPracticallyNewCar } from "@/lib/new-car-formula";
import { beforeSaleStandstill, serviceStandstills, standstillSentenceLv, type Standstill } from "@/lib/service-standstill";
import { detectIntermediaryImport } from "@/lib/intermediary-import-guard";
import { lifecycleInputFromWorkspaceBlocks } from "@/lib/lifecycle-input-from-blocks";
import { isCsddNumbersComparedStatus, isEcsddNotRegisteredNumbersComparedRaw } from "@/lib/csdd-registry-signals";
import { csddHasLatvianRegistryRecord } from "@/lib/owner-count-synthesis";
import { lifecycleDatedCountryRecords } from "@/lib/vehicle-lifecycle-timeline";
import { mileageRateAnomalyShortLv } from "@/lib/mileage-rate-anomalies";
import { formatKmInt } from "@/lib/mileage-rate-segments";

export const SITUATION_MAP_HEADER = "SITUĀCIJAS KARTE";
/** 18.12: +«Obligāti pieminēt» rinda (nobraukuma fakti); 22.12: +jauns auto, stāvēšana, bojājumu smagums, summu veidi. */
export const SITUATION_MAP_MAX_CHARS = 1_500;
/** Periods bez neviena datēta ieraksta, no kura sākot to rāda kā datu robu. */
export const SITUATION_MAP_GAP_MONTHS = 30;

export type SituationSellerType = "private" | "dealer" | "unknown";
export type SituationLvStatus = "registered" | "deregistered" | "unregistered" | "unknown";

export type SituationCountrySegment = {
  iso: string;
  countryLv: string;
  fromYear: number;
  toYear: number;
  /** Ko ieraksti šajā posmā rāda: pirmā reģistrācija, serviss, izsole, reģistrs. */
  kinds: string[];
};

export type SituationMap = {
  clientKind: "b2b" | "private";
  countryChain: SituationCountrySegment[];
  lvStatus: SituationLvStatus;
  /**
   * LV nav reģistrēts, bet CSDD numuru salīdzināšana veikta (e.csdd «Reģistrācijas statuss: nav reģistrēts» ar
   * tehniskajiem datiem, 17.12): auto ir ievests un gatavo reģistrācijai.
   */
  lvNumbersCompared: boolean;
  /** Pirmā reģistrācija Latvijā (teksts kā avotā), ja zināma. */
  lvFirstRegDate: string;
  /**
   * Auto reģistrēts Latvijā kopš jauna. Tikai, ja NAV neviena ārvalsts ieraksta un pirmās LV reģistrācijas datums
   * ir skaidrs (CSDD «Pirmā reģistrācija Latvijā» vai īpašnieku vēstures rinda pie 1. reģ. datuma).
   * CSDD «Pirmā reģistrācija» ir pirmā reģistrācija vispār, NE pirmā LV (prod 17.12 BMW 530d: DE 2015 -> LV 2023).
   */
  lvSinceNew: boolean;
  /** Valsts (LV nosaukums), no kuras auto ievests Latvijā - pēdējais ārvalsts ieraksts pirms LV. */
  importedFromLv: string;
  /** `lvFirstRegDate` aprēķināts kā pirmais LV ieraksts pēc pēdējā ārvalsts ieraksta (nav CSDD LV datuma). */
  lvFirstRegDerived: boolean;
  sellerType: SituationSellerType;
  intermediaryImport: boolean;
  firstRegDate: string;
  firstRegYear: number | null;
  ageMonths: number | null;
  warranty: "possible" | "possible_extended" | "not_relevant" | "unknown";
  gaps: { fromYear: number; toYear: number | null }[];
  missingSources: string[];
  /**
   * 18.12 (Nils, BMW 530d): nobraukuma fakti, kas OBLIGĀTI jāpiemin nobraukuma komentārā un kopsavilkumā
   * (kritumi, izolēti zemi rādījumi, tempa anomālijas) - aprēķināti kodā, AI tikai noformē.
   */
  mustMention?: string[];
  /** 22.12: līdz 24 mēn. un zem 30 000 km (lib/new-car-formula.ts). */
  practicallyNew?: boolean;
  /** 22.12: stāvēšana servisā / pirms pārdošanas > 3 nedēļām (lib/service-standstill.ts). */
  standstills?: Standstill[];
  damageSeverity?: DamageSeverityFacts;
  damageAmounts?: DamageAmountFact[];
  text: string;
};

export type SituationMapInput = CanonicalFactsInput & {
  /** Operatora piezīmes AI («pārdod autoplacis» u.c.) - pārdevēja tipa noteikšanai. */
  operatorNotes?: string | null;
};

const MONTH_MS = 30.4375 * 24 * 3600 * 1000;

/** dd.mm.yyyy, yyyy-mm-dd, mm.yyyy, yyyy -> UTC ms (0, ja nav). */
export function parseSituationDateMs(raw: string | null | undefined): number {
  const t = (raw ?? "").trim();
  if (!t) return 0;
  let m = t.match(/\b(\d{1,2})[./-](\d{1,2})[./-]((?:19|20)\d{2})\b/);
  if (m) return Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = t.match(/\b((?:19|20)\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = t.match(/\b(\d{1,2})[./]((?:19|20)\d{2})\b/);
  if (m) return Date.UTC(Number(m[2]), Number(m[1]) - 1, 1);
  m = t.match(/\b((?:19|20)\d{2})\b/);
  if (m) return Date.UTC(Number(m[1]), 0, 1);
  return 0;
}

function yearOf(ms: number): number {
  return new Date(ms).getUTCFullYear();
}

const P = String.raw`\p{L}`;
const DEALER_SELLER_RE = new RegExp(
  String.raw`(?<!${P})(?:autoplac|autosalon|auto\s+salon|pārpircēj|starpniek|tirgotāj|komersant|autohaus|händler|haendler|dealer)${P}*|(?<!${P})(?:SIA|UAB|GmbH|OÜ|Sp\.\s*z\s*o\.\s*o)(?!${P})`,
  "u",
);
const DEALER_SELLER_CI_RE = new RegExp(
  String.raw`(?<!${P})(?:autoplac|autosalon|pārpircēj|starpniek|tirgotāj|komersant|autohaus|händler|dealer)${P}*`,
  "iu",
);
const PRIVATE_SELLER_RE =
  /privātperson|privāt\p{L}*\s+pārdevēj|privāt\p{L}*\s+īpašniek|private\s+seller|privatverkauf|privatanbieter|частн|ilggadēj\p{L}*\s+īpašniek|pirmais\s+īpašniek/iu;

function sellerHaystack(input: SituationMapInput, blocks: WorkspaceSourceBlocks): string {
  const la = blocks.listing_analysis;
  return [
    la.extraSellerName,
    la.sellerPortrait,
    la.listingPasteRaw,
    la.listingSalesContext,
    la.aiContextRaw,
    input.extraSellerName ?? "",
    input.operatorNotes ?? "",
    clientVisibleComment(input.notes) ?? "",
  ]
    .filter((s) => (s ?? "").trim())
    .join("\n");
}

function resolveSellerType(haystack: string, tradeRegisterListed: boolean): SituationSellerType {
  if (tradeRegisterListed) return "dealer";
  const dealer = DEALER_SELLER_RE.test(haystack) || DEALER_SELLER_CI_RE.test(haystack);
  const priv = PRIVATE_SELLER_RE.test(haystack);
  if (dealer && !priv) return "dealer";
  if (priv && !dealer) return "private";
  return "unknown";
}

const TRADE_REGISTER_RE = /Tirdzniecības\s+reģistra\s+statuss\s*:?\s*Ir\s+ievietots/i;
const DEREGISTERED_STATUS_RE = /no[nņ]emts|izvest|noraks|likvid|izsl[eē]gt|nav\s+uzskait|deregist/i;

/**
 * CSDD bloks tukšs, bet sludinājums / operatora konteksts saka, ka auto LV nav reģistrēts
 * (prod 17.12: Vivaro «Latvijā nav ekspl.», «CSDD reģistrā šis VIN nav atrasts").
 */
const LV_UNREGISTERED_TEXT_RE = new RegExp(
  [
    String.raw`CSDD[^.\n]{0,40}?(?:nav\s+atrast|nav\s+reģistr|neatrad)`,
    String.raw`(?:Latvij${P}*|\bLV\b)\s+(?:nav|nebija)\s+(?:ekspl|reģistr|registr)`,
    String.raw`(?:nereģistr|neregistr)${P}*[^.\n]{0,20}?(?:Latvij|\bLV\b)`,
    String.raw`(?:Latvij${P}*|\bLV\b)[^.\n]{0,20}?(?:nereģistr|neregistr)`,
    String.raw`(?:tikko|svaigi|nesen)\s+ievest`,
  ].join("|"),
  "iu",
);

function lvUnregisteredTextHaystack(blocks: WorkspaceSourceBlocks, input: SituationMapInput): string {
  const la = blocks.listing_analysis;
  return [la.listingPasteRaw, la.aiContextRaw, la.listingSalesContext, blocks.csdd.aiContextRaw, blocks.tirgus.aiContextRaw, input.operatorNotes ?? ""]
    .filter((t) => (t ?? "").trim())
    .join("\n");
}

function resolveLvStatus(blocks: WorkspaceSourceBlocks, input: SituationMapInput): SituationLvStatus {
  const csdd = blocks.csdd;
  const status = (csdd.registrationStatus ?? "").trim();
  if (status && DEREGISTERED_STATUS_RE.test(status)) return "deregistered";
  if (csddHasLatvianRegistryRecord(csdd) || (csdd.registry?.data.registrationNumber ?? "").trim()) return "registered";
  const named = Boolean(
    csdd.comments.trim() || csdd.rawUnprocessedData.trim() || /dati\s+nav\s+pieejami/i.test(status),
  );
  if (named) return "unregistered";
  return LV_UNREGISTERED_TEXT_RE.test(lvUnregisteredTextHaystack(blocks, input)) ? "unregistered" : "unknown";
}

/** CarVertical / AutoDNA «Transportlīdzekļa ierakstu laikposms» ar valsti (lifecycle tos neņem - prod 17.12 Vivaro SI). */
function vendorTimelineCountryPoints(blocks: WorkspaceSourceBlocks): { t: number; iso: string; kind: string }[] {
  const out: { t: number; iso: string; kind: string }[] = [];
  for (const b of [blocks.carvertical, blocks.autodna]) {
    for (const r of b?.vehicleHistoryTimeline ?? []) {
      const iso = r.country?.trim() ? countryLabelToIso2(r.country) : null;
      const t = parseSituationDateMs(r.date);
      if (!iso || t <= 0) continue;
      out.push({ t, iso, kind: /pirm\p{L}*\s+reģistr|first\s+registr/iu.test(r.description ?? "") ? "1. reģ." : "reģistrs" });
    }
  }
  return out;
}

function recordKind(source: string): string {
  const s = source.toLowerCase();
  if (/izsol|auction|autobid|openlane|adesa|auto1|ecarstrade|bca|caronsale|thecarapi|copart|troostwijk/.test(s)) return "izsole";
  if (/dīler|dealer|servis|service|oneauto|auto_records|checkthisreg/.test(s)) return "serviss";
  if (/reģistr|registr|csdd|traficom|car\.info|carinfo|tjekbil|finnik|mnt|lkf|nummerplade|dmr|apskat|inspection|§57a|tüv|apk/.test(s)) return "reģistrs";
  return "ieraksti";
}

function buildCountryChain(
  facts: CanonicalFacts,
  records: { t: number; iso: string; source: string }[],
  extraPoints: { t: number; iso: string; kind: string }[],
  lvStatus: SituationLvStatus,
  lvFirstRegMs: number,
  lvSinceNew: boolean,
): SituationCountrySegment[] {
  const points: { t: number; iso: string; kind: string }[] = [];
  const frMs = parseSituationDateMs(facts.firstReg.date);
  const frIso = firstRegIso(facts);
  // Faktu lapa CSDD datumu bez ārvalstu ierakstiem pieņem par LV; kartē «1. reģ. Latvijā» tikai, ja tas pierādīts.
  if (frMs > 0 && frIso && (frIso !== "LV" || lvSinceNew)) points.push({ t: frMs, iso: frIso, kind: "1. reģ." });
  for (const r of records) points.push({ t: r.t, iso: r.iso.toUpperCase(), kind: recordKind(r.source) });
  points.push(...extraPoints);
  if ((lvStatus === "registered" || lvStatus === "deregistered") && lvFirstRegMs > 0 && !lvSinceNew) {
    points.push({ t: lvFirstRegMs, iso: "LV", kind: "reģ." });
  }
  points.sort((a, b) => a.t - b.t);
  const segs: SituationCountrySegment[] = [];
  for (const p of points) {
    const y = yearOf(p.t);
    const last = segs[segs.length - 1];
    if (last && last.iso === p.iso) {
      last.toYear = Math.max(last.toYear, y);
      if (!last.kinds.includes(p.kind)) {
        if (p.kind === "1. reģ.") last.kinds.unshift(p.kind);
        else last.kinds.push(p.kind);
      }
      continue;
    }
    segs.push({ iso: p.iso, countryLv: iso2ToLvDisplayName(p.iso), fromYear: y, toYear: y, kinds: [p.kind] });
  }
  return segs;
}

function firstRegIso(facts: CanonicalFacts): string {
  return (
    facts.firstReg.countryIso ||
    (facts.firstReg.countryLv ? countryLabelToIso2(facts.firstReg.countryLv) ?? "" : "")
  ).toUpperCase();
}

function monthYear(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getUTCMonth() + 1).padStart(2, "0")}.${d.getUTCFullYear()}`;
}

const DAY_MS = 24 * 3600 * 1000;

function buildGaps(
  timestamps: number[],
  now: Date,
): { fromYear: number; toYear: number | null }[] {
  const ts = [...new Set(timestamps.filter((t) => t > 0))].sort((a, b) => a - b);
  const out: { fromYear: number; toYear: number | null }[] = [];
  for (let i = 1; i < ts.length; i++) {
    if ((ts[i]! - ts[i - 1]!) / MONTH_MS >= SITUATION_MAP_GAP_MONTHS) {
      out.push({ fromYear: yearOf(ts[i - 1]!), toYear: yearOf(ts[i]!) });
    }
  }
  const last = ts[ts.length - 1];
  if (last != null && (now.getTime() - last) / MONTH_MS >= SITUATION_MAP_GAP_MONTHS) {
    out.push({ fromYear: yearOf(last), toYear: null });
  }
  return out;
}

function warrantyFor(ageMonths: number | null): SituationMap["warranty"] {
  if (ageMonths == null) return "unknown";
  if (ageMonths < 24) return "possible";
  if (ageMonths < 84) return "possible_extended";
  return "not_relevant";
}

function segmentLabel(s: SituationCountrySegment): string {
  const years = s.fromYear === s.toYear ? `${s.fromYear}` : `${s.fromYear}-${s.toYear}`;
  return `${s.countryLv} ${years} (${s.kinds.join(", ")})`;
}

function clipLine(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`;
}

export function formatSituationMap(map: Omit<SituationMap, "text">): string {
  const lines: string[] = [];
  lines.push(
    map.clientKind === "b2b"
      ? "Klients: B2B partneris (auto tirgotājs) - fakti un īss komentārs, bez privātpircēja padomiem"
      : "Klients: privātpircējs",
  );
  const chain = map.countryChain.slice(-5).map(segmentLabel);
  if (map.countryChain.length > 5) chain.unshift("…");
  lines.push(clipLine(`Valstu ķēde: ${chain.length ? chain.join(" -> ") : "nav datētu ierakstu ar valsti"}`, 200));

  const lvDate = map.lvFirstRegDate
    ? map.lvFirstRegDerived
      ? ` (pirmais LV ieraksts ${map.lvFirstRegDate})`
      : ` (pirmā LV reģ. ${map.lvFirstRegDate})`
    : "";
  const imported = map.importedFromLv
    ? `; ievests no ${countryNameLvGenitive(map.importedFromLv)} ~${(map.lvFirstRegDate.match(/(?:19|20)\d{2}/) ?? [""])[0] || "?"}`
    : "";
  const lvBase =
    map.lvSinceNew
      ? `reģistrēts kopš jauna${lvDate}`
      : map.lvFirstRegDate
        ? `reģistrēts${imported}${lvDate}`
        : `reģistrēts; pirmās LV reģ. datums nav zināms${map.firstRegDate ? ` (1. reģ. ${map.firstRegDate} var būt ārvalstīs)` : ""}`;
  const lv =
    map.lvStatus === "registered"
      ? lvBase
      : map.lvStatus === "deregistered"
        ? `noņemts no uzskaites (nav pierādīts eksports)${imported}${lvDate}`
        : map.lvStatus === "unregistered"
          ? map.lvNumbersCompared
            ? "nav reģistrēts, bet CSDD numuru salīdzināšana veikta (ievests, gatavo reģistrācijai)"
            : "nav reģistrēts"
          : "statuss nav zināms (CSDD datu nav)";
  lines.push(`LV: ${lv}`);

  const seller =
    map.sellerType === "dealer"
      ? "tirgotājs / autoplacis"
      : map.sellerType === "private"
        ? "privātpersona"
        : "nav zināms";
  const knows = map.intermediaryImport
    ? "starpnieku ķēde: JĀ - vēsturi pirms ievešanas pārdevējs nav redzējis; vēsturi pārbaudīt fiziski un ar dokumentiem, pārdevējam par to nejautāt"
    : map.sellerType === "private"
      ? map.lvSinceNew
        ? "starpnieku ķēde: nē - var zināt vēsturi kopš jauna"
        : "starpnieku ķēde: nē - var zināt tikai savu īpašuma periodu"
      : map.sellerType === "dealer"
        ? "starpnieku ķēde: nē - iepriekšējo vēsturi zina tikai no dokumentiem"
        : "starpnieku ķēde: nav zināma - nepieņemt, ka pārdevējs zina vēsturi";
  lines.push(clipLine(`Pārdevējs: ${seller}; ${knows}`, 220));

  if (map.ageMonths != null) {
    const years = Math.floor(map.ageMonths / 12);
    const age = years >= 1 ? `${years} g.` : `${map.ageMonths} mēn.`;
    const w =
      map.warranty === "possible"
        ? "ražotāja garantija iespējama - pārbaudīt dokumentos"
        : map.warranty === "possible_extended"
          ? "pagarināta garantija iespējama - pārbaudīt dokumentos"
          : "ražotāja garantija nav aktuāla";
    lines.push(`Vecums: ${age} (1. reģ. ${map.firstRegYear}); ${w}`);
  } else {
    lines.push("Vecums: pirmās reģistrācijas datums nav zināms");
  }

  // Garākie 3 robi (arī «pēc X ierakstu nav»), hronoloģiski.
  const gapBits = [...map.gaps]
    .sort((a, b) => ((b.toYear ?? 9999) - b.fromYear) - ((a.toYear ?? 9999) - a.fromYear))
    .slice(0, 3)
    .sort((a, b) => a.fromYear - b.fromYear)
    .map((g) => (g.toYear == null ? `pēc ${g.fromYear} ierakstu nav` : `${g.fromYear}-${g.toYear} bez ierakstiem`));
  const robi = [...gapBits, ...map.missingSources];
  lines.push(clipLine(`Datu robi: ${robi.length ? robi.join("; ") : "būtisku robu nav"}`, 200));
  if (map.mustMention?.length) {
    lines.push(
      clipLine(
        `OBLIGĀTI pieminēt nobraukumā un kopsavilkumā (faktiski, līdzsvaroti, NEsaukt par mierīgu / normālu lietošanu): ${map.mustMention.join("; ")}`,
        360,
      ),
    );
  }

  if (map.practicallyNew) lines.push(NEW_CAR_MAP_LINE);
  if (map.standstills?.length) {
    lines.push(clipLine(`Nobraukuma komentārā un kopsavilkumā (burtiski, iemeslu neminēt): ${map.standstills.slice(0, 2).map(standstillSentenceLv).join(" ")}`, 330));
  }
  const severity = map.damageSeverity ? damageSeverityLine(map.damageSeverity) : "";
  if (severity) lines.push(clipLine(severity, 220));
  const amounts = damageAmountKindsLine(map.damageAmounts ?? []);
  if (amounts) lines.push(clipLine(amounts, 200));

  return [
    `=== ${SITUATION_MAP_HEADER} (kopaina pirms faktiem; katram ieteikumam jābūt izpildāmam šajā situācijā) ===`,
    ...lines,
    `=== BEIGAS ${SITUATION_MAP_HEADER} ===`,
  ].join("\n");
}

/** 18.12: nobraukuma fakti, kas obligāti jāpiemin (no koda aprēķiniem, ne no modeļa). */
export function mileageMustMention(facts: Pick<CanonicalFacts, "odometerLowReadings" | "rollbacks" | "mileageRateAnomalies">): string[] {
  const out: string[] = [];
  const lows = facts.odometerLowReadings ?? [];
  for (const l of lows) {
    out.push(
      `${l.kind === "real_drop" ? "nobraukuma samazinājums" : "izolēts zems rādījums"} ${l.date} ${formatKmInt(l.km)} km pēc ${formatKmInt(l.prevKm)} km (${l.prevDate})`,
    );
  }
  for (const b of facts.rollbacks ?? []) {
    if (lows.some((l) => l.km === b.toKm)) continue;
    out.push(`nobraukuma kritums ${b.fromDate} ${formatKmInt(b.fromKm)} km -> ${b.toDate} ${formatKmInt(b.toKm)} km`);
  }
  for (const a of facts.mileageRateAnomalies ?? []) out.push(mileageRateAnomalyShortLv(a));
  return out;
}

function collectStandstills(
  blocks: WorkspaceSourceBlocks,
  lv: Pick<SituationMap, "importedFromLv" | "lvFirstRegDate" | "lvFirstRegDerived">,
  readings: readonly { date: string; km: number }[],
): Standstill[] {
  const rows = dealerServiceWorksFromSources({ oneauto: blocks.oneauto, autoRecords: blocks.auto_records });
  const before = beforeSaleStandstill({ ...lv, listingCreated: blocks.tirgus.listingCreated, readings });
  return [...serviceStandstills(rows), ...(before ? [before] : [])];
}

/** Karte no jau aprēķinātās faktu lapas (✨ konteksts to rēķina vienreiz). */
export function buildSituationMapFromFacts(
  input: SituationMapInput,
  facts: CanonicalFacts,
  now: Date = new Date(),
): SituationMap {
  const blocks = mergeSourceBlocksWithDefaults(input.sourceBlocks);
  const clientKind: SituationMap["clientKind"] = b2bPartnerAiContextLine(input.notes) ? "b2b" : "private";

  let records: { t: number; iso: string; source: string }[] = [];
  try {
    records = lifecycleDatedCountryRecords(lifecycleInputFromWorkspaceBlocks(blocks, input.listingUrl ?? null));
  } catch {
    records = [];
  }

  const lvStatus = resolveLvStatus(blocks, input);
  const lvNumbersCompared =
    lvStatus === "unregistered" &&
    (isCsddNumbersComparedStatus(blocks.csdd.registrationStatus ?? "") ||
      isEcsddNotRegisteredNumbersComparedRaw(blocks.csdd.rawUnprocessedData ?? ""));
  const timelinePoints = vendorTimelineCountryPoints(blocks);
  const timelineFirstReg = timelinePoints.find((p) => p.kind === "1. reģ.");
  const lvNational = (facts.firstReg.national ?? []).find((r) => countryLabelToIso2(r.country) === "LV");
  const inLv = lvStatus === "registered" || lvStatus === "deregistered";

  // Ārvalstu un LV datētie punkti (reģistri, dīlera servisi ar valsti, vēstures atskaišu laikposms).
  const frIso = firstRegIso(facts);
  const frRegMs = parseSituationDateMs(facts.firstReg.date || blocks.csdd.firstRegistration);
  const datedPoints = [
    ...records.map((r) => ({ t: r.t, iso: r.iso.toUpperCase() })),
    ...timelinePoints.map((p) => ({ t: p.t, iso: p.iso.toUpperCase() })),
    ...(frIso && frIso !== "LV" && frRegMs > 0 ? [{ t: frRegMs, iso: frIso }] : []),
  ];
  const foreign = datedPoints.filter((p) => p.iso !== "LV").sort((a, b) => a.t - b.t);
  const lastForeign = foreign[foreign.length - 1];

  // Skaidrs pirmās LV reģistrācijas datums: CSDD lauks / nacionālā reģistrācija / īpašnieku vēsture pie 1. reģ.
  const ownerEventNearFirstReg = (blocks.csdd.ownerRegistrationEvents ?? [])
    .map((e) => parseSituationDateMs(e.date))
    .filter((t) => t > 0 && frRegMs > 0 && Math.abs(t - frRegMs) <= 92 * DAY_MS)
    .sort((a, b) => a - b)[0];
  const confirmedLvDate =
    blocks.csdd.firstRegistrationLatvia.trim() ||
    lvNational?.date ||
    (ownerEventNearFirstReg ? facts.firstReg.date || blocks.csdd.firstRegistration : "");
  const confirmedLvMs = parseSituationDateMs(confirmedLvDate);
  const lvSinceNew =
    inLv && foreign.length === 0 && confirmedLvMs > 0 && (frRegMs <= 0 || Math.abs(confirmedLvMs - frRegMs) <= 92 * DAY_MS);

  let lvFirstRegDate = "";
  let lvFirstRegDerived = false;
  if (inLv) {
    if (confirmedLvMs > 0 && (!lastForeign || confirmedLvMs >= lastForeign.t)) {
      lvFirstRegDate = confirmedLvDate;
    } else if (lastForeign) {
      // Pirmais LV ieraksts pēc pēdējā ārvalsts ieraksta.
      const firstLvAfter = datedPoints
        .filter((p) => p.iso === "LV" && p.t >= lastForeign.t)
        .sort((a, b) => a.t - b.t)[0];
      if (firstLvAfter) {
        lvFirstRegDate = monthYear(firstLvAfter.t);
        lvFirstRegDerived = true;
      }
    }
  }
  const importedFromLv = inLv && lastForeign && lvFirstRegDate ? iso2ToLvDisplayName(lastForeign.iso) : "";
  const lvFirstRegMs = parseSituationDateMs(lvFirstRegDate);

  // Aprēķinātais LV datums jau ir LV ieraksts ķēdē - atsevišķu «reģ.» punktu neliek.
  const countryChain = buildCountryChain(
    facts,
    records,
    timelinePoints,
    lvStatus,
    lvFirstRegDerived ? 0 : lvFirstRegMs,
    lvSinceNew,
  );

  // Tas pats signāls kā faktu lapā (lib/csdd-registry-signals.ts): auto ir tirgotāja uzskaitē.
  const tradeRegisterListed = TRADE_REGISTER_RE.test(blocks.csdd.rawUnprocessedData ?? "");
  const hay = sellerHaystack(input, blocks);
  const sellerType = resolveSellerType(hay, tradeRegisterListed);

  const foreignCountries = new Set(countryChain.map((s) => s.iso).filter((iso) => iso !== "LV"));
  const lvRecent = lvFirstRegMs > 0 && !lvSinceNew && (now.getTime() - lvFirstRegMs) / MONTH_MS <= 12;
  const lvUnreg = lvStatus === "unregistered";
  const dealer = sellerType === "dealer";
  const structured =
    (dealer || lvUnreg || lvRecent) && Number(dealer) + Number(foreignCountries.size >= 2) + Number(lvUnreg || lvRecent) >= 2;
  const intermediaryImport =
    sellerType !== "private" && (structured || (sellerType === "dealer" && detectIntermediaryImport(hay, now)));

  const frMs =
    parseSituationDateMs(facts.firstReg.date || blocks.csdd.firstRegistration) ||
    (timelineFirstReg?.t ?? 0) ||
    parseSituationDateMs(facts.year || blocks.csdd.modelYear);
  const ageMonths = frMs > 0 ? Math.max(0, Math.floor((now.getTime() - frMs) / MONTH_MS)) : null;

  const timestamps = [
    frMs,
    lvFirstRegMs,
    ...records.map((r) => r.t),
    ...(facts.mileageReadings ?? []).map((r) => parseSituationDateMs(r.date)),
    ...timelinePoints.map((p) => p.t),
    // Negadījumi / bojājumi arī ir datēti ieraksti (prod 17.12 BMW: LTAB 2024).
    ...facts.incidents.map((r) => parseSituationDateMs(r.date)),
    ...facts.damageEvidence.rows.map((r) => parseSituationDateMs(r.date)),
  ];
  const gaps = buildGaps(timestamps, now);

  const missingSources: string[] = [];
  if (!facts.dealerRowsLv.trim() && !autoRecordsBlockHasContent(blocks.auto_records)) {
    missingSources.push("nav dīlera servisa datu");
  }
  if (
    !vendorAvotuBlockHasContent(blocks.autodna) &&
    !vendorAvotuBlockHasContent(blocks.carvertical) &&
    !carfaxBlockHasContent(blocks.carfax)
  ) {
    missingSources.push("nav maksas vēstures atskaišu");
  }

  const base: Omit<SituationMap, "text"> = {
    clientKind,
    countryChain,
    lvStatus,
    lvNumbersCompared,
    lvFirstRegDate,
    lvSinceNew,
    importedFromLv,
    lvFirstRegDerived,
    sellerType,
    intermediaryImport,
    firstRegDate: facts.firstReg.date,
    firstRegYear: frMs > 0 ? yearOf(frMs) : null,
    ageMonths,
    warranty: warrantyFor(ageMonths),
    gaps,
    missingSources,
    mustMention: mileageMustMention(facts),
    practicallyNew: isPracticallyNewCar({ ageMonths, km: facts.latestKm ?? facts.listingMileage?.km ?? null }),
    standstills: collectStandstills(blocks, { importedFromLv, lvFirstRegDate, lvFirstRegDerived }, [
      ...(facts.mileageReadings ?? []),
      ...(facts.listingMileage ? [facts.listingMileage] : []),
    ]),
    damageSeverity: damageSeverityFacts(facts),
    damageAmounts: damageAmountFacts(blocks),
  };
  return { ...base, text: formatSituationMap(base) };
}

const cache = new WeakMap<object, { key: string; map: SituationMap }>();

function cacheKey(input: SituationMapInput, now: Date): string {
  return JSON.stringify([
    input.notes ?? "",
    input.operatorNotes ?? "",
    input.extraSellerName ?? "",
    input.listingUrl ?? "",
    Math.floor(now.getTime() / 3_600_000),
  ]);
}

/**
 * Situācijas karte pasūtījumam. Kešs pēc `sourceBlocks` objekta: ✨ konteksts un lauka sargi
 * (`applyExpertFieldGuards`) vienā pieprasījumā rēķina vienreiz.
 */
export function buildSituationMap(
  input: SituationMapInput,
  opts: { facts?: CanonicalFacts; now?: Date } = {},
): SituationMap {
  const now = opts.now ?? new Date();
  const key = cacheKey(input, now);
  const hit = input.sourceBlocks ? cache.get(input.sourceBlocks) : undefined;
  if (hit && hit.key === key && !opts.now) return hit.map;
  const map = buildSituationMapFromFacts(input, opts.facts ?? buildCanonicalFacts(input), now);
  if (input.sourceBlocks && !opts.now) cache.set(input.sourceBlocks, { key, map });
  return map;
}
