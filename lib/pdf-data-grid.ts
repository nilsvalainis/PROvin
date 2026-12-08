/**
 * Kopīgais PDF «datu režģis» (Nils apstiprināja maketu 4B, 09.12): atslēga-vērtība lauki kā CSDD tehniskie dati -
 * 3 kolonnas, kartiņas, atslēga mazā MAJUSKULĀ, vērtība treknrakstā. Stils nāk no `.pdf-csddx-grid` (csdd-bloki-pdf-html.ts);
 * šeit tikai struktūra + nelielas papildu klases. Bez krāsaina teksta, bez krāsu joslām.
 */

export type PdfDataGridRow = {
  k: string;
  v: string;
  /** Gatavs HTML (tonēti teksti u.c.). Ja nav, izvada escape(v). */
  vHtml?: string;
};

export type PdfDataGridOptions = {
  /** Kolonnu skaits (noklusēti 3). */
  columns?: 2 | 3 | 4;
  /** Tukšo lauku vietā rādīt neitrālu «Nav datu» (noklusēti tukšos izlaiž). */
  emptyLabel?: string;
};

/** Vērtības, kas garākas par šo, aizņem visu rindu (piezīmes, ierobežojumi) - citādi 1/3 kartiņā nesalasāmas. */
export const PDF_DATA_GRID_WIDE_LEN = 38;

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const EMPTY_RE = /^(-|—|–|null|undefined|n\/a)?$/i;

export function buildPdfDataGridHtml(rows: readonly PdfDataGridRow[], opts: PdfDataGridOptions = {}): string {
  const cols = opts.columns ?? 3;
  const items: string[] = [];
  for (const r of rows) {
    const v = (r.v ?? "").replace(/\s+/g, " ").trim();
    const empty = !r.vHtml && EMPTY_RE.test(v);
    if (empty && !opts.emptyLabel) continue;
    const k = (r.k ?? "").replace(/\s+/g, " ").trim();
    if (!k) continue;
    const wide = !empty && !r.vHtml && v.length > PDF_DATA_GRID_WIDE_LEN;
    const cls = [wide ? "pdf-dg-wide" : "", empty ? "pdf-dg-empty" : ""].filter(Boolean).join(" ");
    const val = empty ? esc(opts.emptyLabel!) : (r.vHtml ?? esc(v));
    items.push(
      `<li${cls ? ` class="${cls}"` : ""}><span class="pdf-csddx-gk">${esc(k)}</span><span class="pdf-csddx-gv">${val}</span></li>`,
    );
  }
  if (items.length === 0) return "";
  return `<ul class="pdf-csddx-grid pdf-dg${cols === 3 ? "" : ` pdf-dg--${cols}`}">${items.join("")}</ul>`;
}

export const PDF_DATA_GRID_CSS = `
.pdf-dg{margin:0;}
.pdf-dg--2{grid-template-columns:repeat(2,minmax(0,1fr));}
.pdf-dg--4{grid-template-columns:repeat(4,minmax(0,1fr));}
.pdf-dg li{background:transparent;}
.pdf-dg .pdf-csddx-gv{font-weight:700;overflow-wrap:anywhere;font-variant-numeric:normal;}
.pdf-dg li.pdf-dg-wide{grid-column:1/-1;}
.pdf-dg li.pdf-dg-wide .pdf-csddx-gv{font-weight:600;line-height:1.4;}
.pdf-dg li.pdf-dg-empty .pdf-csddx-gv{color:#86868b;font-weight:500;}
.pdf-dg .pdf-vin{font-family:Inter,sans-serif!important;font-variant-numeric:normal!important;}
`;
