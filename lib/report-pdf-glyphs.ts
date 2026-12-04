/**
 * Servera PDF: simboli, kuru nav iegultajā Inter apakškopā (public/fonts/report-inter) UN arī Vercel Chromium
 * rezerves fontā (@sparticuz/chromium fonts.tar.br = tikai Open Sans), PDF izdrukājas kā tukšs taisnstūris «▯».
 *
 * 01.12 (Nils): «m▯¹» dūmainības rindā (m⁻¹, Business PDF WDF63981313612329) un svītra aiz «pasūtīt ↗».
 * Pārbaudīts ar fc-query: Inter apakškopās nav U+207B ⁻, bultu (U+2190-21FF, izņemot ↑ ↓), ✓ ✗ ⚠ ▲ ● u.c.;
 * Open Sans ir ≈ ≤ ≥ ≠ ⁺, bet nav ⁻, bultu, ✓ ✗ ⚠ ▲ ●.
 *
 * Risinājums bez jauna fonta: pirms renderēšanas šos simbolus teksta mezglos aizstāj ar `<sup>`, inline SVG
 * (currentColor, 0.8em) vai drošu rakstzīmi. `<script>` netiek aiztikts; `<style>` un `<svg>` iekšienē - tikai
 * vienkārša rakstzīmju aizstāšana (bez jauna marķējuma). Dizains nemainās - tikai aizstāj to, kas citādi būtu «▯».
 */

const SUP_DIGIT: Record<string, string> = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
  "⁻": "-",
  "⁺": "+",
};

/** Augšraksta virkne, kurā ir kaut viens fontā neesošs simbols (¹ ² ³ vieni paši ir Latin-1 un paliek). */
const SUP_RUN_RE = /[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]*[⁰⁴⁵⁶⁷⁸⁹⁻][⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]*/g;

function supAscii(run: string): string {
  return [...run].map((c) => SUP_DIGIT[c] ?? c).join("");
}

const SVG_ATTRS =
  'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="0.8em" height="0.8em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:inline-block;vertical-align:-0.05em"';

function svg(body: string): string {
  return `<svg class="pdf-glyph" ${SVG_ATTRS}>${body}</svg>`;
}

/** Simbols -> inline SVG (teksta mezglos) un drošā rakstzīme (CSS / SVG iekšienē). */
const GLYPHS: Record<string, { html: string; plain: string }> = {
  "↗": { html: svg('<path d="M5 11 11 5M6 5h5v5"/>'), plain: "" },
  "↘": { html: svg('<path d="M5 5l6 6M11 6v5H6"/>'), plain: "" },
  "↖": { html: svg('<path d="M11 11 5 5M10 5H5v5"/>'), plain: "" },
  "↙": { html: svg('<path d="M11 5l-6 6M5 6v5h5"/>'), plain: "" },
  "→": { html: svg('<path d="M3 8h10M9 4l4 4-4 4"/>'), plain: "-" },
  "←": { html: svg('<path d="M13 8H3M7 4 3 8l4 4"/>'), plain: "-" },
  "↔": { html: svg('<path d="M2.5 8h11M6 5 2.5 8 6 11M10 5l3.5 3-3.5 3"/>'), plain: "-" },
  "⇒": { html: svg('<path d="M3 6h8M3 10h8M9 3.5 13 8l-4 4.5"/>'), plain: "-" },
  "⇐": { html: svg('<path d="M13 6H5M13 10H5M7 3.5 3 8l4 4.5"/>'), plain: "-" },
  "✓": { html: svg('<path d="M3 8.5 6.5 12 13 4.5"/>'), plain: "+" },
  "✔": { html: svg('<path d="M3 8.5 6.5 12 13 4.5"/>'), plain: "+" },
  "✅": { html: svg('<path d="M3 8.5 6.5 12 13 4.5"/>'), plain: "+" },
  "✗": { html: svg('<path d="M4 4l8 8M12 4l-8 8"/>'), plain: "x" },
  "✘": { html: svg('<path d="M4 4l8 8M12 4l-8 8"/>'), plain: "x" },
  "✕": { html: svg('<path d="M4 4l8 8M12 4l-8 8"/>'), plain: "x" },
  "❌": { html: svg('<path d="M4 4l8 8M12 4l-8 8"/>'), plain: "x" },
  "⚠": { html: svg('<path d="M8 2.5 14 13.5H2zM8 7v3M8 11.8v.2"/>'), plain: "!" },
  "▲": { html: svg('<path d="M8 3.5 13 12.5H3z" fill="currentColor"/>'), plain: "" },
  "▼": { html: svg('<path d="M8 12.5 13 3.5H3z" fill="currentColor"/>'), plain: "" },
  "●": { html: "•", plain: "•" },
  "○": { html: "•", plain: "•" },
  "■": { html: "•", plain: "•" },
  "□": { html: "•", plain: "•" },
  "◆": { html: "•", plain: "•" },
  "★": { html: "*", plain: "*" },
  "☆": { html: "*", plain: "*" },
};

