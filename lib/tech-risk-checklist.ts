/**
 * Tehnisko risku KONTROLSARAKSTS kodā (Nils 29.12.2026: riski bija «pārāk maigi»).
 *
 * Princips: aprēķins PIRMS AI (dati -> obligāto punktu saraksts promptam) + pārbaude PĒC AI (brīdinājums adminam, nebloķē).
 * Katrs punkts ir fakts no datiem, kuram tekstā OBLIGĀTI jābūt:
 *  a) gāzu sadales piedziņa (siksna / ķēde), un otrā siksna / ķēde, ja KB to zina;
 *  b) manuālā vai divsajūgu kārba un nobraukums >= 120 000 km -> divmasu spararats / sajūgs;
 *  c) faktiskie eļļas maiņu intervāli >= 25 000 km vai >= 24 mēn. -> garie intervāli ar skaitļiem
 *     (ražotāja intervāla pārsnieguma piebilde «Tas nenozīmē, ka maiņa nav veikta» ir atsevišķs likums - šeit netiek aiztikta);
 *  d) dīzelis un nobraukums >= 150 000 km -> DPF un EGR.
 *
 * Tīrs fails (bez KB / node:fs): KB un sadales tabulas faktus sagatavo `tech-risk-checklist-facts.ts`.
 */

export const CHECKLIST_GEARBOX_KM = 120_000;
export const CHECKLIST_DIESEL_KM = 150_000;
export const CHECKLIST_OIL_KM = 25_000;
export const CHECKLIST_OIL_MONTHS = 24;

export type ChecklistDrive = "belt" | "chain" | "gears";
export type ChecklistGearbox = "manual" | "dct" | "torque_converter" | "automatic" | "unknown";

export type TechRiskChecklistInput = {
  /** Dzinēja kods (tikai teksta paziņojumam). */
  engineCode?: string | null;
  /** Gāzu sadales piedziņa no verificētas tabulas vai KB; null - nezināma. */
  timingDrive?: ChecklistDrive | null;
  /** Otrā siksna / ķēde (piem. eļļas sūkņa siksna) no KB; confirmed=false - KB to atzīmē kā neapstiprinātu. */
  secondaryDrive?: { label: string; confirmed: boolean } | null;
  gearbox?: ChecklistGearbox | null;
  /** Dīzeļdzinējs: true / false / null (nezināms). */
  diesel?: boolean | null;
  latestKm?: number | null;
  /** Faktiskie intervāli starp eļļas maiņām (km un/vai mēneši). */
  oilIntervals?: readonly { km?: number | null; months?: number | null }[] | null;
};

export type ChecklistItemId = "timing_drive" | "secondary_drive" | "dual_mass_flywheel" | "long_oil_intervals" | "diesel_dpf_egr";

export type TechRiskChecklistItem = {
  id: ChecklistItemId;
  /** Rinda AI promptam (obligāts fakts). */
  promptLv: string;
  /** Brīdinājums adminam, ja tekstā punkta nav. */
  warningLv: string;
  /** Teikuma detektors: punkts ir tekstā, ja kāds teikums atbilst (vai visi `all`). */
  detect: (text: string) => boolean;
};

