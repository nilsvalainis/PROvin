/**
 * 24.12 (Nils): admina virsraksti telefonā parastiem burtiem («DĪLERA DATI» -> «Dīlera dati»).
 * Saīsinājumi (CSDD, LTAB, MNT.EE, OCTA, CARFAX, ASV, VIN, PDF, AI, PRO, IRISS) paliek lielie.
 * Teksts ar mazajiem burtiem netiek mainīts.
 */
const KEEP = new Set(["CSDD", "LTAB", "MNT.EE", "LKF.EE", "OCTA", "CARFAX", "ASV", "VIN", "PDF", "AI", "PRO", "IRISS", "OEM", "API", "EU", "LV", "TA"]);

export function adminSentenceCase(text: string): string {
  if (!text || /\p{Ll}/u.test(text) || !/\p{Lu}/u.test(text)) return text;
  let first = true;
  return text
    .split(/(\s+|-)/)
    .map((w) => {
      if (!w.trim() || w === "-") return w;
      if (KEEP.has(w.replace(/[(),.:]+$/g, "")) || /\d/.test(w)) return w;
      const lower = w.toLocaleLowerCase("lv");
      if (!first) return lower;
      first = false;
      return lower.charAt(0).toLocaleUpperCase("lv") + lower.slice(1);
    })
    .join("");
}
