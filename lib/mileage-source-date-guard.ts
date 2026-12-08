/**
 * 08.12 (BMW M340d): deterministisks drošības tīkls pēc AI nobraukuma komentāra.
 * AI rakstīja «carVertical ... fiksēts 2025. gada 23. jūlijā: 163 442 km», bet 23.07.2025 ir AutoDNA datums -
 * carVertical tam pašam km dod 07.2025. Ja teikumā avota nosaukums piesaistīts datumam + km, bet šim avotam
 * tāda pāra nav, datumu izlabo uz šī avota datumu (vai avota nosaukumu uz īsto avotu, ja km + datums ir
 * tikai citam avotam). Labo tikai viennozīmīgus gadījumus (viens km un viens datums teikuma posmā).
 */

export type MileageSourceReading = {
  date: string;
  km: number;
  source: string;
  datePrecision?: "month";
};

type SourceKey = "carvertical" | "autodna" | "carfax" | "csdd" | "dealer";

const SOURCE_MENTION_RE = /car\s?vertical\p{L}*|auto\s?dna\p{L}*|carfax\p{L}*|\bCSDD\p{L}*|dīler\p{L}*/giu;

/** Nosaukums, ko drīkst ielikt tekstā avota vietā (nelokāmi zīmoli). Dīleri neaizvieto (locījumi). */
const SOURCE_DISPLAY: Partial<Record<SourceKey, string>> = {
  carvertical: "carVertical",
  autodna: "AutoDNA",
  carfax: "CARFAX",
  csdd: "CSDD",
};

export function mileageSourceKey(label: string): SourceKey | null {
  const t = (label ?? "").toLowerCase();
  if (/car\s?vertical/.test(t)) return "carvertical";
  if (/auto\s?dna/.test(t)) return "autodna";
  if (/carfax/.test(t)) return "carfax";
  if (/csdd/.test(t)) return "csdd";
  if (/dīler|diler|dealer/.test(t)) return "dealer";
  return null;
}

const MONTHS_LOC = ["janvārī", "februārī", "martā", "aprīlī", "maijā", "jūnijā", "jūlijā", "augustā", "septembrī", "oktobrī", "novembrī", "decembrī"];
const MONTH_STEMS = ["janvār", "februār", "mart", "aprīl", "maij", "jūnij", "jūlij", "august", "septembr", "oktobr", "novembr", "decembr"];

type ParsedDate = { year: number; month: number; day: number | null };
type DateHit = ParsedDate & { index: number; length: number; style: "lv" | "dmy" | "my" };

function monthFromWord(w: string): number | null {
  const lw = w.toLowerCase();
  const i = MONTH_STEMS.findIndex((s) => lw.startsWith(s));
  return i >= 0 ? i + 1 : null;
}

const LV_DATE_RE = /(\d{4})\.\s*gad\p{L}*\s+(?:(\d{1,2})\.\s*)?(\p{L}+)/gu;
const DMY_RE = /(?<![\d.])(\d{1,2})\.(\d{1,2})\.(\d{4})(?![\d])/g;
const MY_RE = /(?<![\d.])(\d{1,2})\.(\d{4})(?![\d])/g;

function findDates(text: string): DateHit[] {
  const out: DateHit[] = [];
  const taken: Array<[number, number]> = [];
  const overlaps = (a: number, b: number) => taken.some(([x, y]) => a < y && b > x);
  for (const m of text.matchAll(LV_DATE_RE)) {
    const month = monthFromWord(m[3]!);
    if (!month) continue;
    const idx = m.index ?? 0;
    out.push({ year: Number(m[1]), month, day: m[2] ? Number(m[2]) : null, index: idx, length: m[0].length, style: "lv" });
    taken.push([idx, idx + m[0].length]);
  }
  for (const m of text.matchAll(DMY_RE)) {
    const idx = m.index ?? 0;
    if (overlaps(idx, idx + m[0].length)) continue;
    out.push({ year: Number(m[3]), month: Number(m[2]), day: Number(m[1]), index: idx, length: m[0].length, style: "dmy" });
    taken.push([idx, idx + m[0].length]);
  }
  for (const m of text.matchAll(MY_RE)) {
    const idx = m.index ?? 0;
    if (overlaps(idx, idx + m[0].length)) continue;
    const month = Number(m[1]);
    if (month < 1 || month > 12) continue;
    out.push({ year: Number(m[2]), month, day: null, index: idx, length: m[0].length, style: "my" });
  }
  return out.sort((a, b) => a.index - b.index);
}

function parseReadingDate(r: MileageSourceReading): ParsedDate | null {
  const t = r.date.trim();
  const dmy = /^(\d{1,2})[./](\d{1,2})[./](\d{4})/.exec(t);
  if (dmy) {
    const monthOnly = r.datePrecision === "month";
    return { year: Number(dmy[3]), month: Number(dmy[2]), day: monthOnly ? null : Number(dmy[1]) };
  }
  const my = /^(\d{1,2})[./](\d{4})$/.exec(t);
  if (my) return { year: Number(my[2]), month: Number(my[1]), day: null };
  const iso = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(t);
  if (iso) {
    const day = iso[3] && r.datePrecision !== "month" ? Number(iso[3]) : null;
    return { year: Number(iso[1]), month: Number(iso[2]), day };
  }
  return null;
}

