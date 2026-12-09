/**
 * Tehnisko apskašu vēstures tabula (PDF) — pa gadiem, 2 kolonnas (Novērtējums + Trūkumi).
 */

import {
  CSDD_FOREIGN_PERMIT_NO_LV_INSPECTION_TEXT,
  csddInspectionHasNoLatvianRating,
  isCsddForeignInspectionPermit,
} from "@/lib/csdd-registry-signals";

/**
 * 09.12 (Porsche Cayenne 2026, eksporta numuri): CSDD «Novērtējums: **» bez ārvalstu atļaujas - vērtējums nav
 * piešķirts (jauns / eksporta auto). Klientam saprotami, nevis «**» vai «Latvijā TA vēl nav veikta».
 */
export const CSDD_NO_RATING_TEXT = "Bez vērtējuma";
import {
  CSDD_DEFECTS_NOT_LISTED_TEXT,
  CSDD_FOLLOW_UP_PASSED_TEXT,
  CSDD_LATER_RECORD_TEXT,
  CSDD_NO_DEFECTS_TEXT,
  csddFollowUpPrevCaption,
  csddInspectionDefectsMissing,
  formatParticleNumber,
  groupTechnicalInspectionsByYear,
  previousInspectionBlockHasData,
  sortCsddInspectionRows,
  previousInspectionBlockToRow,
  resolveInspectionEmissions,
  type CsddInspectionDisplay,
  type CsddPreviousInspectionBlock,
  type CsddTechnicalInspectionRow,
} from "@/lib/csdd-extended-parse";
import type { CsddInspectionDefectRow } from "@/lib/csdd-extended-parse";
import type { CsddInspectionWarningRow } from "@/lib/admin-source-blocks";
import { buildCsddInspectionWarningsHtml } from "@/lib/csdd-inspection-warnings-html";
import { normalizeCsddDefectText } from "@/lib/report-language-fixes";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function defectRatingClass(rating: string): string {
  if (rating === "1") return "pdf-csdd-defect-rating--1";
  if (rating === "2") return "pdf-csdd-defect-rating--2";
  if (rating === "3") return "pdf-csdd-defect-rating--3";
  return "";
}

function inspectionYearFromDate(date: string): number | null {
  const m = date.trim().match(/\d{2}\.\d{2}\.(\d{4})/);
  if (!m?.[1]) return null;
  const y = Number(m[1]);
  return Number.isFinite(y) ? y : null;
}

function buildDefectTableHtml(defects: CsddInspectionDefectRow[], historic: boolean, listMissing = false): string {
  const tableClass = historic
    ? "mirror-table mirror-table--csdd-defect-historic mirror-table--csdd-defect-2col"
    : "mirror-table mirror-table--csdd-defect-current mirror-table--csdd-defect-2col";
  // 04.12: CSDD vienu un to pašu trūkumu dažādiem mezgliem uzskaita ar vienādu tekstu - tabulā viena rinda ar «(2×)».
  const grouped: { d: CsddInspectionDefectRow; text: string; n: number }[] = [];
  for (const d of defects) {
    const text = normalizeCsddDefectText(d.description);
    const hit = grouped.find((g) => g.d.rating === d.rating && g.text === text);
    if (hit) hit.n += 1;
    else grouped.push({ d, text, n: 1 });
  }
  const defectBody =
    defects.length > 0
      ? grouped
          .map(({ d, text, n }) => {
            const rc = defectRatingClass(d.rating);
            const times = n > 1 ? ` (${n}×)` : "";
            return `<tr><td class="pdf-csdd-defect-rating tabular ${rc}">${escapeHtml(d.rating)}</td><td class="pdf-csdd-defect-desc">${text.split("\n").map(escapeHtml).join("<br />")}${times}</td></tr>`;
          })
          .join("\n")
      : // Vērtējums 1/2/3 bez saraksta avotā - nevis «nav trūkumu» (tā būtu pretruna).
        `<tr><td colspan="2" class="pdf-csdd-defect-empty">${listMissing ? CSDD_DEFECTS_NOT_LISTED_TEXT : CSDD_NO_DEFECTS_TEXT}</td></tr>`;

  // 09.12 (īstie dati): «Nov.» šaurajā kolonnā salipa ar nākamo («NOV. TRŪKUMI…», RU «ОЦЕНКА НЕДОСТАТКИ…»).
  // Galvene pilnā vārdā «Novērtējums» platākā kolonnā; ja nevienam defektam nav vērtējuma - vērtējuma kolonnas nav.
  const anyRating = defects.some((d) => /^\d$/.test(d.rating.trim()));
  if (!anyRating) {
    const body =
      defects.length > 0
        ? grouped
            .map(({ text, n }) => {
              const times = n > 1 ? ` (${n}×)` : "";
              return `<tr><td class="pdf-csdd-defect-desc">${text.split("\n").map(escapeHtml).join("<br />")}${times}</td></tr>`;
            })
            .join("\n")
        : `<tr><td class="pdf-csdd-defect-empty">${listMissing ? CSDD_DEFECTS_NOT_LISTED_TEXT : CSDD_NO_DEFECTS_TEXT}</td></tr>`;
    return `<table class="${tableClass.replace("mirror-table--csdd-defect-2col", "mirror-table--csdd-defect-1col")}" role="table">
<thead><tr><th scope="col">Trūkumi vai bojājumi</th></tr></thead>
<tbody>${body}</tbody>
</table>`;
  }
  return `<table class="${tableClass}" role="table">
<colgroup><col class="pdf-csdd-defect-col-nov" /><col class="pdf-csdd-defect-col-desc" /></colgroup>
<thead><tr><th scope="col" class="pdf-csdd-defect-th-nov">Novērtējums</th><th scope="col">Trūkumi vai bojājumi</th></tr></thead>
<tbody>${defectBody}</tbody>
</table>`;
}

