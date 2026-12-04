import { REPORT_INTER_SUBSETS } from "@/lib/report-pdf-fonts";

export type ReportInterWebFontOptions = {
  /** Piem. `/fonts/report-inter` vai `https://www.provin.lv/fonts/report-inter`. */
  basePath?: string;
  display?: "swap" | "block";
  /** Tikai latviešu tekstam (embed); noklusējums - visas PDF apakškopas. */
  subsets?: "all" | "latin";
};

function subsetFiles(mode: ReportInterWebFontOptions["subsets"]): ReadonlyArray<{ file: string; unicodeRange: string }> {
  if (mode === "latin") {
    return REPORT_INTER_SUBSETS.filter((s) => s.file.includes("latin"));
  }
  return REPORT_INTER_SUBSETS;
}

/**
 * Pārlūka / admin iframe priekšskatījumam: tas pats Inter WOFF2, kas `public/fonts/report-inter`,
 * nevis Google Fonts (GDPR, bez dublēšanās ar `next/font` čaulā).
 */
export function buildReportInterWebFontFaceCss(opts: ReportInterWebFontOptions = {}): string {
  const base = (opts.basePath ?? "/fonts/report-inter").replace(/\/$/, "");
  const display = opts.display ?? "swap";
  return subsetFiles(opts.subsets ?? "all")
    .map(
      (s) =>
        `@font-face{font-family:'Inter';font-style:normal;font-weight:100 900;font-display:${display};src:url('${base}/${s.file}') format('woff2');unicode-range:${s.unicodeRange};}`,
    )
    .join("");
}

export function reportInterWebFontHeadFragment(opts?: ReportInterWebFontOptions): string {
  return `<style data-provin-inter="web">${buildReportInterWebFontFaceCss(opts)}</style>`;
}