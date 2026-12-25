/**
 * CSDD izplūdes mērījumi - katram SAVAS apskates datums (Nils 23.12.2026, BMW 530d).
 *
 * Cēlonis: `opacityCoefficient` / `particulateMatter` ir viens lauks bez datuma. Pēdējā apskatē (2026) mērīja tikai
 * daļiņas, tāpēc ielase dūmainību 0,19 paņēma no iepriekšējās (2025) un AI to pierakstīja 2026. gada apskatei.
 *
 * Tīrs fails.
 */
import { formatParticleNumber, resolveInspectionEmissions, splitSmokeAndParticleNumber } from "@/lib/csdd-extended-parse";
import { PARTICULATE_PTI_LIMIT_CM3, parseParticulateMatterNumber } from "@/lib/csdd-ui-flags";

type InspectionLike = {
  date?: string;
  inspectionDateText?: string;
  smokeCoefficient?: string;
  particleNumber?: string;
  defects?: readonly { code: string }[];
};

export type CsddEmissionsForm = {
  opacityCoefficient?: string;
  particulateMatter?: string;
  prevInspectionDate?: string;
  prevInspectionBlock?: InspectionLike | null;
  technicalInspectionHistory?: readonly InspectionLike[];
};

export type CsddDatedEmission = {
  /** DD.MM.YYYY; «» - datums nav zināms. */
  date: string;
  smoke: string;
  particles: string;
  /** Kods 8.2.2.3 - cieto daļiņu koncentrācija pārsniedz pieļaujamo. */
  particleDefect: boolean;
};

function lvDate(raw: string | undefined): string {
  const t = (raw ?? "").trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (iso) return `${iso[3]}.${iso[2]}.${iso[1]}`;
  return /\d{2}\.\d{2}\.\d{4}/.exec(t)?.[0] ?? "";
}

function dateKey(d: string): number {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(d);
  return m ? Number(`${m[3]}${m[2]}${m[1]}`) : 0;
}

const num = (v: string) => v.replace(/[^\d.,]/g, "").replace(",", ".");

/** Pēdējās apskates datums (DD.MM.YYYY). */
export function lastCsddInspectionDate(form: CsddEmissionsForm): string {
  const dates = [
    lvDate(form.prevInspectionDate),
    lvDate(form.prevInspectionBlock?.inspectionDateText),
    ...(form.technicalInspectionHistory ?? []).map((r) => lvDate(r.date)),
  ].filter(Boolean);
  return dates.sort((a, b) => dateKey(b) - dateKey(a))[0] ?? "";
}

/**
 * Mērījumi pa apskatēm, jaunākā pirmā. Vērtību bez datuma (augšējais lauks) pieraksta pēdējai apskatei tikai tad, ja
 * tā NAV kādas agrākas apskates vērtība (tad tā jau ir savā rindā).
 */
export function csddEmissionsByInspection(form: CsddEmissionsForm): CsddDatedEmission[] {
  const byDate = new Map<string, CsddDatedEmission>();
  const add = (date: string, row: InspectionLike) => {
    const e = resolveInspectionEmissions(row);
    const cur = byDate.get(date) ?? { date, smoke: "", particles: "", particleDefect: false };
    cur.smoke ||= e.smokeCoefficient;
    cur.particles ||= e.particleNumber;
    cur.particleDefect ||= (row.defects ?? []).some((d) => /^8\.2\.2\.3\b/.test(d.code.trim()));
    byDate.set(date, cur);
  };
  for (const r of form.technicalInspectionHistory ?? []) add(lvDate(r.date), r);
  const last = lastCsddInspectionDate(form);
  if (form.prevInspectionBlock) add(lvDate(form.prevInspectionBlock.inspectionDateText) || last, form.prevInspectionBlock);

  const top = splitSmokeAndParticleNumber(form.opacityCoefficient, form.particulateMatter);
  const rows = [...byDate.values()];
  const elsewhere = (key: "smoke" | "particles", v: string) => rows.some((r) => r.date !== last && r[key] && num(r[key]) === num(v));
  const lastRow = byDate.get(last) ?? { date: last, smoke: "", particles: "", particleDefect: false };
  if (top.smokeCoefficient && !lastRow.smoke && !elsewhere("smoke", top.smokeCoefficient)) lastRow.smoke = top.smokeCoefficient;
  if (top.particleNumber && !lastRow.particles && !elsewhere("particles", top.particleNumber)) lastRow.particles = top.particleNumber;
  byDate.set(last, lastRow);

  return [...byDate.values()].filter((r) => r.smoke || r.particles).sort((a, b) => dateKey(b.date) - dateKey(a.date));
}

