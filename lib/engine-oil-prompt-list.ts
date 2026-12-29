import { sourceBlocksAreBev } from "@/lib/vehicle-bev-blocks";
import { BEV_OIL_FIELD_DIRECTIVE_LV } from "@/lib/vehicle-bev";
import { dealerServiceWorksFromSources } from "@/lib/admin-ai-dealer-facts";
import { mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import {
  buildOilIntervalSeriesForBlock,
  OIL_OEM_SOURCE_LABEL_LV,
  oilTailSpanForBlock,
  resolveOilIntervalOemWithSource,
} from "@/lib/oil-change-interval-chart";
import { formatOemOilCaption } from "@/lib/oem-oil-interval";
import {
  formatOneautoScheduleOilNorm,
  oneautoScheduleOilNorm,
  oneautoServiceScheduleFromResults,
} from "@/lib/oneauto-service-schedule";
import { parseDotOrIsoDateToMs } from "@/lib/clean-date-str";
import {
  collectEngineOilChangeRows,
  formatOilStepRangeFactLine,
  oilMonthsBetween,
  oilFlexibleIntervalPromptLine,
} from "@/lib/oil-change-intervals";
import { isUnspecifiedServiceWorks } from "@/lib/service-term-meanings";
/**
 * Iespējamās (nepierādītās) eļļas maiņas - eļļas filtra korpuss bez eļļas maiņas (Nils 27.11, S8).
 * AI tās NESKAITA maiņās un nesauc par «pēdējo eļļas maiņu».
 */
export function possibleOilPromptLines(possible: readonly { date: string; odometer: string }[]): string {
  if (possible.length === 0) return "";
  const lines = possible.map((p, i) => {
    const km = p.odometer.replace(/\D/g, "");
    const kmText = km ? `${km.replace(/\B(?=(\d{3})+(?!\d))/g, " ")} km` : "km nav";
    return `I${i + 1}: ${p.date.trim() || "datums nav"}, ${kmText} - eļļas filtra korpuss`;
  });
  return `
Iespējamas eļļas maiņas (NAV pierādītas, NEskaiti tās maiņās, intervālos un «pēdējā eļļas maiņa»):
${lines.join("\n")}
Ja min - raksti tikai: «eļļas filtra korpusa maiņa - iespējams, veikta arī eļļas maiņa, bet tas nav pierādīts». Nekad «eļļa nomainīta».`;
}

/** Datums -> ms (DD.MM.YYYY vai ISO); 0, ja nav. */
function dateMs(d: string): number {
  return parseDotOrIsoDateToMs(d) || 0;
}

function groupKm(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/**
 * Apmeklējumi bez darbu saraksta - unikāli datumi (29.12). Agrāk divas faktu lapas skaitīja RINDAS par visu vēsturi (12),
 * AI no tā paša saraksta saskaitīja 10, bet koda piebilde - 9 datumus. Tagad visur viens: periods pēc pēdējās maiņas.
 */
export function unspecifiedVisitsFactLine(
  block: WorkspaceSourceBlocks["auto_records"],
  rows: readonly { date: string; works: string }[],
): string {
  const all = new Set(rows.filter((r) => isUnspecifiedServiceWorks(r.works)).map((r) => r.date.trim() || "datums nav"));
  if (all.size === 0) return "";
  const tail = oilTailSpanForBlock(block);
  const after = tail?.hasOilChange ? tail.genericDates.length : 0;
  const count =
    after > 0
      ? `${after} pēc pēdējās fiksētās eļļas maiņas (${tail!.fromDate}); ja min skaitu, raksti tieši ${after} un tikai par šo periodu`
      : `${all.size}`;
  return `Dīlera apmeklējumi bez darbu saraksta: ${count} - apkopes saturs nav norādīts, eļļas maiņa iespējama. Piemini ne vairāk kā vienreiz. NEraksti, ka eļļas maiņa nav veikta vai ka eļļas maiņu nav.`;
}

export const OIL_FACTS_SHEET_TITLE =
  "=== Dzinēja eļļas maiņas no koda (VIENS avots: tā pati sērija, ko admin eļļas tabula un PDF) ===";

/**
 * 04.12 (Nils: «FLASH MAX komentāru autors neredz jaunos principus»): VIENA eļļas faktu lapa visiem -
 * eļļas komentāra autoram, dīlera «Komentāriem», kanoniskajai faktu lapai (visi kopsavilkuma autori,
 * FLASH MAX gala pārbaude, «Pārbaude» / «Fakti», AI labojums). Maiņas, intervāli km/mēn., ražotāja
 * intervāls ar avotu, pārsniegumi un pēdējā maiņa - viss no `buildOilIntervalSeriesForBlock`.
 * `null` - elektroauto (eļļas faktu nav).
 */
export function buildEngineOilFactsLines(
  sourceBlocks: WorkspaceSourceBlocks,
  opts: { nowMs?: number } = {},
): string[] | null {
  const blocks = mergeSourceBlocksWithDefaults(sourceBlocks);
  // Nils 03.12: elektroauto - nekāda eļļas saraksta, «eļļas maiņu nav» vai intervālu.
  if (sourceBlocksAreBev(sourceBlocks)) return null;
  const nowMs = opts.nowMs ?? Date.now();
  const series = buildOilIntervalSeriesForBlock(blocks.auto_records);
  const dealerRows = dealerServiceWorksFromSources({ oneauto: blocks.oneauto, autoRecords: blocks.auto_records });
  const tablePoints = series.points;
  const rows: { date: string; odometer: string; scheduleBased?: boolean }[] =
    tablePoints.length > 0
      ? tablePoints.map((p) => ({ date: p.date, odometer: p.odometer, scheduleBased: p.scheduleBased === true }))
      : collectEngineOilChangeRows(dealerRows);
  const lines: string[] = [];
  const oemRes = resolveOilIntervalOemWithSource(blocks.auto_records);
  const scheduleNorm = oneautoScheduleOilNorm(oneautoServiceScheduleFromResults(blocks.auto_records.oneautoIngest?.results));
  if (oemRes) {
    lines.push(`${formatOemOilCaption(oemRes.oem)} Avots: ${OIL_OEM_SOURCE_LABEL_LV[oemRes.source]}. To pašu skaitli lieto PDF tabula.`);
  } else {
    lines.push(
      "Ražotāja intervāls: nav droši zināms (nav admina normas, dīlera servisa plāna vai droša koda noklusējuma). Pirmā rinda TIEŠI «Ražotāja intervāls: nav droši zināms.» - NEraksti km / mēn. normu un NEraksti, ka solis «pārsniedz» ražotāja intervālu.",
    );
  }
  if (scheduleNorm && oemRes?.source !== "oe_schedule") {
    lines.push(
      `OneAuto OE Service Schedule (ražotāja grafiks šim auto): motoreļļas maiņa ik ${formatOneautoScheduleOilNorm(scheduleNorm)}.`,
    );
  }
  if (rows.length === 0) {
    lines.push("Dzinēja eļļas maiņas dīlera datos: kods neatrada nevienu. Neizdomā maiņas.");
  } else {
    lines.push(`Skaits: ${rows.length}. Cits skaits AIZLIEGTS (arī laukā „Komentāri”); intervālus rēķini tikai starp šīm rindām.`);
    rows.forEach((r, i) => {
      const km = r.odometer.replace(/\D/g, "");
      const kmText = km ? `${groupKm(Number(km))} km` : "km nav";
      const sched = r.scheduleBased
        ? " - eļļas un filtra maiņa pēc ražotāja apkopes programmas (ražotāja plānotā apkope, piem. Mazā/Lielā apkope, Apkope A/B)"
        : "";
      const p = tablePoints[i];
      const step =
        p && i > 0 && (p.intervalKm != null || p.intervalMonths != null)
          ? `; intervāls kopš E${i}: ${p.intervalKm != null ? `${groupKm(p.intervalKm)} km` : "km nav"}${
              p.intervalMonths != null ? ` / ${p.intervalMonths} mēn.` : ""
            }${
              p.kind === "gap"
                ? " (datu iztrūkums - PDF svītrojums)"
                : p.tone === "stretch" || p.periodTone === "stretch"
                  ? ` (garāks par ražotāja intervālu${p.tone === "stretch" ? " km" : ""}${
                      p.tone === "stretch" && p.periodTone === "stretch" ? " un" : ""
                    }${p.periodTone === "stretch" ? " laikā" : ""})`
                  : ""
            }`
          : "";
      lines.push(`E${i + 1}: ${r.date.trim() || "datums nav"}, ${kmText}${sched}${step}`);
    });
    const steps = tablePoints.length > 0 ? formatOilStepRangeFactLine(series) : "";
    if (steps) lines.push(steps);
    if (series.ringIntervalKm != null) {
      lines.push(
        `Vidējais intervāls (PDF kartīte): ${groupKm(series.ringIntervalKm)} km${
          series.ringIntervalMonths != null ? ` / ${series.ringIntervalMonths} mēn.` : ""
        }`,
      );
    }
    const last = rows[rows.length - 1]!;
    const lastMs = dateMs(last.date);
    const since = oilMonthsBetween(lastMs, nowMs);
    if (since != null) {
      lines.push(`Pēdējā eļļas maiņa dīlera datos: ${last.date.trim()}; līdz šodienai pagājuši ${since} mēn. (tas nav apgalvojums, ka eļļa nav mainīta).`);
    }
    const lastDealer = [...dealerRows]
      .map((r) => ({ r, ms: dateMs(r.date) }))
      .filter((x) => x.ms > lastMs)
      .sort((a, b) => b.ms - a.ms)[0];
    if (lastDealer && oemRes) {
      const lastKm = Number(last.odometer.replace(/\D/g, "")) || null;
      const dealerKm = Number(lastDealer.r.odometer.replace(/\D/g, "")) || null;
      const dKm = lastKm != null && dealerKm != null && dealerKm > lastKm ? dealerKm - lastKm : null;
      const dM = oilMonthsBetween(lastMs, lastDealer.ms);
      lines.push(
        `Periods pēc pēdējās eļļas maiņas līdz pēdējam dīlera ierakstam (${lastDealer.r.date.trim()}): ${
          dKm != null ? `${groupKm(dKm)} km` : "km nav"
        }${dM != null ? ` / ${dM} mēn.` : ""} (ierakstā eļļas maiņa nav norādīta).`,
      );
    }
    lines.push(
      "Ražotāja plānotā apkope (Toyota/Lexus «Mazā/Lielā apkope», Mercedes «Apkope A/B» u.c.), kas šeit atzīmēta «pēc ražotāja apkopes programmas», IR dzinēja eļļas un filtra maiņa. NEraksti, ka eļļas maiņa «nav izdalīta», «nav fiksēta» vai ka intervālu nevar aprēķināt.",
    );
  }
  // 03.12: apkope bez darbu saraksta - eļļas maiņa «nezināma», nevis «nav».
  const unspecified = unspecifiedVisitsFactLine(blocks.auto_records, dealerRows);
  if (unspecified) lines.push(unspecified);
  const flexLine = oilFlexibleIntervalPromptLine(series);
  if (flexLine) lines.push(flexLine);
  const possible = possibleOilPromptLines(series.possiblePoints ?? []).trim();
  if (possible) lines.push(possible);
  return lines;
}

/**
 * j26: deterministisks dzinēja eļļas maiņu saraksts - TĀ PATI sērija, ko zīmē PDF tabula
 * (`buildOilIntervalSeriesForBlock`, ar operatora saglabātajām rindām), lai AI teksts un tabula
 * nekad nerāda divus dažādus skaitļus (audits 22.11: 13 tekstā pret 6 tabulā).
 * 04.12: tas pats teksts ir kanoniskajā faktu lapā (`buildEngineOilFactsLines`).
 */
export function buildEngineOilChangeListForPrompt(sourceBlocks: WorkspaceSourceBlocks, opts: { nowMs?: number } = {}): string {
  const lines = buildEngineOilFactsLines(sourceBlocks, opts);
  if (!lines) return BEV_OIL_FIELD_DIRECTIVE_LV;
  return `${OIL_FACTS_SHEET_TITLE}\n${lines.join("\n")}`;
}
