/**
 * CSDD paplašinātie lauki no raw: tehnisko apskašu vēsture, īpašnieku maiņas, iepriekšējā valsts.
 */

import { normalizeEcsddPdfText } from "@/lib/csdd-ecsdd-pdf-normalize";

export type CsddInspectionDefectRow = {
  code: string;
  rating: string;
  description: string;
};

export type CsddPreviousInspectionBlock = {
  inspectionType: string;
  /** Apskates datums (DD.MM.GGGG) — Detalizētajam vērtējumam no nobraukuma / galvas. */
  inspectionDateText: string;
  /** No raw „Nākamās apskates datums” (DD.MM.GGGG) — tikai vēsturiskiem blokiem. */
  nextInspectionDateText: string;
  odometer: string;
  ratingLabel: string;
  ratingLevel: 1 | 2 | 3 | null;
  smokeCoefficient: string;
  /** „Atgāzu cietās daļiņas (cm⁻³)” - skaits, nekad dūmainība. Nav vecajos melnrakstos. */
  particleNumber?: string;
  notes: string;
  defects: CsddInspectionDefectRow[];
};

export type CsddTechnicalInspectionRow = {
  date: string;
  inspectionType: string;
  ratingLabel: string;
  /** Kopējais novērtējums (1–3). */
  ratingLevel: 1 | 2 | 3 | null;
  /** Augstākais defekta novērtējums tabulā (1–3). */
  maxDefectLevel: 1 | 2 | 3 | null;
  /** „Dūmainības koeficients (m⁻¹)” - mazs decimāls (piem. 0.35). */
  smokeCoefficient: string;
  /** „Atgāzu cietās daļiņas (cm⁻³)” - skaits, nekad dūmainība. Nav vecajos melnrakstos. */
  particleNumber?: string;
  notes: string;
  defects: CsddInspectionDefectRow[];
};

function parseEmissionNumber(raw: string): number | null {
  const cleaned = raw.replace(",", ".").replace(/[^\d.]+/g, "");
  if (!cleaned) return null;
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : null;
}

/** Dūmainība (m⁻¹) ir mazs decimāls (0.01-9.99); atgāzu cietās daļiņas (cm⁻³) ir tūkstošos. */
export function looksLikeSmokeOpacity(raw: string): boolean {
  const n = parseEmissionNumber(raw);
  return n != null && n > 0 && n < 50;
}

/** Skaitlis >= 50 nevar būt dūmainības koeficients - tas ir daļiņu skaits. */
export function isImplausibleSmokeOpacity(raw: string): boolean {
  const n = parseEmissionNumber(raw);
  return n != null && n >= 50;
}

/**
 * Sadala dūmainību un daļiņu skaitu. Ja dūmainības laukā ir daļiņu skaits (vecie melnraksti,
 * AI kļūda), to pārvieto uz daļiņām (ja tās vēl nav aizpildītas). Glabātos datus nemaina.
 */
export function splitSmokeAndParticleNumber(
  smokeRaw: string | null | undefined,
  particleRaw: string | null | undefined,
): { smokeCoefficient: string; particleNumber: string } {
  let smokeCoefficient = (smokeRaw ?? "").trim();
  let particleNumber = (particleRaw ?? "").trim();
  if (smokeCoefficient && isImplausibleSmokeOpacity(smokeCoefficient)) {
    if (!particleNumber) particleNumber = smokeCoefficient;
    smokeCoefficient = "";
  }
  return { smokeCoefficient, particleNumber };
}

/** Attēlošanai - dūmainība un daļiņas no TA rindas (arī vecajiem melnrakstiem). */
export function resolveInspectionEmissions(row: {
  smokeCoefficient?: string | null;
  particleNumber?: string | null;
}): { smokeCoefficient: string; particleNumber: string } {
  return splitSmokeAndParticleNumber(row.smokeCoefficient, row.particleNumber);
}