const GLYPH_RE = new RegExp(`[${Object.keys(GLYPHS).join("")}]\\uFE0F?`, "gu");

/**
 * Pārējās emocijzīmes / karogi (🇩🇪, 🔴 …): Vercel Chromium nav emocijzīmju fonta - PDF būtu «▯». Tās izmet
 * (ar sekojošo atstarpi). © ® ™ u.c. zem U+2300 ir Inter fontā un paliek.
 */
const EMOJI_RE = /(?:[\u{1F1E6}-\u{1F1FF}]{2}|\p{Extended_Pictographic})[\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]*/gu;

function keepLowSymbol(m: string): string {
  return (m.codePointAt(0) ?? 0) < 0x2300 ? m : "";
}

/** Teksta mezgls (HTML) -> droši simboli ar marķējumu. */
export function normalizePdfGlyphsInText(text: string): string {
  return text
    .replace(SUP_RUN_RE, (run) => `<sup>${supAscii(run)}</sup>`)
    .replace(GLYPH_RE, (m) => GLYPHS[m.replace(/\uFE0F/g, "")]?.html ?? m)
    .replace(EMOJI_RE, keepLowSymbol);
}

/** CSS / SVG iekšiene: tikai rakstzīmes, bez jauna marķējuma. */
export function normalizePdfGlyphsPlain(text: string): string {
  return text
    .replace(SUP_RUN_RE, (run) => supAscii(run))
    .replace(GLYPH_RE, (m) => GLYPHS[m.replace(/\uFE0F/g, "")]?.plain ?? m)
    .replace(EMOJI_RE, keepLowSymbol);
}

/** Vai tekstā ir kāds simbols, ko PDF fonts neattēlo (testiem / žurnālam). */
export function pdfUnsupportedGlyphs(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(SUP_RUN_RE)) out.add(m[0]);
  for (const m of text.matchAll(GLYPH_RE)) out.add(m[0]);
  for (const m of text.matchAll(EMOJI_RE)) if ((m[0].codePointAt(0) ?? 0) >= 0x2300) out.add(m[0]);
  return [...out];
}

/**
 * Viss atskaites HTML: teksta mezglos simboli -> `<sup>` / SVG; `<style>` un `<svg>` iekšienē -> drošas rakstzīmes;
 * `<script>`, `<textarea>`, `<title>` un tagu atribūti netiek aiztikti.
 */
export function normalizeReportPdfGlyphs(html: string): string {
  if (!html || pdfUnsupportedGlyphs(html).length === 0) return html;
  const parts = html.split(/(<[^>]*>)/);
  let raw: "script" | "style" | "textarea" | "title" | "" = "";
  let svgDepth = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]!;
    if (i % 2 === 1) {
      const tag = /^<\s*(\/?)\s*([a-zA-Z][\w-]*)/.exec(p);
      if (!tag) continue;
      const closing = tag[1] === "/";
      const name = tag[2]!.toLowerCase();
      if (raw) {
        if (closing && name === raw) raw = "";
        continue;
      }
      if (!closing && (name === "script" || name === "style" || name === "textarea" || name === "title")) {
        raw = name;
        continue;
      }
      if (name === "svg") {
        if (closing) svgDepth = Math.max(0, svgDepth - 1);
        else if (!/\/\s*>$/.test(p)) svgDepth++;
      }
      continue;
    }
    if (!p) continue;
    if (raw === "script" || raw === "textarea" || raw === "title") continue;
    parts[i] = raw === "style" || svgDepth > 0 ? normalizePdfGlyphsPlain(p) : normalizePdfGlyphsInText(p);
  }
  return parts.join("");
}
