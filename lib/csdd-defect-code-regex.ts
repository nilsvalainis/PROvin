/**
 * CSDD defekta koda regex bez ligzdotiem kvantifikatoriem (ReDoS).
 * Ekvivalents `\d+(?:\.\d+)+\.` ar ierobežotu segmentu skaitu.
 */

/** Ciparu daļas punktotā kodā (piem. 5.3.3. = 3 daļas). */
export const CSDD_DOTTED_DEFECT_MAX_PARTS = 8;

const SEG = String.raw`\d{1,4}`;

/** Koda prefikss ar noslēdzošo punktu: `5.3.3.`, `8.2.2.3.` */
export const CSDD_DOTTED_CODE_PREFIX_SRC = `${SEG}(?:\\.${SEG}){1,${CSDD_DOTTED_DEFECT_MAX_PARTS - 1}}\\.`;

/** Salipis ass numurs aprakstā: `5.3.3.12. tilts` (bez atstarpes starp novērtējumu un ass). */
export const CSDD_GLUED_AXLE_DEFECT_IN_DESC_SRC = `${CSDD_DOTTED_CODE_PREFIX_SRC}[123]\\d\\.\\s?(?:tilts|ass)`;

/** Salipis ass numurs normalizētā RAW: `5.3.3. 1 2. tilts.` (atstarpes starp koda daļām). */
export const CSDD_GLUED_AXLE_DEFECT_RAW_SRC = `(?:^|\\n)${CSDD_DOTTED_CODE_PREFIX_SRC}\\s[123]\\s\\d\\.\\s?(?:tilts|ass)`;

export function buildCsddGluedAxleDefectInDescRe(): RegExp {
  return new RegExp(CSDD_GLUED_AXLE_DEFECT_IN_DESC_SRC);
}

export function buildCsddGluedAxleDefectRawRe(): RegExp {
  return new RegExp(CSDD_GLUED_AXLE_DEFECT_RAW_SRC);
}