export type DatedTopEmission = { value: string; date: string; /** Mērīts pēdējā apskatē. */ isLast: boolean };

/** Augšējo (bezdatuma) lauku vērtības ar ĪSTO apskates datumu - PDF tabulai un AI tekstam. */
export function datedTopEmissions(form: CsddEmissionsForm): { smoke: DatedTopEmission | null; particles: DatedTopEmission | null } {
  const last = lastCsddInspectionDate(form);
  const rows = csddEmissionsByInspection(form);
  const top = splitSmokeAndParticleNumber(form.opacityCoefficient, form.particulateMatter);
  const pick = (key: "smoke" | "particles", value: string): DatedTopEmission | null => {
    if (!value) return null;
    const row = rows.find((r) => r[key] && num(r[key]) === num(value));
    const date = row?.date ?? last;
    return { value, date, isLast: date === last };
  };
  return { smoke: pick("smoke", top.smokeCoefficient), particles: pick("particles", top.particleNumber) };
}

function describe(e: CsddDatedEmission): string {
  const parts: string[] = [];
  if (e.smoke) parts.push(`dūmainība ${e.smoke.replace(".", ",")} m⁻¹`);
  if (e.particles) {
    const over = (parseParticulateMatterNumber(e.particles) ?? 0) > 5_000_000;
    parts.push(`cietās daļiņas ${over ? "virs mēriekārtas robežas (> 5 000 000 cm⁻³)" : `${formatParticleNumber(e.particles)} cm⁻³`}`);
  }
  return parts.join(", ");
}

export const CSDD_EMISSIONS_FACTS_TITLE =
  "Izplūdes mērījumi pa apskatēm (katrs pieder TIKAI savam datumam; ja apskatē mērījuma nav, vērtību no citas apskates nepārnes):";

export function csddEmissionFactLines(form: CsddEmissionsForm): string[] {
  return csddEmissionsByInspection(form)
    .slice(0, 6)
    .map((e) => `- ${e.date || "datums nav zināms"}: ${describe(e)}`);
}

// -------------------------------------------------------------------------------------------
// Pēc AI: mērījums pie nepareizas apskates
// -------------------------------------------------------------------------------------------

const SMOKE_VALUE_RE = /dūmainīb\p{L}*[^.!?;\d]{0,40}?(\d{1,2}[.,]\d{1,3})/giu;

export type EmissionDateMismatch = { sentence: string; value: string; date: string; actualDates: string[] };

/** Teikumā tieši VIENS apskates datums un dūmainība, kas pēc datiem ir tikai citai apskatei. */
export function findSmokeDateMismatches(text: string, form: CsddEmissionsForm): EmissionDateMismatch[] {
  const rows = csddEmissionsByInspection(form).filter((r) => r.smoke && r.date);
  if (rows.length === 0) return [];
  const out: EmissionDateMismatch[] = [];
  for (const s of (text ?? "").split(/\n+|(?<=[.!?])\s+(?=\p{Lu})/u)) {
    const dates = [...new Set(s.match(/\d{2}\.\d{2}\.\d{4}/g) ?? [])];
    if (dates.length !== 1) continue;
    for (const m of s.matchAll(SMOKE_VALUE_RE)) {
      const actualDates = rows.filter((r) => Number(num(r.smoke)) === Number(num(m[1]!))).map((r) => r.date);
      if (actualDates.length > 0 && !actualDates.includes(dates[0]!)) {
        out.push({ sentence: s.trim(), value: m[1]!, date: dates[0]!, actualDates });
      }
    }
  }
  return out;
}

/** Izņem nepareizi pierakstīto dūmainību no teikuma («…, dūmainība 0,19 m⁻¹, cieto …»); pārējais teikums paliek. */
export function stripMisdatedSmoke(text: string, form: CsddEmissionsForm, keep = ""): string {
  let out = text;
  for (const m of findSmokeDateMismatches(text, form)) {
    if (keep && keep.includes(m.sentence)) continue;
    const value = m.value.replace(/[.,]/, "[.,]");
    const phrase = new RegExp(
      String.raw`(,)?\s*(?:un\s+)?dūmainīb\p{L}*(?:\s+koeficient\p{L}*)?\s*(?:\([^)]*\)\s*)?(?:ir|bija|-)?\s*${value}(?:\s*m(?:⁻¹|-1|\^-1)|\s*\(m[^)]*\))?`,
      "iu",
    );
    const fixed = m.sentence
      .replace(phrase, "")
      .replace(/,\s*,/g, ",")
      .replace(/\s+([,.;])/g, "$1")
      .replace(/[,;]\s*\.$/, ".");
    if (fixed !== m.sentence) out = out.replace(m.sentence, fixed);
  }
  return out;
}