/** Teksta datums atbilst rādījumam: tas pats mēnesis; ja abos ir diena - tā pati diena. */
function dateMatches(text: ParsedDate, reading: ParsedDate): boolean {
  if (text.year !== reading.year || text.month !== reading.month) return false;
  if (text.day == null) return true;
  return reading.day == null ? false : reading.day === text.day;
}

function formatLike(hit: DateHit, d: ParsedDate): string {
  const mm = String(d.month).padStart(2, "0");
  if (hit.style === "lv") {
    return d.day != null ? `${d.year}. gada ${d.day}. ${MONTHS_LOC[d.month - 1]}` : `${d.year}. gada ${MONTHS_LOC[d.month - 1]}`;
  }
  return d.day != null ? `${String(d.day).padStart(2, "0")}.${mm}.${d.year}` : `${mm}.${d.year}`;
}

const KM_RE = /(?<![\d.,])(\d{1,3}(?:[   ]\d{3})+|\d{4,7})(?=\s*km\b)/g;

function findKms(text: string): number[] {
  return [...text.matchAll(KM_RE)].map((m) => Number(m[1]!.replace(/\D/g, ""))).filter((n) => n >= 1000);
}

/** Teikumu robežas: punkts/!/? + atstarpe + lielais burts (ne «2025. gada»), vai rindas beigas. */
function sentenceSpans(text: string): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  let start = 0;
  const re = /(?<!\d)[.!?](?=\s+[A-ZĀČĒĢĪĶĻŅŠŪŽ„«"])|\n|<\/(?:p|li|div)>|<br\s*\/?>/g;
  for (const m of text.matchAll(re)) {
    const end = (m.index ?? 0) + m[0].length;
    spans.push([start, end]);
    start = end;
  }
  if (start < text.length) spans.push([start, text.length]);
  return spans;
}

type Edit = { index: number; length: number; replacement: string };

export type MileageSourceDateFix = { before: string; after: string };

/**
 * Izlabo avota ↔ datuma ↔ km pārus nobraukuma tekstā pret faktu lapas rādījumiem.
 * Atgriež izlaboto tekstu un labojumu sarakstu (žurnālam).
 */
export function fixMileageSourceDateMismatches(
  text: string,
  readings: readonly MileageSourceReading[],
): { text: string; fixes: MileageSourceDateFix[] } {
  if (!text || readings.length === 0) return { text, fixes: [] };
  const parsed = readings
    .map((r) => ({ r, key: mileageSourceKey(r.source), d: parseReadingDate(r) }))
    .filter((x): x is { r: MileageSourceReading; key: SourceKey; d: ParsedDate } => x.key != null && x.d != null);
  if (parsed.length === 0) return { text, fixes: [] };

  const edits: Edit[] = [];
  for (const [sStart, sEnd] of sentenceSpans(text)) {
    const sentence = text.slice(sStart, sEnd);
    const mentions = [...sentence.matchAll(SOURCE_MENTION_RE)];
    if (mentions.length === 0) continue;
    for (let i = 0; i < mentions.length; i++) {
      const m = mentions[i]!;
      const key = mileageSourceKey(m[0]);
      if (!key) continue;
      // Posms: viens avots teikumā -> viss teikums; vairāki -> no šī nosaukuma līdz nākamajam.
      const wStart = mentions.length === 1 ? 0 : (m.index ?? 0);
      const wEnd = mentions.length === 1 ? sentence.length : (mentions[i + 1]?.index ?? sentence.length);
      const window = sentence.slice(wStart, wEnd);
      const kms = [...new Set(findKms(window))];
      const dates = findDates(window);
      if (kms.length !== 1 || dates.length !== 1) continue;
      const km = kms[0]!;
      const hit = dates[0]!;
      const own = parsed.filter((p) => p.key === key && p.r.km === km);
      if (own.some((p) => dateMatches(hit, p.d))) continue;
      if (own.length === 1) {
        const replacement = formatLike(hit, own[0]!.d);
        const original = window.slice(hit.index, hit.index + hit.length);
        if (replacement !== original) {
          edits.push({ index: sStart + wStart + hit.index, length: hit.length, replacement });
        }
        continue;
      }
      if (own.length > 0) continue;
      // Avotam šī km nav: ja km + datums ir tieši vienam citam avotam ar nelokāmu nosaukumu - nomaina nosaukumu.
      const others = [...new Set(parsed.filter((p) => p.key !== key && p.r.km === km && dateMatches(hit, p.d)).map((p) => p.key))];
      const display = others.length === 1 ? SOURCE_DISPLAY[others[0]!] : undefined;
      // Tikai nelokāms zīmola nosaukums (ne «dīlera», ne «CSDD datos» locījumi pašā vārdā).
      if (display && /^(?:car\s?vertical|auto\s?dna|carfax|csdd)$/i.test(m[0])) {
        edits.push({ index: sStart + (m.index ?? 0), length: m[0].length, replacement: display });
      }
    }
  }
  if (edits.length === 0) return { text, fixes: [] };
  edits.sort((a, b) => b.index - a.index);
  let out = text;
  const fixes: MileageSourceDateFix[] = [];
  let lastIndex = Number.POSITIVE_INFINITY;
  for (const e of edits) {
    if (e.index + e.length > lastIndex) continue;
    fixes.push({ before: out.slice(e.index, e.index + e.length), after: e.replacement });
    out = out.slice(0, e.index) + e.replacement + out.slice(e.index + e.length);
    lastIndex = e.index;
  }
  return { text: out, fixes: fixes.reverse() };
}
