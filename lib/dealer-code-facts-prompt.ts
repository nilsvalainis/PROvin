/**
 * OFICIĀLĀ DĪLERA DATI: „Koda faktu saraksts” AI komentāriem (Nils 22.11.2026).
 * Visi skaitļi ir tie paši, ko drukā PDF (kopsavilkums, eļļas tabula, lielie darbi, odometra atzīmes),
 * lai AI tekstam un tabulām nekad nebūtu divu dažādu skaitļu. Tikai fakti, bez secinājumiem.
 */
import { dealerLatestRecord } from "@/lib/source-comment-fact-guards";
import { sourceBlocksAreBev } from "@/lib/vehicle-bev-blocks";
import {
  dealerInfoKindName,
  isDealerInfoOnlyWorks,
  tagServiceScheduleOilRowsForBlock,
} from "@/lib/service-term-meanings";
import { extractDealerFactsFromServiceWorks } from "@/lib/admin-ai-dealer-facts";
import { mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { formatServiceWorkOdometer, type AutoRecordsServiceWorkRow } from "@/lib/auto-records-service-works";
import { findDealerOdometerDrops, findDealerOdometerOutliers } from "@/lib/dealer-odometer-checks";
import { isGearboxOilChangeWork } from "@/lib/dealer-major-works";
import { buildOilIntervalSeriesForBlock } from "@/lib/oil-change-interval-chart";
import { unspecifiedVisitsFactLine } from "@/lib/engine-oil-prompt-list";
import { odometerEntryErrors, serviceStandstills, standstillDate } from "@/lib/service-standstill";
import { formatOilStepRangeFactLine, oilFlexibleIntervalPromptLine } from "@/lib/oil-change-intervals";
import { printableDealerServiceWorks } from "@/lib/pdf-dealer-service-visits";
import { buildDealerVisitSummary } from "@/lib/pdf-dealer-timeline";
import { detectDealerTaxiSignals } from "@/lib/dealer-review-score";
import { getAutoRecordsOutvinBundle } from "@/lib/outvin-admin-sync";
import { extractVehicleDrivetrain, formatRegistryDrivetrainFactLine } from "@/lib/registry-drivetrain";
import { looksLikeNonWorkshopServiceProvider } from "@/lib/service-provider-plausibility";
import { resolveVehicleDisplayName } from "@/lib/vehicle-display-name";

function groupDigits(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function kmLabel(odometer: string): string {
  return formatServiceWorkOdometer(odometer) || "km nav";
}

function dealerRows(sourceBlocks: WorkspaceSourceBlocks): AutoRecordsServiceWorkRow[] {
  const blocks = mergeSourceBlocksWithDefaults(sourceBlocks);
  return printableDealerServiceWorks(blocks.auto_records.serviceWorks ?? []);
}

/** Dzinēja eļļas maiņas tieši tā, kā tās rāda PDF tabula (`buildOilIntervalSeriesForBlock`). */
export function dealerOilChangePointsForPrompt(
  sourceBlocks: WorkspaceSourceBlocks,
): { date: string; odometer: string }[] {
  const blocks = mergeSourceBlocksWithDefaults(sourceBlocks);
  return buildOilIntervalSeriesForBlock(blocks.auto_records).points.map((p) => ({
    date: p.date,
    odometer: p.odometer,
  }));
}

/** Mercedes taksometra / nomas rūpnīcas kodu latviskais skaidrojums (tikai fakts). */
const TAXI_CODE_LV: Record<string, string> = {
  "965": "elektroinstalācijas sagatave taksometram / nomas auto",
  "937": "taksometra / nomas pastiprinājuma pakete",
};

/**
 * Rūpnīcas aprīkojuma fakts par taksometra / nomas izpildījumu (Nils 23.11.2026, piem. WDD2120251A120979
 * E 350 CDI: 965 + 937). Tā pati noteikšana ar izņēmumiem kā ēnu režīma vērtējumā
 * (`detectDealerTaxiSignals`: 9A0, «Without taxi alarm», «Parts excluded for TAXI», «TAXI Adm variant» - nē).
 */
export function dealerTaxiEquipmentFactLine(sourceBlocks: WorkspaceSourceBlocks): string {
  const ar = mergeSourceBlocksWithDefaults(sourceBlocks).auto_records;
  const bundle = getAutoRecordsOutvinBundle(ar);
  const vin = bundle.vehicleInfo.vinCode || ar.outvinReport?.vehicleInfo?.vinCode || bundle.vin || "";
  const equipment = bundle.equipment.length > 0 ? bundle.equipment : (ar.outvinReport?.equipment ?? []);
  const signals = detectDealerTaxiSignals({
    vin,
    equipment,
    texts: [ar.rawUnprocessedData ?? "", ar.aiContextRaw ?? ""],
  }).filter((sig) => sig.kind === "taxi" || sig.kind === "rental");
  if (signals.length === 0) return "";
  const parts = signals.map((sig) => {
    const code = sig.text.match(/^(\d{3}[A-Z]?)\s/)?.[1] ?? "";
    const lv = TAXI_CODE_LV[code.replace(/[A-Z]$/, "")];
    return lv ? `${sig.text} (${lv})` : sig.text;
  });
  return (
    `- Rūpnīcas aprīkojums / reģistrs - taksometra vai nomas izpildījums: ${parts.join("; ")}. ` +
    "Laukā „Komentāri” to OBLIGĀTI min kā faktu ar kodu un nozīmi (piem. „Rūpnīcas aprīkojumā: 965 - elektroinstalācijas sagatave taksometram / nomas auto, 937 - taksometra / nomas pastiprinājuma pakete”), bez secinājumiem un ieteikumiem; eļļas laukā to neraksti."
  );
}

export function buildDealerCodeFactsForPrompt(
  sourceBlocks: WorkspaceSourceBlocks,
  nowMs: number = Date.now(),
): string {
  const blocks = mergeSourceBlocksWithDefaults(sourceBlocks);
  const rows = dealerRows(sourceBlocks);
  if (rows.length === 0) return "";
  const facts = extractDealerFactsFromServiceWorks(rows, blocks.auto_records.oneautoIngest?.serviceTimelineOriginal);
  const summary = buildDealerVisitSummary(rows, facts, null, nowMs);
  const lines: string[] = [
    "=== Koda faktu saraksts (deterministisks; skaitļi tie paši, ko PDF - cits skaits aizliegts) ===",
  ];
  const name = resolveVehicleDisplayName(blocks);
  if (name) lines.push(`- Modelis (tas pats nosaukums, ko PDF): ${name}.`);
  // 23.11.2026 (W1K2132161A909201): AI rakstīja „4MATIC ar pilnpiedziņu”, lai gan ražotāja dati 4x2 (RWD).
  const drivetrain = extractVehicleDrivetrain(blocks);
  if (drivetrain) lines.push(`- ${formatRegistryDrivetrainFactLine(drivetrain, false)}.`);
  const taxi = dealerTaxiEquipmentFactLine(blocks);
  if (taxi) lines.push(taxi);
  const infoRows = rows.filter((r) => isDealerInfoOnlyWorks(r.works));
  if (summary) {
    const infoNote =
      infoRows.length > 0
        ? ` + ${infoRows.length} informatīvi ieraksti (pirmspārdošanas sagatavošana / dīlera piezīme / atslēgas nolasījums / programmatūra) - tie NAV servisa vizītes, neskaiti tos vizītēs un «pēdējā apkope»`
        : "";
    lines.push(
      `- Dīlera servisa vizītes: ${summary.visitCount}${infoNote}; pirmā ${summary.firstDate || "datums nav"}, pēdējā ${summary.lastDate || "datums nav"} (${summary.lastKm || "km nav"}).`,
    );
    if (summary.lastRecordInfoKind) {
      lines.push(
        `- Pēdējais dīlera ieraksts: ${summary.lastRecordDate} (${summary.lastRecordKm || "km nav"}) - ${dealerInfoKindName(summary.lastRecordInfoKind)}, informatīvs ieraksts: auto bija pie dīlera, bet apkope ierakstā nav redzama. Raksti «pēdējā apkope ${summary.lastDate || "nav zināma"}, pēdējais dīlera ieraksts (${dealerInfoKindName(summary.lastRecordInfoKind)}) ${summary.lastRecordDate}»; nesaki, ka pēc pēdējās apkopes auto pie dīlera nav bijis.`,
      );
    }
    // 23.12 (BMW 540i): darbu saraksts beidzas agrāk nekā dīlera nobraukuma tabula - tad tas nav «pēdējais ieraksts».
    const latest = dealerLatestRecord(sourceBlocks);
    if (latest.works && latest.any && latest.any !== latest.works) {
      lines.push(
        `- Dīlera nobraukuma tabulā ir vēlāks ieraksts bez darbu apraksta: ${latest.any} (${groupDigits(Number(latest.anyKm))} km). ${latest.works} raksti kā «pēdējā apkope ar norādītiem darbiem», NE «pēdējais servisa / dīlera ieraksts».`,
      );
    }
    if (summary.monthsSinceLast != null) {
      lines.push(`- Kopš pēdējā dīlera ieraksta līdz šodienai: ${summary.monthsSinceLast} mēn. (tas nav apgalvojums, ka apkopes nav veiktas).`);
    }
    const g = summary.longestGap;
    if (g) {
      const parts = [g.months != null ? `${g.months} mēn.` : "", g.km != null ? `${groupDigits(g.km)} km` : ""].filter(Boolean);
      const inside = summary.longestGapInfoRecords;
      const insideNote =
        inside.length > 0
          ? ` Šajā periodā ir informatīvi dīlera ieraksti (nav apkopes): ${inside.map((r) => `${r.date} ${dealerInfoKindName(r.kind)}`).join("; ")} - auto pie dīlera bija, bet apkope nav fiksēta; to piemini.`
          : "";
      lines.push(
        `- Garākais periods bez servisa vizītēm: ${parts.join(" / ")} (tekstā raksti „periods bez ierakstiem”, nekad „robs”).${insideNote}`,
      );
    }
  }

  const oilSeries = buildOilIntervalSeriesForBlock(blocks.auto_records);
  const oil = oilSeries.points.map((p) => ({ date: p.date, odometer: p.odometer }));
  // Nils 03.12: elektroauto - nekādu eļļas maiņu, intervālu vai «eļļas maiņu nav» faktu.
  const bev = sourceBlocksAreBev(sourceBlocks);
  if (bev) {
    lines.push("- Elektroauto (BEV): dzinēja eļļas nav. Eļļas maiņas, eļļas intervālus un «eļļas maiņu nav» NEmin vispār.");
  }
  if (!bev) {
    lines.push(
      oil.length > 0
        ? `- Dzinēja eļļas maiņas (tā pati tabula kā PDF): ${oil.length} (${oil.map((p) => `${p.date || "datums nav"} ${kmLabel(p.odometer)}`).join("; ")}).`
        : "- Dzinēja eļļas maiņas: kods dīlera datos neatrada nevienu. Neizdomā maiņas.",
    );
    // Ražotāja plānotā apkope (Toyota «Mazā apkope», Mercedes A/B) jau ir eļļas maiņa - to nesauc par neskaidru.
    const unspecified = unspecifiedVisitsFactLine(blocks.auto_records, tagServiceScheduleOilRowsForBlock(rows, blocks.auto_records));
    if (unspecified) lines.push(`- ${unspecified}`);
    const flexLine = oilFlexibleIntervalPromptLine(oilSeries);
    if (flexLine) lines.push(`- ${flexLine}`);
    const oilSteps = formatOilStepRangeFactLine(oilSeries);
    if (oilSteps) lines.push(`- ${oilSteps}`);
    const possibleOil = oilSeries.possiblePoints ?? [];
    if (possibleOil.length > 0) {
      lines.push(
        `- Iespējamas eļļas maiņas (eļļas filtra korpuss bez eļļas maiņas, NAV pierādītas, neskaiti maiņās un intervālos): ${possibleOil.map((p) => `${p.date || "datums nav"} ${kmLabel(p.odometer)}`).join("; ")}. Raksti tikai «eļļas filtra korpusa maiņa - iespējams, veikta arī eļļas maiņa, bet tas nav pierādīts».`,
      );
    }
  }

  const gearbox = rows.filter((r) => isGearboxOilChangeWork(r.works));
  if (gearbox.length > 0) {
    lines.push(`- Kārbas eļļas maiņas: ${gearbox.length} (${gearbox.map((r) => `${r.date} ${kmLabel(r.odometer)}`).join("; ")}).`);
  }

  for (const hit of summary?.majorWorks ?? []) {
    const times = hit.count && hit.count > 1 ? `, fiksēts ${hit.count} reizes, pēdējā reize` : "";
    lines.push(`- Lielais darbs: ${hit.label}${times} ${hit.date} ${hit.km}`.trim() + ".");
  }

  const campaigns = facts.rows.filter((r) => r.kind === "campaign");
  if (campaigns.length > 0) {
    lines.push(`- Kampaņas / profilaktiskie pasākumi dīlera datos: ${campaigns.map((c) => `${c.date} ${c.odometerKm != null ? `${groupDigits(c.odometerKm)} km` : "km nav"}`).join("; ")}.`);
  }

  // 29.12: šos divus faktus «Komentāros» ieraksta kods (`dealer-comment-code-facts`) - vienā saprotamā teikumā.
  const entryErrors = odometerEntryErrors(rows);
  const isEntryError = (date: string, km: number) => entryErrors.some((e) => e.km === km && standstillDate(date) === e.date);
  const codeWritten = [
    ...entryErrors.map((e) => `nobraukuma ievades kļūda ${e.date} ${groupDigits(e.km)} km`),
    ...serviceStandstills(rows).map((s) => `nobraukums nav mainījies no ${s.fromDate} līdz ${s.toDate}`),
  ];
  if (codeWritten.length > 0) {
    lines.push(`- Par šo teikumus pievieno kods, pats par to NEraksti: ${codeWritten.join("; ")}.`);
  }
  for (const d of findDealerOdometerDrops(rows)) {
    if (isEntryError(d.row.date, d.km)) continue;
    const what =
      d.severity === "significant"
        ? "nobraukums mazāks nekā iepriekšējā ierakstā"
        : "iespējama nobraukuma ievades kļūda (sīka nobīde vai viens izlecošs rādījums)";
    lines.push(
      `- Odometrs: ${d.row.date} ${groupDigits(d.km)} km pēc ${d.previous.date} ${groupDigits(d.previousKm)} km - ${what}.`,
    );
  }
  const outliers = [...findDealerOdometerOutliers(rows)].filter((r) => !isEntryError(r.date, Number(r.odometer.replace(/\D/g, ""))));
  if (outliers.length > 0) {
    lines.push(
      `- Rādījumi ārpus secības (periodu bez ierakstiem aprēķinā neizmantoti): ${outliers.map((r) => `${r.date} ${kmLabel(r.odometer)}`).join("; ")}.`,
    );
  }

  for (const r of rows) {
    if (!looksLikeNonWorkshopServiceProvider(r.location)) continue;
    lines.push(`- Vieta ${r.date}: avotā norādītais uzņēmums nav autoserviss - nosaukumu klientam neraksti un nesauc par oficiālo servisu.`);
  }
  return lines.join("\n");
}