/** „344900” -> „344 900” (tūkstoši ar atstarpi). Ne-skaitlisku tekstu atstāj kā ir. */
export function formatParticleNumber(raw: string): string {
  const t = raw.trim();
  const compact = t.replace(/[\s\u00a0]+/g, "");
  if (!/^\d+$/.test(compact)) return t;
  return compact.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export type CsddOwnerChangeRow = {
  date: string;
  label: string;
};

/** CSDD īpašnieku vēstures rinda „Pirmā reģistrācija Latvijā”, ne auto pirmā reģistrācija (agrākā jebkurā valstī). */
export function isCsddFirstRegistrationInLatviaLabel(label: string): boolean {
  return /pirm[āa]\s+reģistr[āa]cija\s+latvij/i.test(label);
}

export function ownerFirstRegistrationInLatvia(
  events: readonly CsddOwnerChangeRow[] | null | undefined,
): CsddOwnerChangeRow | undefined {
  return (events ?? []).find((e) => e.date.trim() && isCsddFirstRegistrationInLatviaLabel(e.label));
}

const PAGE_FOOTER_RE = /^\s*\d+\s*\/\s*\d+\s*$/;
const DEFECT_ROW_RE = /^([\d.]+)\s+(\d)\s+(.*)$/;
const OLD_DEFECT_ROW_RE = /^(\d{3})\s+(\d)\s+(.*)$/;
/** Teksts defekta aprakstā — sākas jauna CSDD sadaļa vai nodokļu bloks (nav trūkumu turpinājums). */
const CSDD_TAIL_SECTION_IN_LINE_RE =
  /\s+(Iepriekšēj[āa]s\s+reģistrācijas(?:\s+valsts)?|Transportlīdzekļa\s+(?:reģistrācija|ekspluatācijas\s+nodoklis)|Ceļa\s+nodoklis|Uzņēmuma\s+vieglo\s+transportlīdzekļu|Pēdēj[āa]\s+tehnisk[āa]\s+apskate|Nākoš[āa]\s+TA\b|Tehniskie\s+dati|Informācija\s+sagatavota|Nobraukuma\s+vēsture|Detalizētais\s+vērtējums|Iepriekšējās\s+apskates\s+dati)/i;
const CSDD_SECTION_START_LINE_RE =
  /^(Iepriekšēj[āa]s\s+reģistrācijas|Transportlīdzekļa\s+(?:reģistrācija|ekspluatācijas\s+nodoklis)|Ceļa\s+nodoklis|Uzņēmuma\s+vieglo\s+transportlīdzekļu|Pēdēj[āa]\s+tehnisk[āa]\s+apskate|Nākoš[āa]\s+TA\b|Tehniskie\s+dati|Informācija\s+sagatavota|Nobraukuma\s+vēsture|Detalizētais\s+vērtējums|Iepriekšējās\s+apskates\s+dati)/i;
/** Pilna rinda — ceļa / ekspluatācijas nodoklis (bieži ielīp kopā ar pēdējo defektu copy-paste). */
const ROAD_TAX_BLOCK_LINE_RE =
  /^(Transportlīdzekļa\s+ekspluatācijas\s+nodoklis|Ceļa\s+nodoklis|Uzņēmuma\s+vieglo\s+transportlīdzekļu)/i;
/** Nov. + Trūkumi (bez Kods) — viena cipara novērtējums un apraksts. */
const NOV_ONLY_DEFECT_ROW_RE = /^([123])\s+(.+)$/;
const TA_HISTORY_SECTION_END_RE =
  /Informācija\s+sagatavota\s+elektroniski|Powered\s+by\s+TCPDF|Iepriekšēj[āa]s\s+reģistrācijas\s+valsts|Transportlīdzekļa\s+reģistrācija|Pēdēj[āa]\s+tehnisk[āa]\s+apskate/im;

/** No defekta apraksta izgriež CSDD reģistrācijas / galvas u. c. sadaļu saturu. */
export function sanitizeDefectDescription(desc: string): string {
  let d = desc.replace(/;+\s*$/, "").trim();
  const m = d.match(CSDD_TAIL_SECTION_IN_LINE_RE);
  if (m?.index != null && m.index > 0) {
    d = d.slice(0, m.index).trim();
  }
  return d;
}

function finalizeDefectRow(row: CsddInspectionDefectRow): CsddInspectionDefectRow {
  return { ...row, description: sanitizeDefectDescription(row.description) };
}

export function emptyCsddPreviousInspectionBlock(): CsddPreviousInspectionBlock {
  return {
    inspectionType: "",
    inspectionDateText: "",
    nextInspectionDateText: "",
    odometer: "",
    ratingLabel: "",
    ratingLevel: null,
    smokeCoefficient: "",
    notes: "",
    defects: [],
  };
}

export function previousInspectionBlockHasData(b: CsddPreviousInspectionBlock): boolean {
  return Boolean(
    b.inspectionType.trim() ||
      b.odometer.trim() ||
      b.ratingLabel.trim() ||
      b.smokeCoefficient.trim() ||
      (b.particleNumber ?? "").trim() ||
      b.notes.trim() ||
      (b.defects ?? []).some((d) => d.code.trim() || d.description.trim()),
  );
}

export function lvDateToIsoFlexible(s: string): string {
  const t = s.trim().replace(/\//g, ".");
  const m = t.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  return "";
}

export function isoDateToLvDisplay(iso: string): string {
  const m = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  return iso.trim();
}

function normalizeOdometerDigits(raw: string): string {
  const digits = raw.replace(/\s+/g, " ").trim().replace(/\s*km\s*$/i, "").replace(/[^\d]/g, "");
  return digits || raw.trim();
}

function parseKeyValueLine(line: string): { key: string; val: string } | null {
  const tabs = line.split("\t");
  if (tabs.length >= 2) {
    const key = tabs[0].replace(/:\s*$/, "").trim();
    const val = tabs.slice(1).join("\t").trim();
    if (key && val) return { key, val };
  }
  const colon = line.match(/^([^:]+):\s*(.+)$/);
  if (colon?.[1] && colon[2]) return { key: colon[1].trim(), val: colon[2].trim() };
  return null;
}

function normPrevKey(key: string): string {
  return key
    .trim()
    .toLowerCase()
    .replace(/:\s*$/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

function extractSectionAfterHeader(
  raw: string,
  headerRe: RegExp,
  endRes: RegExp,
): string {
  const text = normalizeCsddRawText(raw);
  const header = headerRe.exec(text);
  if (!header) return "";
  const tail = text.slice(header.index! + header[0].length);
  const end = tail.search(endRes);
  return end >= 0 ? tail.slice(0, end) : tail;
}

function extractDetailedRatingSection(raw: string): string {
  return extractSectionAfterHeader(
    raw,
    /Detalizētais\s+vērtējums/i,
    /^(Iepriekšējās\s+apskates\s+dati|Nobraukuma\s+vēsture|Tehnisko\s+apskašu\s+vēsture|Transportlīdzekļa\s+reģistrācija|Pēdējā\s+tehniskā\s+apskate)/im,
  );
}

function extractPreviousInspectionSection(raw: string): string {
  return extractSectionAfterHeader(
    raw,
    /Iepriekšējās\s+apskates\s+dati/i,
    /^(Nobraukuma\s+vēsture|Tehnisko\s+apskašu\s+vēsture|Transportlīdzekļa\s+reģistrācija|Pēdējā\s+tehniskā\s+apskate)/im,
  );
}

function extractTehniskieDatiHead(raw: string): string {
  const text = normalizeCsddRawText(raw);
  const idx = text.search(/Detalizētais\s+vērtējums/i);
  if (idx >= 0) return text.slice(0, idx);
  const idx2 = text.search(/Iepriekšējās\s+apskates\s+dati/i);
  if (idx2 >= 0) return text.slice(0, idx2);
  const idx3 = text.search(/Nobraukuma\s+vēsture/i);
  if (idx3 >= 0) return text.slice(0, idx3);
  return text.slice(0, 2500);
}

function parseMetadataIntoBlock(section: string, block: CsddPreviousInspectionBlock): void {
  let inDefectTable = false;
  for (const rawLine of section.split("\n")) {
    const line = rawLine.trim();
    if (!line || PAGE_FOOTER_RE.test(line)) continue;

    if (/^Kods\b/i.test(line) && /Trūkumi/i.test(line)) {
      inDefectTable = true;
      continue;
    }

    if (ROAD_TAX_BLOCK_LINE_RE.test(line)) {
      inDefectTable = false;
      continue;
    }

    const defect = parseTabDefectLine(line);
    if (defect) {
      inDefectTable = true;
      block.defects.push(defect);
      continue;
    }

    if (inDefectTable) continue;

    const kv = parseKeyValueLine(line);
    if (!kv) continue;
    const nk = normPrevKey(kv.key);
    const val = kv.val.replace(/;+\s*$/, "").trim();

    if (nk.includes("parbaudes") && nk.includes("veids")) {
      block.inspectionType = val;
    } else if (nk.includes("nakamas") && nk.includes("apskates")) {
      block.nextInspectionDateText = val;
    } else if (nk.includes("odometra")) {
      block.odometer = normalizeOdometerDigits(val);
    } else if (nk.includes("novertejum")) {
      block.ratingLabel = val;
      const rm = val.match(/^(\d)/);
      if (rm) block.ratingLevel = toRatingLevel(Number.parseInt(rm[1]!, 10));
    } else if (nk.includes("dumainib")) {
      block.smokeCoefficient = val;
    } else if (nk.includes("cietas") && nk.includes("dalin")) {
      // Daļiņu skaits ir savā laukā - piezīmēs to neliek.
      if (val) block.particleNumber = val.replace(/\s+/g, "");
    } else if (nk.includes("piezim")) {
      block.notes = cleanCsddInspectionNotes(val);
    }
  }
}

/** Nobraukuma tabulā atrod datumu pēc odometra (pirmā sakritība). */
export function findMileageDateForOdometer(raw: string, odometer: string): string {
  const target = normalizeOdometerDigits(odometer);
  if (!target) return "";
  const text = normalizeCsddRawText(raw);
  for (const line of text.split("\n")) {
    const t = line.trim();
    const dash = t.match(/^(\d[\d\s]*)\s*[-–—]\s*(\d{2}[./]\d{2}[./]\d{4})/);
    if (dash?.[1] && dash[2] && normalizeOdometerDigits(dash[1]) === target) {
      return normalizeDotDate(dash[2]);
    }
    const tab = t.split("\t");
    if (tab.length >= 2) {
      const o = normalizeOdometerDigits(tab[1] ?? tab[0] ?? "");
      const d = (tab[0] ?? tab[1] ?? "").match(/\d{2}[./]\d{2}[./]\d{4}/);
      if (o === target && d) return normalizeDotDate(d[0]);
    }
  }
  return "";
}

/** Pirmais „Nākamās apskates datums” visā raw; rezerve — „Nākošā TA”. */
export function extractFirstNextInspectionDateIso(raw: string): string | null {
  const text = normalizeCsddRawText(raw);
  for (const line of text.split("\n")) {
    const m = line.match(/Nākamās\s+apskates\s+datums\s*:\s*(.+)$/i);
    if (!m?.[1]) continue;
    const dm = m[1].trim().match(/\d{2}[./]\d{2}[./]\d{4}/);
    if (dm) {
      const iso = lvDateToIsoFlexible(normalizeDotDate(dm[0]));
      if (iso) return iso;
    }
  }
  const taM = text.match(/Nākoš[āa]\s+TA\s*[:.]?\s*(\d{2}[./]\d{2}[./]\d{4})/i);
  if (taM?.[1]) {
    const iso = lvDateToIsoFlexible(normalizeDotDate(taM[1]));
    if (iso) return iso;
  }
  return null;
}

function parseTabDefectLine(line: string): CsddInspectionDefectRow | null {
  const tabs = line.split("\t").map((t) => t.trim());
  if (tabs.length >= 3 && /^[\d.]+$/.test(tabs[0]!) && /^[123]$/.test(tabs[1]!)) {
    return finalizeDefectRow({
      code: tabs[0]!,
      rating: tabs[1]!,
      description: tabs.slice(2).join(" "),
    });
  }
  if (tabs.length === 2 && /^[123]$/.test(tabs[0]!) && tabs[1]!.length > 0) {
    return finalizeDefectRow({
      code: "",
      rating: tabs[0]!,
      description: tabs[1]!,
    });
  }
  const sp = line.match(/^([\d.]+)\s+(\d)\s+(.*)$/);
  if (sp?.[1] && sp[2]) {
    return finalizeDefectRow({
      code: sp[1].trim(),
      rating: sp[2].trim(),
      description: sp[3] ?? "",
    });
  }
  return null;
}

/**
 * „Detalizētais vērtējums” + tehniskie dati augšā — admin bloks „Iepriekšējās apskates dati”.
 * Jaunākais TA ieraksts (defektu tabula).
 */
export function parseDetailedRatingBlockFromRaw(raw: string): CsddPreviousInspectionBlock {
  const block = emptyCsddPreviousInspectionBlock();
  const detailedSection = extractDetailedRatingSection(raw);
  const headSection = extractTehniskieDatiHead(raw);

  if (headSection.trim()) parseMetadataIntoBlock(headSection, block);
  if (detailedSection.trim()) {
    const defectsOnly = emptyCsddPreviousInspectionBlock();
    parseMetadataIntoBlock(detailedSection, defectsOnly);
    if (defectsOnly.defects.length > 0) block.defects = defectsOnly.defects;
  }

  block.nextInspectionDateText = "";
  const dateFromMileage = block.odometer ? findMileageDateForOdometer(raw, block.odometer) : "";
  const headTa = parseLastTechnicalInspectionHead(raw);
  block.inspectionDateText = dateFromMileage || headTa?.date || block.inspectionDateText;
  if (headTa?.odometer && !block.odometer.trim()) block.odometer = headTa.odometer;
  if (headTa?.ratingLabel && !block.ratingLabel.trim()) {
    block.ratingLabel = headTa.ratingLabel;
    const rm = headTa.ratingLabel.match(/^(\d)/);
    if (rm) block.ratingLevel = toRatingLevel(Number.parseInt(rm[1]!, 10));
  }

  return block;
}

/** Raw sadaļa „Iepriekšējās apskates dati” — iepriekšējā TA (tab/kolonu formāts). */
export function parseIeprieksejasApskatesSection(raw: string): CsddPreviousInspectionBlock {
  const block = emptyCsddPreviousInspectionBlock();
  const section = extractPreviousInspectionSection(raw);
  if (!section.trim()) return block;
  parseMetadataIntoBlock(section, block);
  if (block.odometer && !block.inspectionDateText) {
    block.inspectionDateText = findMileageDateForOdometer(raw, block.odometer);
  }
  return block;
}

/** @deprecated Lietot `parseDetailedRatingBlockFromRaw` vai `parseIeprieksejasApskatesSection`. */
export function parsePreviousInspectionFromRaw(raw: string): CsddPreviousInspectionBlock {
  return parseIeprieksejasApskatesSection(raw);
}

function findOdometerForInspectionDate(raw: string, date: string): string {
  const target = normalizeDotDate(date);
  if (!target) return "";
  const text = normalizeCsddRawText(raw);
  const re = /(\d{4,7})\s*[-–—]\s*(\d{2}[./]\d{2}[./]\d{4})/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (normalizeDotDate(m[2] ?? "") === target) return normalizeOdometerDigits(m[1] ?? "");
  }
  return "";
}

function technicalRowToPrevBlock(
  row: CsddTechnicalInspectionRow,
  odometer: string,
): CsddPreviousInspectionBlock {
  return {
    inspectionType: row.inspectionType,
    inspectionDateText: row.date,
    nextInspectionDateText: "",
    odometer,
    ratingLabel: row.ratingLabel,
    ratingLevel: row.ratingLevel,
    smokeCoefficient: row.smokeCoefficient,
    ...(row.particleNumber?.trim() ? { particleNumber: row.particleNumber.trim() } : {}),
    notes: row.notes,
    defects: row.defects ?? [],
  };
}

/**
 * Admin bloks „Iepriekšējās apskates dati” — prioritāte sadaļai ar šo virsrakstu PDF/raw.
 * e.csdd.lv PDF to bieži aizstāj ar „Tehnisko apskašu vēsture” (defektu tabula) +
 * „Pēdējā tehniskā apskate” (kopsavilkums bez kodiem).
 */
export function resolvePrevInspectionBlockFromRaw(raw: string): CsddPreviousInspectionBlock {
  const iep = parseIeprieksejasApskatesSection(raw);
  if (previousInspectionBlockHasData(iep)) return iep;

  const detailed = parseDetailedRatingBlockFromRaw(raw);
  if ((detailed.defects?.length ?? 0) > 0) return detailed;

  // Bloks = PĒDĒJĀ apskate (jaunākā), nevis pirmā ar defektiem - citādi tas dublē vecāku vēstures rindu un
  // jauc hronoloģiju. Ja jaunākā ir tikai «Pēdējā tehniskā apskate» galvā (bez vēstures rindas) - no galvas.
  const history = sortCsddInspectionRows(parseTechnicalInspectionHistorySection(raw));
  const head = parseLastTechnicalInspectionHead(raw);
  const newest = history[0];
  // Bez vēstures (vecais/tadati formāts) - kā līdz šim «Tehniskie dati» + «Detalizētais vērtējums».
  if (!newest) return detailed;
  if (head?.date && inspectionSortMs(head.date) > inspectionSortMs(newest.date)) {
    const sameAsDetailed =
      previousInspectionBlockHasData(detailed) &&
      (!detailed.inspectionDateText.trim() || normalizeDotDate(detailed.inspectionDateText) === head.date);
    const base = sameAsDetailed ? detailed : emptyCsddPreviousInspectionBlock();
    const ratingLabel = base.ratingLabel.trim() || head.ratingLabel;
    const nextM = normalizeCsddRawText(raw).match(/Nākošā\s+TA\s*[:.]?\s*(\d{2}[./]\d{2}[./]\d{4})/i);
    return {
      ...base,
      inspectionDateText: head.date,
      nextInspectionDateText: base.nextInspectionDateText.trim() || (nextM?.[1] ? normalizeDotDate(nextM[1]) : ""),
      odometer: base.odometer.trim() || head.odometer,
      ratingLabel,
      ratingLevel: base.ratingLevel ?? (ratingLabel ? toRatingLevel(Number.parseInt(ratingLabel, 10)) : null),
    };
  }
  const odo =
    findOdometerForInspectionDate(raw, newest.date) ||
    (head?.date === newest.date ? head.odometer : "") ||
    (detailed.inspectionDateText === newest.date ? detailed.odometer : "");
  return technicalRowToPrevBlock(newest, odo);
}

/** „Iepriekšējās apskates dati” → rinda tehnisko apskašu vēsturei. */
export function parseIeprieksejasApskatesTaRow(raw: string): CsddTechnicalInspectionRow | null {
  const block = parseIeprieksejasApskatesSection(raw);
  if (!previousInspectionBlockHasData(block)) return null;
  const date =
    block.inspectionDateText.trim() ||
    (block.odometer ? findMileageDateForOdometer(raw, block.odometer) : "");
  return previousInspectionBlockToRow(block, date);
}

/**
 * e.csdd «Tehniskie dati» galva virs «Iepriekšējās apskates dati» = JAUNĀKĀ (pašreizējā) apskate, piem.
 * atkārtotā pārbaude pēc vērtējuma 2. Datums galvā nav - to ņem no nobraukuma vēstures pēc odometra.
 * Bez datuma vai ja tā nav jaunāka par iepriekšējo - null (neko neizdomājam).
 */
export function parseCurrentInspectionAboveIeprieksejas(raw: string): {
  row: CsddTechnicalInspectionRow;
  odometer: string;
  nextInspectionDateText: string;
} | null {
  const iep = parseIeprieksejasApskatesSection(raw);
  if (!previousInspectionBlockHasData(iep)) return null;
  const head = emptyCsddPreviousInspectionBlock();
  parseMetadataIntoBlock(extractTehniskieDatiHead(raw), head);
  if (!head.odometer.trim() || !(head.inspectionType.trim() || head.ratingLabel.trim())) return null;
  if (head.odometer.trim() === iep.odometer.trim()) return null;
  const date = findMileageDateForOdometer(raw, head.odometer);
  if (!date) return null;
  const iepDate = iep.inspectionDateText.trim();
  if (iepDate && inspectionSortMs(date) <= inspectionSortMs(iepDate)) return null;
  const detailed = parseDetailedRatingBlockFromRaw(raw);
  const defects = normalizeDotDate(detailed.inspectionDateText) === date ? detailed.defects : [];
  const nextM = head.nextInspectionDateText.match(/\d{2}[./]\d{2}[./]\d{4}/);
  return {
    row: previousInspectionBlockToRow({ ...head, defects }, date),
    odometer: head.odometer.trim(),
    nextInspectionDateText: nextM ? normalizeDotDate(nextM[0]) : "",
  };
}

/** Dokumenta augšdaļa — „Pēdējā tehniskā apskate / TA datums”. */
export function parseLastTechnicalInspectionHead(raw: string): {
  date: string;
  odometer: string;
  ratingLabel: string;
} | null {
  const text = normalizeCsddRawText(raw);
  const start = text.search(/Pēdēj[āa]\s+tehnisk[āa]\s+apskate/i);
  if (start < 0) return null;
  const rest = text.slice(start);
  const end = rest.search(/\n\s*(Nobraukuma\s+vēsture|Tehnisko\s+apska[šs]u\s+vēsture|Iepriekšējās\s+apskates\s+dati)/i);
  const slice = end >= 0 ? rest.slice(0, end) : rest.slice(0, 800);
  const dateM = slice.match(/TA\s+datums\s*[:.]?\s*(\d{2}[./]\d{2}[./]\d{4})/i);
  if (!dateM?.[1]) return null;
  const odometerM = slice.match(/Odometra\s+rādījums\s*[:.]?\s*(\d[\d\s]*)/i);
  const ratingM = slice.match(/Novērtējums\s*[:.]?\s*(\d(?:\s*-\s*[^\n]+)?)/i);
  return {
    date: normalizeDotDate(dateM[1]),
    odometer: odometerM?.[1] ? normalizeOdometerDigits(odometerM[1]) : "",
    ratingLabel: ratingM?.[1]?.trim() ?? "",
  };
}

export function previousInspectionBlockToRow(
  block: CsddPreviousInspectionBlock,
  inspectionDate: string,
): CsddTechnicalInspectionRow {
  let maxDefectLevel: 1 | 2 | 3 | null = null;
  for (const d of block.defects ?? []) {
    const lvl = toRatingLevel(Number.parseInt(d.rating, 10));
    if (lvl != null && (maxDefectLevel == null || lvl > maxDefectLevel)) maxDefectLevel = lvl;
  }
  return {
    date: inspectionDate,
    inspectionType: block.inspectionType,
    ratingLabel: block.ratingLabel,
    ratingLevel: block.ratingLevel,
    maxDefectLevel,
    smokeCoefficient: block.smokeCoefficient,
    ...(block.particleNumber?.trim() ? { particleNumber: block.particleNumber.trim() } : {}),
    notes: block.notes,
    defects: block.defects ?? [],
  };
}

/** PDF/NBSP un līdzīgas atstarpes → parasta atstarpe pirms regex. */
export function normalizeCsddRawText(raw: string): string {
  return normalizeEcsddPdfText(
    raw
      .replace(/\r/g, "")
      .replace(/[\u00A0\u202F\u2007]/g, " ")
      .replace(/\uFEFF/g, "")
      .replace(/[ \t]+\n/g, "\n"),
  );
}

function normalizeDotDate(date: string): string {
  return date.trim().replace(/\//g, ".");
}

function parseInspectionYear(date: string): number | null {
  const m = date.trim().match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!m) return null;
  return Number(m[3]);
}

function toRatingLevel(n: number): 1 | 2 | 3 | null {
  if (n === 1 || n === 2 || n === 3) return n;
  return null;
}

function extractTechnicalInspectionSection(raw: string): string {
  const text = normalizeCsddRawText(raw);
  const re = /Tehnisko\s+apska[šs]u\s+vēsture/gi;
  let best = "";
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const afterHeader = text.slice(m.index + m[0].length, m.index + m[0].length + 500);
    if (!/Apskates\s+datums/i.test(afterHeader)) continue;
    const start = m.index + m[0].length;
    const rest = text.slice(start);
    const end = rest.search(TA_HISTORY_SECTION_END_RE);
    const chunk = end >= 0 ? rest.slice(0, end) : rest;
    if (chunk.length > best.length) best = chunk;
  }
  return best;
}

function isDefectContinuationLine(line: string): boolean {
  if (!line.trim()) return false;
  if (PAGE_FOOTER_RE.test(line)) return false;
  if (CSDD_SECTION_START_LINE_RE.test(line)) return false;
  if (/^(Kods|Apskates|Novērtējums|Piezīmes|Dūmainības)\b/i.test(line)) return false;
  if (DEFECT_ROW_RE.test(line) || OLD_DEFECT_ROW_RE.test(line)) return false;
  if (CSDD_TAIL_SECTION_IN_LINE_RE.test(line)) return false;
  if (ROAD_TAX_BLOCK_LINE_RE.test(line)) return false;
  return true;
}

function flushCurrentDefect(
  defects: CsddInspectionDefectRow[],
  current: CsddInspectionDefectRow | null,
): CsddInspectionDefectRow | null {
  if (current) defects.push(finalizeDefectRow(current));
  return null;
}

function parseDefectsFromBlock(block: string): CsddInspectionDefectRow[] {
  const defects: CsddInspectionDefectRow[] = [];
  let inDefectTable = false;
  let current: CsddInspectionDefectRow | null = null;

  for (const rawLine of block.split(/\n/)) {
    const line = rawLine.trim();
    if (!line || PAGE_FOOTER_RE.test(line)) continue;

    if (CSDD_SECTION_START_LINE_RE.test(line) || ROAD_TAX_BLOCK_LINE_RE.test(line)) {
      inDefectTable = false;
      current = flushCurrentDefect(defects, current);
      continue;
    }

    if (/^Kods\s+Novērtējums/i.test(line) || /^Nov\.\s+Trūkumi/i.test(line)) {
      inDefectTable = true;
      continue;
    }

    const dm = line.match(DEFECT_ROW_RE) ?? line.match(OLD_DEFECT_ROW_RE);
    if (dm?.[1] && dm[2]) {
      current = flushCurrentDefect(defects, current);
      current = finalizeDefectRow({
        code: dm[1].trim(),
        rating: dm[2].trim(),
        description: dm[3] ?? "",
      });
      inDefectTable = true;
      continue;
    }

    const novOnly = line.match(NOV_ONLY_DEFECT_ROW_RE);
    if (novOnly?.[1] && novOnly[2] && !/^[\d.]{2,}/.test(novOnly[2].trim())) {
      current = flushCurrentDefect(defects, current);
      current = finalizeDefectRow({
        code: "",
        rating: novOnly[1].trim(),
        description: novOnly[2].trim(),
      });
      inDefectTable = true;
      continue;
    }

    if (inDefectTable && current && isDefectContinuationLine(line)) {
      current.description = current.description
        ? `${current.description} ${line}`.replace(/\s{2,}/g, " ").trim()
        : line;
      current.description = sanitizeDefectDescription(current.description);
      if (CSDD_TAIL_SECTION_IN_LINE_RE.test(current.description)) {
        current = flushCurrentDefect(defects, current);
        inDefectTable = false;
      }
    }
  }
  flushCurrentDefect(defects, current);
  return defects;
}

/** Etiķetes, pie kurām beidzas TA «Piezīmes» vērtība. */
const INSPECTION_NOTE_STOP =
  "Kods\\s+Nov|Nov\\.\\s+Trūkumi|Apskates\\s+datums|Apskates\\s+tips|Novērtējums|Atgāzu|Dūmainības|CO\\s*\\(|CO\\s+paaugst|HC\\s*\\(|Lambda|Tehnisko\\s+apska|Pēdēj[āa]\\s+tehnisk|Nobraukuma\\s+vēsture|Informācija\\s+sagatavota";

/**
 * TA piezīmju tīrīšana (arī saglabātiem melnrakstiem): bez «Atgāzu cietās daļiņas: N» priedēkļa (tas ir savā laukā)
 * un bez defektu tabulas galvenes «Kods Novērt. Trūkumi vai bojājumi» (arī dublētas) un visa, kas aiz tās.
 */
export function cleanCsddInspectionNotes(raw: string): string {
  let t = String(raw ?? "").replace(/\s+/g, " ").trim();
  t = t.replace(/^Atgāzu\s+cietās\s+daļiņas(?:\s*\([^)]*\))?\s*:?\s*[\d\s]*\d\s*/i, "");
  const cut = t.search(/\b(?:Kods\s+Nov(?:ērt(?:ējums)?)?\.?|Nov\.)\s+Trūkumi/i);
  if (cut >= 0) t = t.slice(0, cut);
  t = t.trim();
  return t.length > 500 ? t.slice(0, 500) : t;
}

/** Dūmainības koeficientam jābūt skaitlim - citādi (piem. nākamās sadaļas virsraksts) tukšs. */
export function sanitizeCsddSmokeValue(raw: string): string {
  const t = String(raw ?? "").trim();
  return /^\d+(?:[.,]\d+)?$/.test(t) ? t : "";
}

function inspectionSortMs(date: string): number {
  const t = String(date ?? "").trim();
  const dot = t.match(/^(\d{2})[./](\d{2})[./](\d{4})/);
  if (dot) return Date.UTC(Number(dot[3]), Number(dot[2]) - 1, Number(dot[1]));
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  return Number.NEGATIVE_INFINITY;
}

/**
 * Viena TA kārtība visur (admin, PDF, analīze, AI): jaunākā augšā; tajā pašā dienā pamatpārbaude pirms
 * atkārtotās. Stabila - pārējā secība nemainās. Rindas bez datuma beigās.
 */
export function sortCsddInspectionRows<T extends { date: string; inspectionType?: string }>(rows: readonly T[]): T[] {
  const rank = (t: string | undefined) => (/atkārtot/i.test(String(t ?? "")) ? 1 : 0);
  return rows
    .map((r, i) => ({ r, i, ms: inspectionSortMs(r.date) }))
    .sort((a, b) => {
      if (a.ms !== b.ms) return b.ms > a.ms ? 1 : -1;
      return rank(a.r.inspectionType) - rank(b.r.inspectionType) || a.i - b.i;
    })
    .map((x) => x.r);
}

/** Datums DD.MM.YYYY no bloka vai ISO lauka. */
function prevBlockDate(block: CsddPreviousInspectionBlock, prevInspectionDateIso?: string): string {
  const d = block.inspectionDateText.trim();
  if (d) return d.replace(/\//g, ".");
  const iso = String(prevInspectionDateIso ?? "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return iso ? `${iso[3]}.${iso[2]}.${iso[1]}` : "";
}

/**
 * Ko rādīt «Iepriekšējās apskates dati» un «Tehnisko apskašu vēsture» (admin + PDF), lai viena apskate nebūtu
 * divreiz un secība būtu hronoloģiska (jaunākā augšā):
 * - bloks ir pēdējā apskate -> vēsturē tās pašas dienas rindu nerāda (bloks to jau parāda ar nobraukumu);
 * - bloks ir vecāka apskate, kas jau ir vēsturē (vecs melnraksts) -> bloku nerāda, rinda paliek vēsturē.
 */
export function resolveCsddInspectionDisplay(
  block: CsddPreviousInspectionBlock | null | undefined,
  rows: readonly CsddTechnicalInspectionRow[],
  prevInspectionDateIso?: string,
  opts?: CsddInspectionDisplayOpts,
): CsddInspectionDisplay {
  const sorted = sortCsddInspectionRows(rows.filter((r) => r.date.trim()));
  const base = { followUp: null, laterRecord: null, hidePrevNextDate: false };
  if (!block || !previousInspectionBlockHasData(block)) return { ...base, showPrevBlock: false, historyRows: sorted };
  const date = prevBlockDate(block, prevInspectionDateIso);
  if (!date) return { ...base, showPrevBlock: true, historyRows: sorted };
  const ms = inspectionSortMs(date);
  const sameDay = (r: CsddTechnicalInspectionRow) => inspectionSortMs(r.date) === ms;
  const newer = sorted.filter((r) => inspectionSortMs(r.date) > ms);
  const blockLevel = csddRatingDigit(block.ratingLabel, block.ratingLevel);

  // Pēc vērtējuma 2/3 sekojošā atkārtotā pārbaude: to rāda PIRMO, bloku zem tās (nevis paslēpj bloku).
  const candidate = newer.length === 1 ? newer[0]! : null;
  if (candidate && (blockLevel === 2 || blockLevel === 3) && isFollowUpInspection(candidate, ms)) {
    const followMs = inspectionSortMs(candidate.date);
    const nextIso = String(opts?.nextInspectionDateIso ?? "").trim();
    const nextDisplay = nextIso ? isoDateToLvDisplay(nextIso) : "";
    const level = csddRatingDigit(candidate.ratingLabel, candidate.ratingLevel);
    return {
      showPrevBlock: true,
      historyRows: sorted.filter((r) => r !== candidate && !sameDay(r)),
      followUp: {
        row: candidate,
        odometer: odometerForDate(opts?.mileageHistory, candidate.date),
        // Faktiskais nākamās apskates termiņš no CSDD (tikai ja tas ir pēc atkārtotās pārbaudes).
        nextInspectionDateText: nextDisplay && inspectionSortMs(nextDisplay) > followMs ? nextDisplay : "",
        level,
        passed: level === 0 || level === 1,
      },
      laterRecord: null,
      hidePrevNextDate: true,
    };
  }

  const newestMs = sorted.length ? inspectionSortMs(sorted[0]!.date) : Number.NEGATIVE_INFINITY;
  if (ms < newestMs && sorted.some(sameDay)) return { ...base, showPrevBlock: false, historyRows: sorted };

  // Apskates rezultāta nav, bet CSDD nobraukumā ir vēlāks ieraksts drīz pēc vērtējuma 2/3 - tikai piezīme.
  let laterRecord: CsddInspectionDisplay["laterRecord"] = null;
  if ((blockLevel === 2 || blockLevel === 3) && newer.length === 0) {
    const later = (opts?.mileageHistory ?? [])
      .map((r) => ({ date: normalizeDotDate(r.date), odometer: normalizeOdometerDigits(r.odometer), ms: inspectionSortMs(r.date) }))
      .filter((r) => r.ms > ms && r.ms - ms <= FOLLOW_UP_MAX_DAYS * DAY_MS && r.odometer)
      .sort((a, b) => b.ms - a.ms)[0];
    if (later) laterRecord = { date: later.date, odometer: later.odometer };
  }
  return { ...base, laterRecord, showPrevBlock: true, historyRows: sorted.filter((r) => !sameDay(r)) };
}

export type CsddInspectionDisplayOpts = {
  /** CSDD nobraukuma vēsture - atkārtotās pārbaudes km pēc datuma. */
  mileageHistory?: readonly { date: string; odometer: string }[];
  /** CSDD «Nākamās apskates datums» (ISO) - faktiskais termiņš pēc atkārtotās pārbaudes. */
  nextInspectionDateIso?: string;
};

export type CsddInspectionFollowUp = {
  row: CsddTechnicalInspectionRow;
  odometer: string;
  nextInspectionDateText: string;
  /** Kopējais vērtējums 0-3 (null - nav zināms). */
  level: 0 | 1 | 2 | 3 | null;
  /** Vērtējums 0/1 - apskate izieta. */
  passed: boolean;
};

export type CsddInspectionDisplay = {
  showPrevBlock: boolean;
  historyRows: CsddTechnicalInspectionRow[];
  /** Atkārtotā pārbaude pēc bloka apskates ar vērtējumu 2/3 - rāda virs bloka. */
  followUp: CsddInspectionFollowUp | null;
  /** Vēlāks CSDD nobraukuma ieraksts bez apskates rezultāta (tikai piezīme, rezultātu neizdomā). */
  laterRecord: { date: string; odometer: string } | null;
  /** Bloka «Nākamās apskates datums» (mēneša termiņš labošanai) vairs nav aktuāls. */
  hidePrevNextDate: boolean;
};

/** Bloka paraksts, ja virs tā ir atkārtotā pārbaude (admin + PDF; EN/RU/DE - client-report-i18n). */
export const CSDD_FOLLOW_UP_PREV_CAPTION_FIXED = "Iepriekšējā apskate - defekti novērsti atkārtotajā pārbaudē";
export const CSDD_FOLLOW_UP_PREV_CAPTION_MINOR =
  "Iepriekšējā apskate - atkārtotā pārbaude izieta ar pieļaujamiem defektiem";
export const CSDD_FOLLOW_UP_PREV_CAPTION = "Iepriekšējā apskate";
export const CSDD_FOLLOW_UP_PASSED_TEXT = "Izieta";
export const CSDD_LATER_RECORD_TEXT = "CSDD reģistrēts vēlāks ieraksts - apskates rezultāts avotā nav norādīts.";

export function csddFollowUpPrevCaption(f: CsddInspectionFollowUp): string {
  if (f.level === 0) return CSDD_FOLLOW_UP_PREV_CAPTION_FIXED;
  if (f.level === 1) return CSDD_FOLLOW_UP_PREV_CAPTION_MINOR;
  return CSDD_FOLLOW_UP_PREV_CAPTION;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** Atkārtotā pārbaude parasti mēneša laikā; rezerve kavējumam. */
const FOLLOW_UP_MAX_DAYS = 62;

function csddRatingDigit(label: string, level: 1 | 2 | 3 | null | undefined): 0 | 1 | 2 | 3 | null {
  const m = String(label ?? "").trim().match(/^([0-3])(?!\d)/);
  if (m) return Number(m[1]) as 0 | 1 | 2 | 3;
  return level ?? null;
}

function isFollowUpInspection(row: CsddTechnicalInspectionRow, prevMs: number): boolean {
  if (/atkārtot/i.test(row.inspectionType)) return true;
  if (row.inspectionType.trim()) return false;
  return inspectionSortMs(row.date) - prevMs <= FOLLOW_UP_MAX_DAYS * DAY_MS;
}

function odometerForDate(rows: CsddInspectionDisplayOpts["mileageHistory"], date: string): string {
  const ms = inspectionSortMs(date);
  const hit = (rows ?? []).find((r) => inspectionSortMs(r.date) === ms && r.odometer.trim());
  return hit ? normalizeOdometerDigits(hit.odometer) : "";
}

/** Vērtējums 1/2/3, bet defektu saraksta avotā nav (nevis «nav trūkumu»). */
export function csddInspectionDefectsMissing(row: Pick<CsddTechnicalInspectionRow, "ratingLabel" | "ratingLevel" | "defects">): boolean {
  if ((row.defects ?? []).length > 0) return false;
  const lvl = row.ratingLevel ?? toRatingLevel(Number.parseInt(String(row.ratingLabel ?? "").trim(), 10));
  return lvl === 1 || lvl === 2 || lvl === 3;
}

export const CSDD_DEFECTS_NOT_LISTED_TEXT = "Defektu saraksts avotā nav norādīts.";
export const CSDD_NO_DEFECTS_TEXT = "Nav reģistrētu trūkumu vai bojājumu.";

function parseInspectionBlock(block: string): CsddTechnicalInspectionRow | null {
  const dateM = block.match(/Apskates\s+datums\s*[:.]?\s*(\d{2}\.\d{2}\.\d{4})/i);
  if (!dateM?.[1]) return null;
  const date = dateM[1];

  const typeM = block.match(/Apskates\s+tips\s*[:.]?\s*([^\n]+)/i);
  const inspectionType = typeM?.[1]?.trim() ?? "";

  const ratingM = block.match(/Novērtējums\s*[:.]?\s*(\d(?:\s*-\s*[^\n]+)?)/i);
  const ratingLabel = ratingM?.[1]?.trim() ?? "";
  const ratingLevel = ratingM?.[1] ? toRatingLevel(Number.parseInt(ratingM[1], 10)) : null;

  const smokeM = block.match(
    /Dūmainības\s+koeficients(?:[ \t]*\([^)\n]*\))?[ \t]*:?[ \t]*([0-9]+(?:[.,][0-9]+)?)/i,
  );
  const particleM = block.match(
    /Atgāzu\s+cietās\s+daļiņas(?:[ \t]*\([^)\n]*\))?[ \t]*:?[ \t]*([0-9][\d \t]*)/i,
  );
  /** Tikai pirmā rinda - `\s` regex var aizķert nākamās rindas ciparus (defekta kodu). */
  const particleRaw = (particleM?.[1] ?? "").split("\n")[0]!.trim();
  const { smokeCoefficient, particleNumber } = splitSmokeAndParticleNumber(
    smokeM?.[1],
    particleRaw.replace(/\s+/g, ""),
  );

  // Piezīmes = tikai rindas «Piezīmes …» vērtība līdz nākamajai zināmajai etiķetei (daļiņu skaits ir savā laukā).
  const notesM = block.match(
    new RegExp(`Piezīmes[ \\t]*[:.]?[ \\t]*([\\s\\S]*?)(?=\\n\\s*(?:${INSPECTION_NOTE_STOP})|\\n\\s*[\\d.]+\\s+\\d\\s+|$)`, "i"),
  );
  const notes = cleanCsddInspectionNotes(notesM?.[1] ?? "");

  const defects = parseDefectsFromBlock(block);
  let maxDefectLevel: 1 | 2 | 3 | null = null;
  for (const d of defects) {
    const lvl = toRatingLevel(Number.parseInt(d.rating, 10));
    if (lvl != null && (maxDefectLevel == null || lvl > maxDefectLevel)) {
      maxDefectLevel = lvl;
    }
  }

  return {
    date,
    inspectionType,
    ratingLabel,
    ratingLevel,
    maxDefectLevel,
    smokeCoefficient,
    ...(particleNumber ? { particleNumber } : {}),
    notes,
    defects,
  };
}

function parseTechnicalInspectionHistorySection(raw: string): CsddTechnicalInspectionRow[] {
  const section = extractTechnicalInspectionSection(raw);
  if (!section.trim()) return [];

  const blocks = section.split(/(?=Apskates\s+datums\s*)/i).filter((b) => /Apskates\s+datums/i.test(b));
  return blocks.map(parseInspectionBlock).filter((r): r is CsddTechnicalInspectionRow => r != null);
}

/** Tehnisko apskašu vēsture — „Iepriekšējās apskates dati” kā jaunākais + vēstures sadaļa. */
export function parseTechnicalInspectionHistory(raw: string): CsddTechnicalInspectionRow[] {
  const sectionRows = parseTechnicalInspectionHistorySection(raw);
  const ieprieksejasRow = parseIeprieksejasApskatesTaRow(raw);
  const lastHead = parseLastTechnicalInspectionHead(raw);

  const rows = [...sectionRows];
  if (ieprieksejasRow) {
    const date = ieprieksejasRow.date.trim();
    if (date) {
      const dupIdx = rows.findIndex((r) => r.date.trim() === date);
      if (dupIdx >= 0) rows[dupIdx] = ieprieksejasRow;
      else rows.unshift(ieprieksejasRow);
    } else {
      rows.unshift(ieprieksejasRow);
    }
  }

  // Vecais formāts: «Tehniskie dati» galva = jaunākā apskate (piem. atkārtotā), «Iepriekšējās apskates dati» = pirms tās.
  const current = parseCurrentInspectionAboveIeprieksejas(raw);
  if (current && !rows.some((r) => r.date.trim() === current.row.date)) rows.unshift(current.row);

  if (lastHead?.date && !rows.some((r) => r.date.trim() === lastHead.date)) {
    const ratingLevel = lastHead.ratingLabel
      ? toRatingLevel(Number.parseInt(lastHead.ratingLabel, 10))
      : null;
    rows.unshift({
      date: lastHead.date,
      inspectionType: "",
      ratingLabel: lastHead.ratingLabel,
      ratingLevel,
      maxDefectLevel: null,
      smokeCoefficient: "",
      notes: "",
      defects: [],
    });
  }

  return sortCsddInspectionRows(rows);
}

export function groupTechnicalInspectionsByYear(
  rows: CsddTechnicalInspectionRow[],
): Map<number, CsddTechnicalInspectionRow[]> {
  const map = new Map<number, CsddTechnicalInspectionRow[]>();
  for (const row of rows) {
    const y = parseInspectionYear(row.date);
    if (y == null) continue;
    const arr = map.get(y) ?? [];
    arr.push(row);
    map.set(y, arr);
  }
  for (const [y, arr] of map) map.set(y, sortCsddInspectionRows(arr));
  return map;
}

export function technicalInspectionRowHasData(r: CsddTechnicalInspectionRow): boolean {
  return Boolean(r.date.trim());
}

const CSDD_COUNTRY_LABEL_RE = /Iepriekšēj[āa]s?\s+reģistrācijas\s+valsts/i;
const CSDD_COUNTRY_VALUE_STOP_RE =
  /\s+(?=Transportlīdzekļa\s|Reģistrācija\s+Latvijā|Statuss\s|Marka\s|Degviela\s|VIN\s|Reģistrācijas\s+numurs|Nobraukuma\s|Tehnisko\s|Pēdējā\s|Īpašnieku\s)/i;

/** CSDD izdrukā valsts mēdz būt ar defisi („-LATVIJA”, „VĀCIJA -”) - defise nav daļa no nosaukuma. */
export function stripCsddCountryDashes(raw: string): string {
  return (raw ?? "")
    .replace(/^[\s\-–—:.,;]+/u, "")
    .replace(/[\s\-–—:.,;]+$/u, "")
    .trim();
}

/**
 * „Iepriekšējās reģistrācijas valsts” klienta PDF: bez lieka defises; „Latvija” nav iepriekšēja
 * ārvalsts (jauns auto Latvijā) - tad lauku nerāda.
 */
export function csddPreviousRegistrationCountryForPdf(raw: string): string {
  const v = stripCsddCountryDashes(raw);
  if (!v) return "";
  if (/^(?:latvija|latvia|lv)$/i.test(v)) return "";
  return v;
}

function cleanCsddCountryValue(raw: string): string {
  const cut = raw.split(CSDD_COUNTRY_VALUE_STOP_RE)[0] ?? raw;
  const v = stripCsddCountryDashes(cut.replace(/\s+/g, " "));
  if (!v || /^(Transportlīdzekļa|Statuss|Marka|Degviela|VIN|Reģistrācijas\s+numurs|Īpašnieku\s+skaits)/i.test(v)) {
    return "";
  }
  return v.slice(0, 80);
}

export function parsePreviousRegistrationCountry(raw: string): string {
  const text = normalizeCsddRawText(raw);
  const inline = text.match(
    new RegExp(`${CSDD_COUNTRY_LABEL_RE.source}\\s*:?\\s*([^\\n]+)`, "i"),
  );
  if (inline?.[1]) {
    const v = cleanCsddCountryValue(inline[1]);
    if (v) return v;
  }
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.trim();
    if (!new RegExp(`^${CSDD_COUNTRY_LABEL_RE.source}\\s*:?\\s*$`, "i").test(line)) continue;
    for (let j = i + 1; j < lines.length && j < i + 4; j++) {
      const v = cleanCsddCountryValue(lines[j]!.trim());
      if (!v || PAGE_FOOTER_RE.test(lines[j]!.trim())) continue;
      if (/^(Transportlīdzekļa|Statuss|Marka|Degviela|VIN|Reģistrācijas)/i.test(lines[j]!.trim())) break;
      return v;
    }
  }
  return "";
}

export function parseOwnerRegistrationFromRaw(raw: string): {
  ownerCount: string;
  events: CsddOwnerChangeRow[];
} {
  const text = normalizeCsddRawText(raw);
  let ownerCount = "";
  const countPatterns = [
    /Īpašnieku\s+skaits(?:\s+Latvijā)?\s*[:\s]\s*(\d{1,2})\b/i,
    /Transportlīdzekļa\s+reģistrācija[\s\S]*?No\s+[\d./]+\s+(\d{1,2})\s+(?:ī|i)pa[sš]niek/i,
    /(?:Transportlīdzekļa\s+reģistrācija|Reģistrācija\s+Latvijā)[\s\S]{0,500}?(\d{1,2})\s+(?:ī|i)pa[sš]niek/i,
  ];
  for (const re of countPatterns) {
    const countM = text.match(re);
    if (countM?.[1]) {
      ownerCount = countM[1].trim();
      break;
    }
  }

  const events: CsddOwnerChangeRow[] = [];
  const pushOwnerEvent = (date: string, label: string) => {
    const normalizedDate = normalizeDotDate(date);
    const normalizedLabel = label.trim();
    if (!normalizedDate || !/reģistrācij|īpašniek/i.test(normalizedLabel)) return;
    if (events.some((event) => event.date === normalizedDate && event.label === normalizedLabel)) return;
    events.push({ date: normalizedDate, label: normalizedLabel });
  };
  const sectionM = text.match(
    /(?:^|\n)\s*(?:Transportlīdzekļa\s+reģistrācija|Reģistrācija\s+Latvijā|Īpašnieku\s+vēsture)\s*(?:\n|$)([\s\S]*?)(?=\n\s*(?:Transportlīdzekļa\s+ekspluatācijas|Civiltiesiskā\s+apdrošināšana|Nobraukuma\s+vēsture|Pēdējā\s+tehniskā\s+apskate|Tehnisko\s+apska)|$)/i,
  );
  const eventSource = sectionM?.[1] ?? text;
  for (const line of eventSource.split(/\n/)) {
    const t = line.trim();
    if (!t || PAGE_FOOTER_RE.test(t)) continue;
    if (/^No\s+[\d./]+/i.test(t)) continue;
    const ev = t.match(/^(\d{2}[./]\d{2}[./]\d{4})\s*[-–—]\s*(.+)$/);
    if (ev?.[1] && ev[2]) pushOwnerEvent(ev[1], ev[2]);
  }
  if (events.length === 0) {
    const inlineEvents = text.matchAll(
      /(\d{2}[./]\d{2}[./]\d{4})\s*[-–—]\s*((?:Pirmā\s+reģistrācija|Īpašnieka\s+maiņa)[^.\n]*)/gi,
    );
    for (const ev of inlineEvents) {
      if (ev[1] && ev[2]) pushOwnerEvent(ev[1], ev[2]);
    }
  }

  if (!ownerCount && events.length > 0) {
    const changes = events.filter((e) => /īpašnieka\s+maiņa/i.test(e.label)).length;
    ownerCount = String(changes + 1);
  }

  return { ownerCount, events };
}

export function ownerChangeRowHasData(r: CsddOwnerChangeRow): boolean {
  return Boolean(r.date.trim() || r.label.trim());
}

/** Efektīvais līmenis — sliktākais no kopējā novērtējuma un defektu tabulas. */
export function effectiveInspectionSeverity(row: CsddTechnicalInspectionRow): 1 | 2 | 3 | null {
  const defectLevels = (row.defects ?? [])
    .map((d) => toRatingLevel(Number.parseInt(d.rating, 10)))
    .filter((x): x is 1 | 2 | 3 => x != null);
  const levels = [row.ratingLevel, row.maxDefectLevel, ...defectLevels].filter(
    (x): x is 1 | 2 | 3 => x != null,
  );
  if (levels.length === 0) return null;
  return Math.max(...levels) as 1 | 2 | 3;
}
