/**
 * LIKUMS «DPF pie ārvalsts apskates» (Nils 29.12.2026): dīzeļauto ar sodrēju filtru (DPF), pirmoreiz reģistrēts 2013. gadā
 * vai vēlāk, kuram pēdējā apskate Latvijā ir atzīta ārvalstī izsniegta atļauja (CSDD «Atļauja piedalīties ceļu satiksmē
 * bez kontroles veikšanas, ja derīga ārvalstī izsniegtā atļauja …») - Latvijā atgāzu cieto daļiņu mērījums apskatē nav
 * veikts, tāpēc risku sadaļā OBLIGĀTI jābūt DPF diagnostikai ar daļiņu skaita mērījumu pirms iegādes.
 *
 * Princips: aprēķins PIRMS AI (faktu rinda promptam) + teksta ielikšana PĒC AI (kods) + brīdinājums pirms PDF (lints).
 * Nosacījums tiek vērtēts tikai no CSDD datiem; trūkstoši dati = «nezināms» (nekas netiek apgalvots).
 *
 * Tīrs fails (klients + serveris).
 */
import { parseDotOrIsoDateToMs } from "@/lib/clean-date-str";
import { isCsddForeignInspectionPermit } from "@/lib/csdd-registry-signals";
import { csddEmissionsByInspection, type CsddEmissionsForm } from "@/lib/csdd-inspection-emissions";
import { formatParticleNumber } from "@/lib/csdd-extended-parse";
import { detectOilNoteLang, type OilNoteLang } from "@/lib/oil-interval-dealer-notes";

/** Pirmā reģistrācija ne agrāk par šo datumu (01.01.2013, ieskaitot). */
export const DPF_LAW_FIRST_REG_FROM_MS = Date.UTC(2013, 0, 1);

export type DpfLawStatus = "applies" | "not_applicable" | "unknown";

export type DpfLawResult = {
  status: DpfLawStatus;
  /** Īss iemesls (latviski) - adminam, žurnālam un faktu rindai. */
  reason: string;
  /** Latvijā izmērītais daļiņu skaits (cm⁻³), ja CSDD datos tāds ir. */
  measuredParticles?: string;
};

export type DpfLawForm = {
  fuelType?: string;
  firstRegistration?: string;
  modelYear?: string;
  opacityCoefficient?: string;
  particulateMatter?: string;
  prevInspectionDate?: string;
  prevInspectionBlock?: {
    inspectionType?: string;
    inspectionDateText?: string;
    smokeCoefficient?: string;
    particleNumber?: string;
    defects?: readonly { code: string }[];
  } | null;
  technicalInspectionHistory?: readonly {
    date?: string;
    inspectionType?: string;
    smokeCoefficient?: string;
    particleNumber?: string;
    defects?: readonly { code: string }[];
  }[];
};

/** Dīzelis arī hibrīdā (dīzelis + elektromotors) - sodrēju filtrs ir. */
const DIESEL_RE = /dīzeļ|dizel|diesel|(?<![\p{L}])TDI(?![\p{L}])/iu;

function isDiesel(fuel: string | undefined): boolean | null {
  const t = (fuel ?? "").trim();
  if (!t) return null;
  return DIESEL_RE.test(t);
}

/** Pirmās reģistrācijas gads pret 01.01.2013: true/false vai null, ja nevar droši pateikt. */
function firstRegAfterCutoff(form: DpfLawForm): boolean | null {
  const ms = parseDotOrIsoDateToMs(form.firstRegistration ?? "");
  if (ms > 0) return ms >= DPF_LAW_FIRST_REG_FROM_MS;
  const y = Number((/\b(19\d{2}|20\d{2})\b/.exec(form.firstRegistration ?? "") ?? [])[1]);
  if (y >= 1980 && y <= 2100) {
    if (y >= 2014) return true;
    if (y <= 2012) return false;
    return null;
  }
  const my = Number.parseInt((form.modelYear ?? "").trim(), 10);
  if (my >= 2014 && my <= 2100) return true;
  if (my >= 1980 && my <= 2012) return false;
  return null;
}

type Insp = { ms: number; type: string };

