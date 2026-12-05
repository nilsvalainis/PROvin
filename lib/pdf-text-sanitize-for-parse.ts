/**
 * PDF teksta slāņa tīrīšana pirms Plan A regex / rindu parsētājiem.
 * NEizmanto normalizePdfExtractedText digit-space collapse - tas bojā "2024-03-25 281,218".
 */
import { ODOMETER_NUMBER_SOURCE } from "@/lib/odometer-parse";

const LETTER_THEN_KM_RE = new RegExp(
  `([A-Za-z])(${ODOMETER_NUMBER_SOURCE})(?!\\d)(\\s*km\\b)`,
  "gi",
);
const NUMBER_THEN_VISIT_RE = new RegExp(
  `(${ODOMETER_NUMBER_SOURCE})(?!\\d)(Service\\s*Visit)`,
  "gi",
);

export function sanitizePdfTextForParsing(raw: string): string {
  LETTER_THEN_KM_RE.lastIndex = 0;
  NUMBER_THEN_VISIT_RE.lastIndex = 0;
  let t = raw.replace(/\u00a0/g, " ");
  t = t.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  t = t.replace(/\|/g, " ");
  t = t.replace(/\t+/g, " ");
  t = t.replace(/[•·▪◦]/g, " ");
  t = t.replace(/km([A-Za-z])/gi, "km $1");
  t = t.replace(LETTER_THEN_KM_RE, "$1 $2$3");
  t = t.replace(/(\d)(Service\s*Visit)/gi, "$1 $2");
  t = t.replace(/(Service\s*Visit)(\d)/gi, "$1 $2");
  t = t.replace(NUMBER_THEN_VISIT_RE, "$1 $2");
  t = t.replace(/ {2,}/g, " ");
  t = t.replace(/\n{3,}/g, "\n\n");
  return t;
}
