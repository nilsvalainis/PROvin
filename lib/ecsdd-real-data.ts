/**
 * e.csdd teksts ir atbilde par auto tikai tad, ja tajā ir vismaz viens īsts lauks ar vērtību.
 * 23.12.2026: auto, kura CSDD nav, lapā paliek palīgteksts («Lai atrastu šo informāciju, norāda transportlīdzekļa VIN»),
 * un tas nonāca CSDD blokā kā «atrasts». Tā pati loģika relejā: `relay/provin-ecsdd/lib/ecsdd-page.mjs`
 * (`hasTadatiVehicleData`, `isTadatiHelpPage`); saskaņu pārbauda `lib/ecsdd-real-data.test.ts`.
 */
const DATE = String.raw`\d{2}\.\d{2}\.\d{4}`;

/** Etiķetes ar jebkādu teksta vērtību tajā pašā rindā. */
const TEXT_FIELD_RE =
  /^(?:re[gģ]istr[aā]cijas\s+statuss|statuss|marka(?:\s*,?\s*modelis)?|modelis|degvielas\s+veids|kr[aā]sa|p[aā]rbaudes\s+veids)(?:\s*:\s*|\s+)[\p{L}\p{N}*]/iu;
/** Etiķetes ar skaitlisku vērtību. */
const NUMBER_FIELD_RE =
  /^(?:odometra\s+r[aā]d[iī]jums|motora\s+(?:tilpums|maksim[aā]l[aā]\s+jauda)|pilna\s+masa|pa[sš]masa|[iī]pa[sš]nieku\s+skaits)[^\d\n]{0,20}\d/iu;
const DATE_FIELD_RE = new RegExp(
  String.raw`^(?:pirm[aā]s\s+re[gģ]istr[aā]cijas|n[aā]kam[aā]s\s+apskates|iepriek[sš][eē]j[aā]s\s+apskates)\s+datums\s*:?\s*${DATE}`,
  "iu",
);
/** Reģistrācijas numurs / VIN - vērtība ar lielajiem burtiem («Reģistrācijas numurs vai VIN» nav vērtība). */
const PLATE_FIELD_RE = /^[Rr]e[gģ]istr[aā]cijas\s+numurs\s*:?\s*(?=[A-Z0-9-]*\d)[A-Z0-9][A-Z0-9-]{1,8}(?![\p{L}\p{N}])/u;
const VIN_FIELD_RE = /^(?:VIN|[SŠ]asijas\s+numurs)[^\n]{0,20}?(?<![A-Z0-9])[A-HJ-NPR-Z0-9]{17}(?![A-Z0-9])/u;
/** Nobraukuma tabulas rinda: «24.04.2026  499579» vai «192100- 02.10.2026». */
const MILEAGE_ROW_RE = new RegExp(String.raw`^(?:${DATE}\s+\d{2,7}\b|\d{2,7}\s*-\s*${DATE})`);

const HELP_RE = /lai\s+atrastu\s+[sš]o\s+inform[aā]ciju/i;

/** Vai tekstā ir vismaz viens īsts auto lauks (statuss, numurs, marka, odometrs, datums u.c.). */
export function hasEcsddVehicleData(text: string | null | undefined): boolean {
  // Etiķete un vērtība atsevišķās rindās («Odometra rādījums:\n499579»): savieno, ja rinda beidzas ar kolu.
  const lines = String(text ?? "")
    .replace(/:[ \t]*\n[ \t]*(?=\S)/g, ": ")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim());
  return lines.some((l) =>
    [TEXT_FIELD_RE, NUMBER_FIELD_RE, DATE_FIELD_RE, PLATE_FIELD_RE, VIN_FIELD_RE, MILEAGE_ROW_RE].some((re) => re.test(l)),
  );
}

/** e.csdd palīgteksts tukšā rezultātu lapā: auto CSDD nav. */
export function isEcsddHelpText(text: string | null | undefined): boolean {
  return HELP_RE.test(String(text ?? "")) && !hasEcsddVehicleData(text);
}