/** Jaunākā apskate ar zināmu veidu; bez datuma - tikai ja citu nav (iepriekšējās apskates bloks ir jaunākā). */
function latestInspection(form: DpfLawForm): Insp | null {
  const rows: Insp[] = [];
  const prev = form.prevInspectionBlock;
  if (prev && (prev.inspectionType ?? "").trim()) {
    rows.push({ ms: parseDotOrIsoDateToMs(prev.inspectionDateText ?? "") || 0, type: prev.inspectionType!.trim() });
  }
  for (const r of form.technicalInspectionHistory ?? []) {
    if ((r.inspectionType ?? "").trim()) rows.push({ ms: parseDotOrIsoDateToMs(r.date ?? "") || 0, type: r.inspectionType!.trim() });
  }
  if (rows.length === 0) return null;
  // Stabila kārtošana: jaunākais datums pirmais; vienādos (arī bez datuma) paliek ievades secība (bloks pirmais).
  return [...rows].sort((a, b) => b.ms - a.ms)[0] ?? null;
}

/** Deterministisks likuma nosacījums no CSDD datiem. */
export function dpfForeignInspectionLaw(form: DpfLawForm | null | undefined): DpfLawResult {
  if (!form) return { status: "unknown", reason: "CSDD dati nav pieejami." };
  const diesel = isDiesel(form.fuelType);
  if (diesel === null) return { status: "unknown", reason: "degvielas veids nav zināms." };
  if (!diesel) return { status: "not_applicable", reason: "nav dīzeļdzinējs." };
  const after = firstRegAfterCutoff(form);
  if (after === null) return { status: "unknown", reason: "pirmās reģistrācijas datums nav zināms." };
  if (!after) return { status: "not_applicable", reason: "pirmā reģistrācija pirms 01.01.2013." };
  const last = latestInspection(form);
  if (!last) return { status: "unknown", reason: "apskates veids CSDD datos nav zināms." };
  if (!isCsddForeignInspectionPermit(last.type)) return { status: "not_applicable", reason: "pēdējā apskate veikta Latvijā." };
  const measured = csddEmissionsByInspection(form as CsddEmissionsForm).find((r) => r.particles);
  if (measured) {
    return {
      status: "not_applicable",
      reason: `Latvijā daļiņu mērījums ir veikts (${measured.date || "datums nav zināms"}: ${formatParticleNumber(measured.particles)} cm⁻³).`,
      measuredParticles: measured.particles,
    };
  }
  return { status: "applies", reason: "dīzelis, pirmā reģistrācija 01.01.2013 vai vēlāk, pēdējā apskate ir ārvalstī izsniegta atļauja, Latvijā daļiņu mērījuma nav." };
}

// -------------------------------------------------------------------------------------------
// Teksts (LV / EN / RU / DE) - fakti nemainās
// -------------------------------------------------------------------------------------------

export const DPF_LAW_HEADING: Record<OilNoteLang, string> = {
  lv: "Daļiņu filtrs",
  en: "Particulate filter",
  ru: "Сажевый фильтр",
  de: "Partikelfilter",
};

const S1: Record<OilNoteLang, string> = {
  lv: "Šim dīzeļauto ar sodrēju filtru (DPF) Latvijā atgāzu cieto daļiņu mērījums apskatē vēl nav veikts, jo ir atzīta ārvalstī izsniegta apskate.",
  en: "For this diesel car with a particulate filter (DPF), no exhaust particle measurement has been carried out at an inspection in Latvia, because a foreign inspection is recognised.",
  ru: "Для этого дизельного автомобиля с сажевым фильтром (DPF) в Латвии измерение твёрдых частиц в выхлопе при осмотре ещё не проводилось, так как признан осмотр, выданный за рубежом.",
  de: "Bei diesem Dieselfahrzeug mit Partikelfilter (DPF) wurde in Lettland bei der Hauptuntersuchung noch keine Abgasmessung der Partikel durchgeführt, da eine im Ausland ausgestellte Untersuchung anerkannt wird.",
};
const S2: Record<OilNoteLang, string> = {
  lv: "Pirms iegādes jāveic sodrēju filtra (DPF) diagnostika ar atgāzu pārbaudi (cieto daļiņu skaita mērījumu), lai pārliecinātos, ka filtrs ir darba kārtībā, mērījums atbilst Latvijas prasībām un pierāda filtra stāvokli.",
  en: "Before purchase, a particulate filter (DPF) diagnosis with an exhaust check (particle number measurement) should be carried out to make sure the filter is in working order, the measurement meets Latvian requirements and proves the condition of the filter.",
  ru: "Перед покупкой необходимо провести диагностику сажевого фильтра (DPF) с проверкой выхлопа (измерением количества твёрдых частиц), чтобы убедиться, что фильтр исправен, результат соответствует требованиям Латвии и подтверждает состояние фильтра.",
  de: "Vor dem Kauf sollte eine Diagnose des Partikelfilters (DPF) mit Abgasprüfung (Messung der Partikelanzahl) durchgeführt werden, um sicherzustellen, dass der Filter funktioniert, die Messung die lettischen Anforderungen erfüllt und den Zustand des Filters belegt.",
};
const S3: Record<OilNoteLang, string> = {
  lv: "Labā stāvoklī esoša filtra mērījums parasti nepārsniedz 100 000 cieto daļiņu.",
  en: "For a filter in good condition the measurement usually does not exceed 100 000 particles.",
  ru: "У фильтра в хорошем состоянии результат обычно не превышает 100 000 частиц.",
  de: "Bei einem Filter in gutem Zustand liegt die Messung in der Regel nicht über 100 000 Partikeln.",
};