const SPLIT_RE = /\n+|(?<=[.!?])\s+(?=[\p{Lu}„"«(\d])/u;
const sentences = (t: string): string[] => (t ?? "").split(SPLIT_RE).map((s) => s.trim()).filter(Boolean);
const anySentence = (t: string, re: RegExp) => sentences(t).some((s) => re.test(s));

const BELT_RE = /zobsiksn\p{L}*|sadales\s+siksn\p{L}*|(?<![\p{L}])timing\s+belt|(?<![\p{L}])siksn(?:a|as|u|ai|ām|ās)(?![\p{L}])/iu;
const CHAIN_RE = /sadales\s+ķēd\p{L}*|ķēdes?\s+(?:piedziņ|nodil|stiep|nolietoj)\p{L}*|timing\s+chain|(?<![\p{L}])ķēd(?:e|es|i|ēm|u)(?![\p{L}])/iu;
const GEARS_RE = /sadales\s+piedziņ\p{L}*/iu;
const SECONDARY_RE =
  /eļļas\s+sūkņ\p{L}*[^.!?]{0,80}(?:siksn|ķēd)\p{L}*|(?:siksn|ķēd)\p{L}*[^.!?]{0,80}eļļas\s+sūkņ\p{L}*|(?:siksn|ķēd)\p{L}*[^.!?]{0,60}(?:darbojas\s+eļļā|eļļas\s+vann)\p{L}*|oil\s+pump\s+(?:belt|chain)|otr[āa]\s+(?:zob)?(?:siksn|ķēd)\p{L}*/iu;
const FLYWHEEL_RE = /divmasu|spararat\p{L}*|(?<![\p{L}])sajūg\p{L}*|dual[-\s]?mass|flywheel/iu;
const DPF_RE = /(?<![\p{L}])DPF(?![\p{L}])|daļiņu\s+filtr\p{L}*|sodrēj\p{L}*\s+filtr\p{L}*/iu;
const EGR_RE = /(?<![\p{L}])EGR(?![\p{L}])|izplūdes\s+gāzu\s+recirkulāc\p{L}*/iu;

function maxOr(vals: readonly (number | null | undefined)[]): number | null {
  const v = vals.filter((x): x is number => typeof x === "number" && Number.isFinite(x) && x > 0);
  return v.length > 0 ? Math.max(...v) : null;
}
const groupKm = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

/** km skaitļi tekstā («34 348 km», «30000 km», «30 tūkst. km») kā skaitļi. */
export function kmFiguresIn(text: string): number[] {
  const out: number[] = [];
  for (const m of (text ?? "").matchAll(/(\d{1,3}(?:[   .]\d{3})+|\d{4,6})(?:\s*(?:-|–|līdz)\s*\d[\d  ]*)?\s*km/giu)) {
    const n = Number(m[1]!.replace(/\D/g, ""));
    if (Number.isFinite(n)) out.push(n);
  }
  for (const m of (text ?? "").matchAll(/(\d{2,3})\s*tūkst\.?\s*km/giu)) out.push(Number(m[1]) * 1000);
  return out;
}

/** Eļļas teikums ar intervāla skaitli >= 25 000 km vai >= 24 mēn. («garie intervāli ar skaitļiem»). */
function mentionsLongOilIntervalsWithNumbers(text: string): boolean {
  return sentences(text).some((s) => {
    if (!/eļļ\p{L}*/iu.test(s) || !/interv\p{L}*|starp\s+(?:eļļas\s+)?maiņ\p{L}*|ik\s+(?:pēc|pa)/iu.test(s)) return false;
    if (kmFiguresIn(s).some((n) => n >= CHECKLIST_OIL_KM)) return true;
    const months = /(\d{1,3})\s*mēn/iu.exec(s)?.[1];
    const years = /(\d{1,2})\s*(?:gad|g\.)/iu.exec(s)?.[1];
    return (months != null && Number(months) >= CHECKLIST_OIL_MONTHS) || (years != null && Number(years) >= 2);
  });
}

/** Kontrolsaraksts no datiem; tukšs, ja neviens nosacījums nav izpildīts. */
export function buildTechRiskChecklist(input: TechRiskChecklistInput): TechRiskChecklistItem[] {
  const items: TechRiskChecklistItem[] = [];
  const code = (input.engineCode ?? "").trim();
  const km = input.latestKm != null && Number.isFinite(input.latestKm) ? input.latestKm : null;

  const drive = input.timingDrive ?? null;
  if (drive === "belt" || drive === "chain") {
    const lv = drive === "belt" ? "zobsiksna" : "sadales ķēde";
    items.push({
      id: "timing_drive",
      promptLv: `Gāzu sadales piedziņa${code ? ` (${code})` : ""}: ${lv}. Tekstā OBLIGĀTI jābūt gāzu sadales piedziņai (${lv}) ar tās stāvokļa/maiņas pārbaudi.`,
      warningLv: `Dzinējam${code ? ` ${code}` : ""} ir ${lv}, bet risku tekstā gāzu sadales piedziņa nav minēta.`,
      detect: (t) => anySentence(t, drive === "belt" ? BELT_RE : CHAIN_RE) || anySentence(t, GEARS_RE),
    });
  }
  if (input.secondaryDrive && (drive === "belt" || drive === "chain")) {
    const sec = input.secondaryDrive;
    items.push({
      id: "secondary_drive",
      promptLv: `Otrā piedziņa: ${sec.label}. ${sec.confirmed ? "Tekstā OBLIGĀTI." : "Zināšanu bāzē atzīmēta kā NEAPSTIPRINĀTA - tekstā OBLIGĀTI, bet formulē piesardzīgi («iespējams», «jāpārbauda»), bez apgalvojuma par konkrēto dzinēju."}`,
      warningLv: `Zināšanu bāzē dzinējam ir otrā piedziņa (${sec.label}), bet risku tekstā tā nav minēta.`,
      detect: (t) => anySentence(t, SECONDARY_RE),
    });
  }

  const gb = input.gearbox ?? "unknown";
  if ((gb === "manual" || gb === "dct") && km != null && km >= CHECKLIST_GEARBOX_KM) {
    items.push({
      id: "dual_mass_flywheel",
      promptLv: `Kārba ${gb === "manual" ? "manuālā" : "divsajūgu (DSG u.tml.)"}, nobraukums ${groupKm(km)} km (>= ${groupKm(CHECKLIST_GEARBOX_KM)} km): tekstā OBLIGĀTI divmasu spararats un sajūgs (nolietojuma risks).`,
      warningLv: `Kārba ir ${gb === "manual" ? "manuālā" : "divsajūgu"} un nobraukums ${groupKm(km)} km, bet risku tekstā nav divmasu spararata / sajūga.`,
      detect: (t) => anySentence(t, FLYWHEEL_RE),
    });
  }

  const kmSteps = (input.oilIntervals ?? []).map((i) => i.km);
  const monthSteps = (input.oilIntervals ?? []).map((i) => i.months);
  const maxKm = maxOr(kmSteps);
  const maxMonths = maxOr(monthSteps);
  const longKm = maxKm != null && maxKm >= CHECKLIST_OIL_KM;
  const longMonths = maxMonths != null && maxMonths >= CHECKLIST_OIL_MONTHS;
  if (longKm || longMonths) {
    const figures = [longKm ? `līdz ${groupKm(maxKm!)} km` : "", longMonths ? `līdz ${maxMonths} mēn.` : ""].filter(Boolean).join(" / ");
    items.push({
      id: "long_oil_intervals",
      promptLv: `Faktiskie intervāli starp eļļas maiņām ${figures} (slieksnis ${groupKm(CHECKLIST_OIL_KM)} km vai ${CHECKLIST_OIL_MONTHS} mēn.): tekstā OBLIGĀTI jāpiemin garie intervāli ar šiem skaitļiem kā riska pastiprinātājs. Ja pārsniegts ražotāja intervāls - obligāta piebilde «Tas nenozīmē, ka eļļas maiņa nav veikta …» (spēkā esošais likums, nemainīt).`,
      warningLv: `Faktiskie eļļas maiņu intervāli ir ${figures}, bet risku tekstā garie intervāli nav minēti ar skaitļiem.`,
      detect: mentionsLongOilIntervalsWithNumbers,
    });
  }

  if (input.diesel === true && km != null && km >= CHECKLIST_DIESEL_KM) {
    items.push({
      id: "diesel_dpf_egr",
      promptLv: `Dīzelis, nobraukums ${groupKm(km)} km (>= ${groupKm(CHECKLIST_DIESEL_KM)} km): tekstā OBLIGĀTI DPF (sodrēju filtrs) un EGR vārsts / dzesētājs.`,
      warningLv: `Dīzeļdzinējs ar ${groupKm(km)} km, bet risku tekstā nav gan DPF, gan EGR.`,
      detect: (t) => DPF_RE.test(t) && EGR_RE.test(t),
    });
  }
  return items;
}

/** Bloks AI promptam (tukšs, ja nav punktu). */
export function techRiskChecklistPromptBlock(items: readonly TechRiskChecklistItem[]): string {
  if (items.length === 0) return "";
  return [
    "OBLIGĀTAIS RISKU KONTROLSARAKSTS (kods aprēķinājis no datiem; katram punktam jābūt risku tekstā, faktus nemaini):",
    ...items.map((i) => `- ${i.promptLv}`),
  ].join("\n");
}

export type ChecklistIssue = { id: ChecklistItemId; message: string };

/** Pēc AI: punkti, kuru tekstā nav. Tikai brīdinājums (nebloķē). */
export function lintTechRiskChecklist(text: string, items: readonly TechRiskChecklistItem[]): ChecklistIssue[] {
  if (!(text ?? "").trim()) return [];
  return items.filter((i) => !i.detect(text)).map((i) => ({ id: i.id, message: i.warningLv }));
}
