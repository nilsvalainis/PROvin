/**
 * OFICIĀLĀ DĪLERA DATI ↔ bojājumu vēsture.
 * Deterministiska datumu / konteksta sasaiste ✨ komentāriem.
 */
import {
  ltabRowHasData,
  mergeSourceBlocksWithDefaults,
  SOURCE_BLOCK_LABELS,
  toPdfLtabManualBlock,
  toPdfManualVendorBlocks,
  vinRegistryIncidentRowHasData,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import {
  autoRecordsServiceWorkRowHasData,
  type AutoRecordsServiceWorkRow,
} from "@/lib/auto-records-service-works";
import { foldDealerWorkText, isMajorAssemblyRepairWork } from "@/lib/dealer-major-works";
import { formatAutoRecordsDateForOutput } from "@/lib/auto-records-paste-parse";
import { oneautoDisplayToServiceWorks } from "@/lib/oneauto-dealer";
import { collectUnifiedIncidentRows } from "@/lib/unified-incidents";
import { parseMileageDateForSort } from "@/lib/unified-mileage";

const LINK_WINDOW_MS = 45 * 24 * 60 * 60 * 1000;
const UNIQUE_PAIR_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * 27.12: remonts ir tikai tad, ja darbs pats to nosauc. Agrāk pietika ar virsbūves vai stikla vārdu, tāpēc
 * «Virsbūves mazgāšana», «Durvju eņģu eļļošana» un «Accident check» kopsavilkumā kļuva par «dīlera virsbūves vai
 * stikla remontu». Tagad vienā darba daļā jābūt gan virsbūves / stikla detaļai, gan remonta darbībai.
 * Visi šabloni strādā ar `foldDealerWorkText` tekstu (mazie burti, bez diakritikas, ß = ss).
 */
const BODY_PART = String.raw`(?:vej)?stikl\p{L}*|windshield|windscreen|window|(?:windschutz|front|heck|seiten|tur|fenster)scheibe\p{L}*|(?<!\p{L})scheibe(?!\p{L})|glass|vindrut\p{L}*|(?:for|bak|side)rude\p{L}*|(?:voor|achter|zij)ruit\p{L}*|pare[\s-]?brise|parabrezza|parabrisas|szyb\p{L}*|стекл\p{L}*|virsbuv\p{L}*|bodywork|(?<!\p{L})body(?!\p{L})|karosser\p{L}*|carrosser\p{L}*|nadwozi\p{L}*|кузов\p{L}*|panel\p{L}*|sparn\p{L}*|fender\p{L}*|kotflugel\p{L}*|spatbord\p{L}*|крыл\p{L}*|durv(?:is|ju|im)(?!\p{L})|(?<!\p{L})doors?(?!\p{L})|(?<!\p{L})(?:fahrer|beifahrer|schiebe|heck)?tur(?:en)?(?!\p{L})|двер\p{L}*|bamper\p{L}*|bumper\p{L}*|stoss(?:stange|fang)\p{L}*|(?:ko|stot)fanger\p{L}*|бампер\p{L}*|motorhaube\p{L}*|(?<!\p{L})(?:hood|bonnet)(?!\p{L})|(?:dzinej|motor)\p{L}*\s+parseg\p{L}*|kapot\p{L}*|капот\p{L}*|tailgate|heckklappe\p{L}*|bagazniek\p{L}*|slieks\p{L}*|(?<!\p{L})ark(?:a|as|u)(?!\p{L})|quarter|skard\p{L}*|(?<!\p{L})(?:dents?|dellen?)(?!\p{L})`;
const PAINT_ACTION = String.raw`parkras\p{L}*|(?<!\p{L})kraso(?!jum)\p{L}*|lackier\p{L}*|lakier\p{L}*|lakk?er(?:t|et|ing)\p{L}*|repaint\p{L}*|respray\p{L}*|paint(?:ed|ing)|refinish\p{L}*|gespoten|spuitwerk|покра(?:с|ш)\p{L}*|окра(?:с|ш)\p{L}*`;
const REPAIR_ACTION = String.raw`${PAINT_ACTION}|nomain\p{L}*|(?<!\p{L})main(?:a|as|u|it|its|ita|iti|itas)(?!\p{L})|remont\p{L}*|salabo\p{L}*|taisno\p{L}*|iztaisno\p{L}*|izlidzin\p{L}*|metina\p{L}*|skard\p{L}*\s+darb\p{L}*|ersetz\p{L}*|(?<!\p{L})ersatz(?!\p{L})|erneuer\p{L}*|\p{L}*(?:tausch|wechsel)\p{L}*|instand(?:ge)?setz\p{L}*|\p{L}*repar\p{L}*|\p{L}*arbeiten|(?:aus|ge|ausge)beul\p{L}*|gerichtet|richten|behoben|dellen?\s+entfernt|replac\p{L}*|repair\p{L}*|renew\p{L}*|(?<!\p{L})changed?(?!\p{L})|straighten\p{L}*|(?<!\p{L})weld\p{L}*|dent\s+remov(?:al|ed)|body\s*shop|rempla\p{L}*|sostitu\p{L}*|riparaz\p{L}*|reempla\p{L}*|sustitu\p{L}*|vervang\p{L}*|herstel(?:d|ling|len)?(?!\p{L})|(?<!\p{L})(?:ut)?byt(?:e|t|te|tt|ts)(?!\p{L})|(?:ud)?skift(?:e|et|ning)(?!\p{L})|wymian\p{L}*|napraw\p{L}*|замен\p{L}*|ремонт\p{L}*|рихтов\p{L}*`;
/** Kopšana, pārbaude, eļļošana - pati par sevi nav remonts. */
const CARE = String.raw`mazga\p{L}*|tiri\p{L}*|notiri\p{L}*|pule\p{L}*|vasko\p{L}*|kopsan\p{L}*|apkop\p{L}*|parbaud\p{L}*|apskat\p{L}*|kontrol\p{L}*|mering\p{L}*|merisan\p{L}*|ello\p{L}*|ieello\p{L}*|smere\p{L}*|pretkoroz\p{L}*|konserv\p{L}*|wasch\p{L}*|gewasch\p{L}*|\p{L}*wasche(?!\p{L})|reinig\p{L}*|gereinigt|polier\p{L}*|pflege\p{L}*|\p{L}*pruf\p{L}*|geschmiert|\p{L}*schmier\p{L}*|gefettet|fetten|inspe[ck]t\p{L}*|(?<!\p{L})check\p{L}*|wash\p{L}*|clean\p{L}*|polish\p{L}*|wax\p{L}*|lubric\p{L}*|valet\p{L}*|protect\p{L}*|lavage|vask\p{L}*|bilvask|tvatt\p{L}*|smorj\p{L}*|wassen|моик\p{L}*|проверк\p{L}*|смазк\p{L}*|полиров\p{L}*`;
/** Durvju, stikla vai pārsega palīgdetaļas: to maiņa nav virsbūves vai stikla remonts. */
const ANCILLARY = String.raw`tiritaj\p{L}*|slotin\p{L}*|wiper\p{L}*|\p{L}*wischer\p{L}*|\p{L}*wischwasser|washer\p{L}*|mazgataj\p{L}*|skidrum\p{L}*|fluid\p{L}*|lidzekl\p{L}*|konzentrat|koncentrat\p{L}*|sledzen\p{L}*|sledz\p{L}*|\p{L}*schloss\p{L}*|(?<!\p{L})(?:lock|latch|hinge|switch|cable|handle|strut|speaker)\p{L}*|eng(?:e|es|u)(?!\p{L})|scharnier\p{L}*|rokturi?\p{L}*|turgriff\p{L}*|blive\p{L}*|blivgum\p{L}*|dichtung\p{L}*|(?<!\p{L})seals?(?!\p{L})|amortizator\p{L}*|\p{L}*dampfer\p{L}*|filt(?:er|r)\p{L}*|(?:throttle|valve|pump|caliper)\s+body|gasfeder\p{L}*|gas\s+springs?|pacelaj\p{L}*|regulator\p{L}*|\p{L}*heber\p{L}*|vadu\s+kul\p{L}*|wiring|harness|kabel\p{L}*|sensor\p{L}*|devej\p{L}*|motorin\p{L}*|skalrun\p{L}*|lautsprecher|apdar\p{L}*(?:\s+panel\p{L}*)?|(?<!\p{L})trim(?:\s+panel\p{L}*)?(?!\p{L})|verkleidung\p{L}*|upholstery|gaism\p{L}*|light\p{L}*|leuchte\p{L}*|silditaj\p{L}*|heater|\p{L}*steuergerat\p{L}*|control\s+(?:unit|module)|modul\p{L}*|(?:instrument|vadib|control|dash|switch|klimat)\p{L}*[\s-]+(?:\p{L}+\s+)?panel\p{L}*`;

const CONJ = String.raw`un|und|and|ar|with|mit|og|och|en|et|и`;
const BODY_PART_RE = new RegExp(BODY_PART, "u");
const PAINT_ACTION_RE = new RegExp(PAINT_ACTION, "u");
const REPAIR_ACTION_RE = new RegExp(REPAIR_ACTION, "u");
const CARE_RE = new RegExp(CARE, "u");
const ANCILLARY_PHRASE_RE = new RegExp(
  String.raw`(?:(?!(?:${CONJ})(?!\p{L})|${REPAIR_ACTION})\p{L}+[\s-]+){0,2}(?:${ANCILLARY})`,
  "gu",
);
const ACTION_HEADER_RE = new RegExp(String.raw`^[^,:]*(?:${REPAIR_ACTION})[^,:]*:`, "u");
/** Diski, suporti u.c., kuru krāsošana nav virsbūves remonts. */
const NON_BODY_PAINT_RE = /disk\p{L}*|felge\p{L}*|(?<!\p{L})(?:rims?|wheels?)(?!\p{L})|suport\p{L}*|brems\p{L}*|brems?attel|caliper\p{L}*|salon\p{L}*|interior/u;
const ACCIDENT_WORD_RE = /unfall|accident|collision|kollision|crash|negadij|avarij|sadursm|versicherungsschaden|insurance|дтп|авари/u;
const PART_NUMBER_RE = /\(\s*\d{6,12}\s*\)/;

function linePiecesNameBodyRepair(line: string): boolean {
  const folded = foldDealerWorkText(line);
  if (!folded) return false;
  const listedAsReplaced = ACTION_HEADER_RE.test(folded);
  let previousHadPart = false;
  for (const segment of folded.split(/[,;/|]+|\.\s+/u)) {
    // Kopšana un remonts vienā rindā («virsbūves mazgāšana un filtra nomaiņa») ir divi darbi.
    const pieces = CARE_RE.test(segment) ? segment.split(new RegExp(String.raw`\s(?:${CONJ}|&|\+)\s`, "u")) : [segment];
    for (const raw of pieces) {
      const piece = raw.replace(ANCILLARY_PHRASE_RE, " ").trim();
      const hasPart = BODY_PART_RE.test(piece);
      const cared = CARE_RE.test(piece);
      const action = REPAIR_ACTION_RE.test(cared ? piece.replace(/lackierung/gu, " ") : piece);
      if (hasPart && (action || (listedAsReplaced && !cared))) return true;
      if (action && !hasPart) {
        if (PAINT_ACTION_RE.test(piece) && !cared && !NON_BODY_PAINT_RE.test(piece)) return true;
        // «Bampera pārbaude un remonts», «Vējstikls: nomaiņa» - darbība attiecas uz iepriekš nosaukto detaļu.
        if (previousHadPart && !/\s/u.test(raw.trim())) return true;
      }
      previousHadPart = hasPart;
    }
  }
  return false;
}

export type DealerIncidentLinkItem = {
  date: string;
  ms: number;
  monthOnly: boolean;
  label: string;
};

export type DealerIncidentPair = {
  incident: DealerIncidentLinkItem;
  work: DealerIncidentLinkItem;
};

export type DealerIncidentLinkAnalysis = {
  pairs: DealerIncidentPair[];
  unmatchedWorks: DealerIncidentLinkItem[];
  unmatchedIncidents: DealerIncidentLinkItem[];
};

export function dealerWorkLooksLikeBodyOrGlassRepair(works: string): boolean {
  return (works ?? "").split(/\r?\n+/).some((line) => {
    if (!line.trim()) return false;
    if (linePiecesNameBodyRepair(line)) return true;
    if (ACCIDENT_WORD_RE.test(foldDealerWorkText(line)) && isMajorAssemblyRepairWork(line, "accident_repair")) return true;
    // Rēķina detaļu rinda bez darbības vārda: «WINDSCREEN (12345678901)».
    return PART_NUMBER_RE.test(line) && isMajorAssemblyRepairWork(line, "body_glass");
  });
}

function monthOnlyDate(raw: string): boolean {
  const t = formatAutoRecordsDateForOutput(raw) || raw.trim();
  return /^01\.\d{2}\.\d{4}$/.test(t) || /^\d{1,2}\.\d{4}$/.test(raw.trim());
}

function sameYearMonth(aMs: number, bMs: number): boolean {
  const a = new Date(aMs);
  const b = new Date(bMs);
  return a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth();
}

function datesLink(a: DealerIncidentLinkItem, b: DealerIncidentLinkItem, windowMs: number): boolean {
  if (!Number.isFinite(a.ms) || !Number.isFinite(b.ms) || a.ms <= 0 || b.ms <= 0) return false;
  if (Math.abs(a.ms - b.ms) <= windowMs) return true;
  if ((a.monthOnly || b.monthOnly) && sameYearMonth(a.ms, b.ms)) return true;
  return false;
}

function collectDealerBodyWorks(blocks: WorkspaceSourceBlocks): DealerIncidentLinkItem[] {
  const rows: AutoRecordsServiceWorkRow[] = [
    ...(blocks.auto_records.serviceWorks ?? []),
    ...oneautoDisplayToServiceWorks(blocks.oneauto.display),
  ];
  const out: DealerIncidentLinkItem[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!autoRecordsServiceWorkRowHasData(row)) continue;
    const works = row.works.trim();
    if (!dealerWorkLooksLikeBodyOrGlassRepair(works)) continue;
    const date = formatAutoRecordsDateForOutput(row.date) || row.date.trim();
    const ms = parseMileageDateForSort(date);
    if (ms === Number.NEGATIVE_INFINITY) continue;
    const km = row.odometer.trim();
    const label = [`dīleris ${date}`, km ? `${km} km` : "", works].filter(Boolean).join(" · ");
    const key = `${date}|${works}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ date, ms, monthOnly: monthOnlyDate(row.date), label });
  }
  return out;
}

function collectIncidentItems(blocks: WorkspaceSourceBlocks): DealerIncidentLinkItem[] {
  const out: DealerIncidentLinkItem[] = [];
  const seen = new Set<string>();
  const push = (dateRaw: string, extra: string, source: string) => {
    const date = formatAutoRecordsDateForOutput(dateRaw) || dateRaw.trim();
    const ms = parseMileageDateForSort(date);
    if (!date || ms === Number.NEGATIVE_INFINITY) return;
    const label = [source, date, extra].filter(Boolean).join(" · ");
    const key = `${date}|${extra.replace(/\D/g, "").slice(0, 6)}`.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ date, ms, monthOnly: monthOnlyDate(dateRaw), label });
  };

  for (const key of ["autodna", "carvertical", "carfax"] as const) {
    for (const r of blocks[key].incidents.filter(ltabRowHasData)) {
      push(r.csngDate, [r.lossAmount, r.incidentNo].filter((x) => x.trim()).join(" "), SOURCE_BLOCK_LABELS[key]);
    }
  }
  for (const [i, section] of blocks.citi_avoti.sections.entries()) {
    const head = section.label?.trim() || `Citi avoti ${i + 1}`;
    for (const r of section.incidents.filter(ltabRowHasData)) {
      push(r.csngDate, [r.lossAmount, r.incidentNo].filter((x) => x.trim()).join(" "), head);
    }
  }
  for (const r of blocks.ltab.rows.filter(ltabRowHasData)) {
    push(r.csngDate, [r.lossAmount, r.incidentNo].filter((x) => x.trim()).join(" "), SOURCE_BLOCK_LABELS.ltab);
  }
  for (const key of ["tjekbil", "finnik", "mnt_ee", "lkf_ee", "carinfo", "traficom_fi"] as const) {
    for (const r of (blocks[key].incidents ?? []).filter(vinRegistryIncidentRowHasData)) {
      push(r.date, [r.amount, r.country, r.note].filter((x) => x.trim()).join(" "), SOURCE_BLOCK_LABELS[key]);
    }
  }
  for (const r of collectUnifiedIncidentRows({
    manualVendorBlocks: toPdfManualVendorBlocks(blocks),
    manualLtabBlock: toPdfLtabManualBlock(blocks.ltab),
    ccVinBlock: blocks.cc_vin,
    asvBlock: blocks.asv,
  })) {
    push(r.date, [r.lossAmount, r.country].filter((x) => x.trim() && x !== "—").join(" "), r.sourceLabel);
  }
  return out;
}

export function analyzeDealerIncidentLinks(sourceBlocks: WorkspaceSourceBlocks): DealerIncidentLinkAnalysis {
  const blocks = mergeSourceBlocksWithDefaults(sourceBlocks);
  const works = collectDealerBodyWorks(blocks);
  const incidents = collectIncidentItems(blocks);
  const usedWorks = new Set<number>();
  const usedIncidents = new Set<number>();
  const pairs: DealerIncidentPair[] = [];

  const tryMatch = (windowMs: number) => {
    for (let wi = 0; wi < works.length; wi++) {
      if (usedWorks.has(wi)) continue;
      let best = -1;
      let bestDelta = Number.POSITIVE_INFINITY;
      for (let ii = 0; ii < incidents.length; ii++) {
        if (usedIncidents.has(ii)) continue;
        if (!datesLink(works[wi]!, incidents[ii]!, windowMs)) continue;
        const delta = Math.abs(works[wi]!.ms - incidents[ii]!.ms);
        if (delta < bestDelta) {
          bestDelta = delta;
          best = ii;
        }
      }
      if (best >= 0) {
        usedWorks.add(wi);
        usedIncidents.add(best);
        pairs.push({ incident: incidents[best]!, work: works[wi]! });
      }
    }
  };

  tryMatch(LINK_WINDOW_MS);
  if (works.length === 1 && incidents.length === 1 && pairs.length === 0) {
    tryMatch(UNIQUE_PAIR_WINDOW_MS);
  }

  const pairedIncidentDates = new Set(pairs.map((p) => p.incident.date));
  const pairedWorkDates = new Set(pairs.map((p) => p.work.date));
  return {
    pairs,
    unmatchedWorks: works.filter((_, i) => !usedWorks.has(i) && !pairedWorkDates.has(works[i]!.date)),
    unmatchedIncidents: incidents.filter(
      (_, i) => !usedIncidents.has(i) && !pairedIncidentDates.has(incidents[i]!.date),
    ),
  };
}

export function orderHasDealerBodyOrGlassWork(sourceBlocks: WorkspaceSourceBlocks): boolean {
  return collectDealerBodyWorks(mergeSourceBlocksWithDefaults(sourceBlocks)).length > 0;
}

export function buildDealerIncidentLinkBrief(sourceBlocks: WorkspaceSourceBlocks): string {
  const analysis = analyzeDealerIncidentLinks(sourceBlocks);
  if (
    analysis.pairs.length === 0 &&
    analysis.unmatchedWorks.length === 0 &&
    analysis.unmatchedIncidents.length === 0
  ) {
    return "";
  }

  const lines = [
    "### Dīlera remonta un negadījumu sasaiste (deterministisks)",
    "OBLIGĀTI abos laukos (OFICIĀLĀ DĪLERA DATI „Komentārs” UN BOJĀJUMU VĒSTURES KOPSAVILKUMS): lasi otru avotu. „Tikai šī avota fakti” šo sasaisti neatceļ.",
  ];
  if (analysis.pairs.length > 0) {
    lines.push("- SASAISTĪTS (raksti kā vienu notikumu, ne divus nesaistītus):");
    for (const pair of analysis.pairs) {
      lines.push(`  - ${pair.incident.label} ↔ ${pair.work.label}`);
    }
  }
  if (analysis.unmatchedWorks.length > 0) {
    lines.push("- DĪLERIS BEZ NEGADĪJUMA IERAKSTA (dīlera fakts; neizdomā avāriju):");
    for (const w of analysis.unmatchedWorks) lines.push(`  - ${w.label}`);
  }
  if (analysis.unmatchedIncidents.length > 0) {
    lines.push("- NEGADĪJUMS BEZ DĪLERA VIRSBŪVES/STIKLA REMONTA ŠAJĀ LOGĀ:");
    for (const i of analysis.unmatchedIncidents) lines.push(`  - ${i.label}`);
  }
  lines.push("Datumus, darbus un summas NEizdomā. Bez remonta EUR tāmēm.");
  return lines.join("\n");
}
