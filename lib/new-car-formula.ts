/**
 * Praktiski jauns auto (Nils 08.12) kā formula: līdz 24 mēnešiem UN zem 30 000 km (22.12.2026).
 *
 * Pirms AI - rinda SITUĀCIJAS KARTĒ; pēc AI un pirms PDF - apskatē un kopsavilkumā akcents ir krāsas mērījums un
 * virsbūve, nevis dzinēja / kārbas nolietojums un testa brauciens. Bez zināma nobraukuma formula neapgalvo neko.
 *
 * Tīrs fails (klients + serveris).
 */
import { lawSentencesOf } from "@/lib/law-text-guards";

export const NEW_CAR_MAX_MONTHS = 24;
export const NEW_CAR_MAX_KM = 30_000;

export function isPracticallyNewCar(input: { ageMonths: number | null; km: number | null }): boolean {
  return input.ageMonths != null && input.km != null && input.ageMonths <= NEW_CAR_MAX_MONTHS && input.km < NEW_CAR_MAX_KM;
}

export const NEW_CAR_MAP_LINE =
  "PRAKTISKI JAUNS AUTO: JĀ - akcents virsbūve ar krāsas biezuma mērītāju un vēsture; dzinēja / kārbas nolietojumu, tipiskās problēmas un testa braucienu neizvirzi";

const POWERTRAIN_RE =
  /(?<!\p{L})(?:dzinēj|motor(?!stund)|ātrumkārb|pārnesumkārb|kārb|turb|sajūg|zobsiksn|ķēd|spararat|DPF|EGR|iesmidz|inžektor|kompresij)\p{L}*/iu;
/** Virsbūves daļas ar mehānikas vārdu nosaukumā. */
const BODY_PART_RE = /(?:motora|dzinēja)\s+(?:pārseg|vāk)\p{L}*|motorpārseg\p{L}*/giu;
const FOCUS_RE =
  /jāpārbaud\p{L}*|pārbaudīt|jāklaus\p{L}*|klausīties|jāvērtē|novērtēt|nolietoj\p{L}*|nodil\p{L}*|raksturīg\p{L}*|tipisk\p{L}*|jānomain\p{L}*|nomaiņ\p{L}*/iu;
const TEST_DRIVE_RE = /testa\s+brauc\p{L}*|izmēģinājuma\s+brauc\p{L}*/iu;
/** Teikums balstās uz konkrētu ierakstu vai kampaņu, ne vispārīgu nolietojumu. */
const DATA_BASED_RE = /(?:19|20)\d{2}|atsaukum\p{L}*|kampaņ\p{L}*|garantij\p{L}*|negadījum\p{L}*|bojājum\p{L}*|kļūd\p{L}*\s+kod/iu;

/** Teikumi, kas praktiski jaunam auto liek akcentu uz mehāniku. */
export function findNewCarPowertrainFocus(text: string): string[] {
  return lawSentencesOf(text).filter((raw) => {
    const s = raw.replace(BODY_PART_RE, " ");
    return !DATA_BASED_RE.test(s) && (TEST_DRIVE_RE.test(s) || (POWERTRAIN_RE.test(s) && FOCUS_RE.test(s)));
  });
}