/** Pilns likuma teksts (trīs teikumi) izvēlētajā valodā. */
export function dpfForeignInspectionTextOf(lang: OilNoteLang = "lv"): string {
  return `${S1[lang]} ${S2[lang]} ${S3[lang]}`;
}

/** Visas teikumu formas - kodā aizsargātiem teikumiem un tulkojumu likumiem. */
export const DPF_LAW_SENTENCES = { s1: S1, s2: S2, s3: S3 } as const;

const FILTER_RE = /daļiņu\s+filtr|sodrēj\p{L}*\s+filtr|(?<![\p{L}])DPF(?![\p{L}])|particulate\s+filter|Partikelfilter|сажев\p{L}*\s+фильтр/iu;
const DIAG_RE =
  /diagnostik|atgāz\p{L}*\s+pārbaud|(?:daļiņu|cieto\s+daļiņu)\s+skait\p{L}*[^.]{0,30}mērīj|particle\s+(?:number|count)|exhaust\s+(?:check|test)|diagnos|Partikelanzahl|Abgasprüfung|диагностик|измерен\p{L}*\s+количеств/iu;

/** Tekstā ir teikums, kurā kopā minēts filtrs un tā diagnostika / daļiņu skaita mērījums. */
export function textHasDpfDiagnostics(text: string): boolean {
  return (text ?? "")
    .split(/\n+|(?<=[.!?])\s+/u)
    .some((s) => FILTER_RE.test(s) && DIAG_RE.test(s));
}

const FIXED_TAIL_RE = /^(?:bojājumu\s+tehniskās\s+sekas|ražotāja\s+atsaukum|atsaukum)/iu;

/**
 * Pēc AI: ja likums attiecas, bet DPF diagnostikas tekstā nav - sadaļa no koda (pirms atsaukumu astes). Idempotents:
 * ja AI to jau uzrakstījis (arī citā valodā), nekas netiek pievienots.
 */
export function ensureDpfForeignInspectionRisk(text: string, form: DpfLawForm | null | undefined, lang?: OilNoteLang): string {
  if (!text?.trim() || dpfForeignInspectionLaw(form).status !== "applies" || textHasDpfDiagnostics(text)) return text;
  const l = lang ?? detectOilNoteLang(text);
  const blocks = text.split(/\n\s*\n/);
  const at = blocks.findIndex((b) => FIXED_TAIL_RE.test(b.trim().replace(/^[#*\s]+/, "")));
  blocks.splice(at < 0 ? blocks.length : at, 0, `${DPF_LAW_HEADING[l]}\n${dpfForeignInspectionTextOf(l)}`);
  return blocks.join("\n\n");
}

/** Pirms PDF / pēc AI: likums attiecas, bet risku tekstā DPF diagnostikas nav (teksts netiek mainīts). */
export function missesDpfForeignInspectionDiagnostics(riskText: string, form: DpfLawForm | null | undefined): boolean {
  return Boolean((riskText ?? "").trim()) && dpfForeignInspectionLaw(form).status === "applies" && !textHasDpfDiagnostics(riskText);
}

/** Faktu rinda AI promptam (tikai, ja likums attiecas). */
export function dpfLawFactLine(form: DpfLawForm | null | undefined): string | null {
  const r = dpfForeignInspectionLaw(form);
  if (r.status !== "applies") return null;
  return "- LIKUMS (DPF pie ārvalsts apskates): CSDD datos pēdējā apskate ir ārvalstī izsniegta atļauja, Latvijā cieto daļiņu mērījuma nav, auto ir dīzelis ar sodrēju filtru (reģ. 2013+). Risku sadaļā OBLIGĀTI: pirms iegādes jāveic DPF diagnostika ar atgāzu pārbaudi (cieto daļiņu skaita mērījumu); labā stāvoklī filtrs parasti nepārsniedz 100 000 daļiņu.";
}