// -------------------------------------------------------------------------------------------
// Daļiņu filtrs riskos
// -------------------------------------------------------------------------------------------

export type ParticulateRiskFact = { over: CsddDatedEmission; later: CsddDatedEmission | null };

/** Apskate, kurā daļiņas pārsniedza robežu, un jaunākais vēlākais mērījums; nav pārsnieguma - null. */
export function particulateRiskFact(form: CsddEmissionsForm): ParticulateRiskFact | null {
  const rows = csddEmissionsByInspection(form).filter((r) => r.particles);
  const isOver = (r: CsddDatedEmission) => r.particleDefect || (parseParticulateMatterNumber(r.particles) ?? 0) > PARTICULATE_PTI_LIMIT_CM3;
  const idx = rows.findIndex(isOver);
  if (idx < 0 || !rows[idx]!.date) return null;
  return { over: rows[idx]!, later: idx > 0 && rows[0]!.date ? rows[0]! : null };
}

export const PARTICULATE_RISK_HEADING = "Daļiņu filtrs";

export function particulateRiskTextLv(f: ParticulateRiskFact): string {
  const n = parseParticulateMatterNumber(f.over.particles) ?? 0;
  const over =
    n > 5_000_000
      ? "pārsniedza mēriekārtas robežu (5 000 000 cm⁻³)"
      : `bija ${formatParticleNumber(f.over.particles)} cm⁻³, kas pārsniedz pieļaujamo`;
  if (!f.later) {
    return `${f.over.date} apskatē izplūdes cieto daļiņu koncentrācija ${over}. Tas parasti liecina par bojātu, nolietotu vai nepilnīgi strādājošu daļiņu filtru, un tā atjaunošana ir dārga.`;
  }
  const later = `bet ${f.later.date} bija ${formatParticleNumber(f.later.particles)} cm⁻³`;
  const drop = n >= 4 * (parseParticulateMatterNumber(f.later.particles) ?? n);
  return `${f.over.date} apskatē izplūdes cieto daļiņu koncentrācija ${over}, ${later}. ${
    drop
      ? "Tik liela atšķirība parasti nozīmē, ka starp apskatēm izplūdes sistēmā veikti darbi, tāpēc jānoskaidro, kas tieši darīts."
      : "Šāds rādītājs norāda uz daļiņu filtra nolietojumu."
  } Šajā nobraukuma posmā filtrs var būt ievērojami nolietots.`;
}

const PARTICULATE_TOPIC_RE = /daļiņu\s+filtr|(?<!\p{L})DPF(?!\p{L})|ciet\p{L}*\s+daļiņ/iu;
const FIXED_TAIL_RE = /^(?:bojājumu\s+tehniskās\s+sekas|ražotāja\s+atsaukum|atsaukum)/iu;

/** Pēc AI: ja CSDD fiksēja daļiņu pārsniegumu, bet risku tekstā par to nav ne vārda - sadaļa no koda. */
export function ensureParticulateRiskSection(text: string, form: CsddEmissionsForm): string {
  const f = particulateRiskFact(form);
  if (!f || !text?.trim() || PARTICULATE_TOPIC_RE.test(text)) return text;
  const blocks = text.split(/\n\s*\n/);
  const at = blocks.findIndex((b) => FIXED_TAIL_RE.test(b.trim().replace(/^[#*\s]+/, "")));
  blocks.splice(at < 0 ? blocks.length : at, 0, `${PARTICULATE_RISK_HEADING}\n${particulateRiskTextLv(f)}`);
  return blocks.join("\n\n");
}

/** Pirms PDF: pārsniegums ir datos, bet risku laukā nav. */
export function missesParticulateRisk(riskText: string, form: CsddEmissionsForm): boolean {
  return Boolean(riskText.trim()) && particulateRiskFact(form) != null && !PARTICULATE_TOPIC_RE.test(riskText);
}