/** „145254” → „145 254”; jau grupētu vai ne-skaitlisku vērtību atstāj. */
export function formatInspectionOdometer(raw: string): string {
  const t = raw.trim().replace(/\s*km$/i, "");
  if (!/^\d+$/.test(t)) return t;
  return t.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** Dūmainība ar decimālkomatu: „0.35” → „0,35”. */
export function formatSmokeCoefficient(raw: string): string {
  const t = raw.trim();
  return /^\d+\.\d+$/.test(t) ? t.replace(".", ",") : t;
}

function buildInspectionInnerHtml(
  row: CsddTechnicalInspectionRow,
  historic: boolean,
  opts?: { odometer?: string; nextInspectionDateText?: string },
): string {
  const metaParts = [row.date, row.inspectionType];
  if (opts?.odometer?.trim()) metaParts.push(`${formatInspectionOdometer(opts.odometer)} km`);
  // Ārvalstu TA atļauja: e.csdd vērtējums ir „**” - Latvijā apskate nav veikta.
  // 09.12: «**» bez ārvalstu atļaujas (jauns / eksporta auto) - «Bez vērtējuma».
  const noRating = csddInspectionHasNoLatvianRating(row);
  if (noRating && isCsddForeignInspectionPermit(String(row.inspectionType ?? ""))) {
    metaParts.push(CSDD_FOREIGN_PERMIT_NO_LV_INSPECTION_TEXT);
  } else if (noRating) metaParts.push(CSDD_NO_RATING_TEXT);
  else if (row.ratingLabel.trim()) metaParts.push(`Novērtējums ${row.ratingLabel.trim()}`);
  const meta = escapeHtml(metaParts.filter(Boolean).join(" · "));
  const extras: string[] = [];
  if (opts?.nextInspectionDateText?.trim()) {
    extras.push(
      `<p class="pdf-csdd-tech-line"><span class="pdf-csdd-tech-bit">Nākamās apskates datums:</span> ${escapeHtml(opts.nextInspectionDateText.trim())}</p>`,
    );
  }
  /** Vecajos melnrakstos daļiņu skaits var būt dūmainības laukā - rāda zem pareizās etiķetes. */
  const emissions = resolveInspectionEmissions(row);
  if (emissions.smokeCoefficient) {
    extras.push(
      `<p class="pdf-csdd-tech-line"><span class="pdf-csdd-tech-bit">Dūmainības koeficients (m⁻¹):</span> ${escapeHtml(formatSmokeCoefficient(emissions.smokeCoefficient))}</p>`,
    );
  }
  if (emissions.particleNumber) {
    extras.push(
      `<p class="pdf-csdd-tech-line"><span class="pdf-csdd-tech-bit">Atgāzu cietās daļiņas (cm⁻³):</span> ${escapeHtml(formatParticleNumber(emissions.particleNumber))}</p>`,
    );
  }
  const extrasHtml = extras.length > 0 ? `<div class="pdf-csdd-ta-extras">${extras.join("")}</div>` : "";
  // Bez vērtējuma un bez defektiem tabula «Nov. / Trūkumi» neko nepasaka - nerāda.
  const tableHtml =
    noRating && (row.defects ?? []).length === 0
      ? ""
      : buildDefectTableHtml(row.defects ?? [], historic, csddInspectionDefectsMissing(row));

  return `<div class="pdf-csdd-ta-inspection${historic ? " pdf-csdd-ta-inspection--historic" : ""}">
<p class="pdf-csdd-ta-inspection-meta">${meta}</p>
${extrasHtml}
${tableHtml}
</div>`;
}

function buildYearFramedBlock(
  year: number | null,
  innerHtml: string,
  warningsHtml = "",
): string {
  const body = `${warningsHtml}${innerHtml}`.trim();
  if (!body) return "";
  const heading = year != null ? `<p class="pdf-csdd-ta-year-heading">${year}</p>` : "";
  return `<div class="pdf-csdd-ta-year-block">${heading}<div class="pdf-csdd-ta-year-frame">${body}</div></div>`;
}

function buildSectionPreambleWarnings(warnings: CsddInspectionWarningRow[] | undefined): string {
  return buildCsddInspectionWarningsHtml(warnings);
}

/** PDF — viena kolonna, bloki pa gadiem (jaunākais gads augšā). */
export function buildTechnicalInspectionHistoryTableHtml(
  rows: CsddTechnicalInspectionRow[],
  warnings?: CsddInspectionWarningRow[],
): string {
  const data = sortCsddInspectionRows(rows.filter((r) => r.date.trim()));
  const warningsHtml = buildSectionPreambleWarnings(warnings);
  if (data.length === 0) {
    if (!warningsHtml) return "";
    return `<div class="pdf-csdd-ta-table-wrap">${buildYearFramedBlock(null, "", warningsHtml)}</div>`;
  }

  const byYear = groupTechnicalInspectionsByYear(data);
  const years = [...byYear.keys()].sort((a, b) => b - a);
  const newestDate = data[0]?.date ?? "";

  const yearBlocks = years
    .map((year, idx) => {
      const inspections = byYear.get(year) ?? [];
      const inner = inspections
        .map((row) => buildInspectionInnerHtml(row, row.date !== newestDate))
        .join("");
      const warn = idx === 0 ? warningsHtml : "";
      return buildYearFramedBlock(year, inner, warn);
    })
    .join("");

  return `<div class="pdf-csdd-ta-table-wrap">${yearBlocks}</div>`;
}

/** Statuss ar fonu un punktu (bez krāsaina teksta - Nila likums). */
function followUpPassedBadgeHtml(): string {
  return `<p class="pdf-csdd-ta-followup-status" style="margin:0 0 3px;"><span style="display:inline-block;padding:1px 6px;border-radius:3px;background:#ecfdf5;color:#1d1d1f;font-size:var(--pdf-fs-table);font-weight:600;-webkit-print-color-adjust:exact;print-color-adjust:exact;"><span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:#059669;margin-right:4px;vertical-align:middle;" aria-hidden="true"></span>${escapeHtml(CSDD_FOLLOW_UP_PASSED_TEXT)}</span></p>`;
}

/**
 * „Iepriekšējās apskates dati” — viena TA ar defektu tabulu. Ja pēc tās (vērtējums 2/3) ir atkārtotā pārbaude -
 * tā augšā (datums, km, rezultāts, faktiskais nākamās apskates termiņš), bloks zem tās ar parakstu;
 * bloka mēneša termiņu labošanai vairs nerāda.
 */
export function buildPreviousInspectionBlockHtml(
  block: CsddPreviousInspectionBlock,
  inspectionDate: string,
  warnings?: CsddInspectionWarningRow[],
  display?: Pick<CsddInspectionDisplay, "followUp" | "laterRecord" | "hidePrevNextDate">,
): string {
  const warningsHtml = buildSectionPreambleWarnings(warnings);
  const hasBlock = previousInspectionBlockHasData(block);
  if (!hasBlock && !warningsHtml) return "";
  const dateDisplay = block.inspectionDateText.trim() || inspectionDate;
  const followUp = hasBlock ? (display?.followUp ?? null) : null;
  const laterRecord = hasBlock ? (display?.laterRecord ?? null) : null;
  const followHtml = followUp
    ? `<div class="pdf-csdd-ta-followup">${followUp.passed ? followUpPassedBadgeHtml() : ""}${buildInspectionInnerHtml(
        followUp.row,
        false,
        { odometer: followUp.odometer, nextInspectionDateText: followUp.nextInspectionDateText },
      )}</div>`
    : "";
  const captionHtml = followUp
    ? `<p class="pdf-csdd-ta-prev-caption" style="margin:4px 0 3px;font-size:var(--pdf-fs-table);color:#475569;">${escapeHtml(csddFollowUpPrevCaption(followUp))}</p>`
    : "";
  const laterHtml = laterRecord
    ? `<p class="pdf-csdd-ta-later-record" style="margin:4px 0 0;font-size:var(--pdf-fs-table);color:#475569;"><span style="color:#1d1d1f;">${escapeHtml(`${laterRecord.date} · ${formatInspectionOdometer(laterRecord.odometer)} km`)}</span> ${escapeHtml(CSDD_LATER_RECORD_TEXT)}</p>`
    : "";
  const inner = hasBlock
    ? `${followHtml}${captionHtml}${buildInspectionInnerHtml(previousInspectionBlockToRow(block, dateDisplay), Boolean(followUp), {
        odometer: block.odometer,
        nextInspectionDateText: display?.hidePrevNextDate ? "" : block.nextInspectionDateText,
      })}${laterHtml}`
    : "";
  return buildYearFramedBlock(inspectionYearFromDate(followUp?.row.date ?? dateDisplay), inner, warningsHtml);
}
