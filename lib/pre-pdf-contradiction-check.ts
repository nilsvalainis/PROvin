/**
 * Deterministiska pretrunu pārbaude pirms PDF (galvene, grafiks, CSDD, anomālijas).
 * Tekstu nemaina. Nav maksas modeļa. Integrējas ar KANONISKAJIEM FAKTIEM (PR #272).
 */
import { formatForensicsInt } from "@/lib/admin-ai-mileage-forensics";
import { csddMileageRowHasData, type CsddFormFields } from "@/lib/admin-source-blocks";
import { parseDotOrIsoDateToMs } from "@/lib/clean-date-str";
import {
  activeListingBelowAnomalies,
  applyOdometerAnomalyOverrides,
  classifyOdometerAnomalies,
  countChartMileageReadings,
  hasActiveRollbackAnomaly,
  selectNewestChartMileageRow,
  type OdometerAnomalyOverride,
} from "@/lib/odometer-anomaly-classify";
import { parseOdometerKm } from "@/lib/unified-mileage";
import {
  collectUnifiedMileageRows,
  prepareUnifiedMileageDisplayRows,
} from "@/lib/unified-mileage";
import {
  detectTotalLossFromPdfInput,
  detectTotalLossInSourceEvidence,
  findTotalLossCommentMentions,
  headerMentionsTotalLoss,
  totalLossCommentFieldsFromInput,
} from "@/lib/total-loss-detect";
import {
  buildPdfReportSummaryTiles,
  type PdfSummaryInput,
  type PdfSummaryTile,
} from "@/lib/pdf-report-summary";
import { countVendorOwnershipChangeEvents } from "@/lib/owner-count-synthesis";
import type { ProvinBannerPdfInclude, ProvinManualBanner } from "@/lib/provin-alert-banners";
import type { FactCheckFlag } from "@/lib/unit-facts/types";
import { checkInternalNoteLeaks, type ClientPrintedTextField } from "@/lib/pre-pdf-internal-note-check";
import { checkPdfSectionContradictions } from "@/lib/pre-pdf-section-check";
import { checkAiCommentLint, type AiLintContext } from "@/lib/pre-pdf-ai-lint";
import { buildVehicleLifecycleEvents, type LifecycleEvent } from "@/lib/vehicle-lifecycle-timeline";

export type PrePdfContradictionInput = {
  summaryInput: PdfSummaryInput;
  tiles?: PdfSummaryTile[];
  overrides?: OdometerAnomalyOverride[] | null;
  lifecycleEvents?: LifecycleEvent[];
  /**
   * Operatora kartīšu labojumi (`summary:incidents` u.c.) un „Rādīt PDF” iestatījumi - pārbaude
   * skatās tās pašas kartītes, ko drukā PDF, nevis aprēķinātās pirms labojuma.
   */
  manualBanners?: ProvinManualBanner[] | null;
  pdfBannerInclude?: ProvinBannerPdfInclude | null;
  /** Klienta PDF drukātie teksta lauki (plain): C10 iekšējo piezīmju pārbaudei. */
  clientTextFields?: readonly ClientPrintedTextField[] | null;
  /** 17.12 (D): sadales piedziņas sargs (tabula / kartē saglabātā verifikācija). */
  timing?: AiLintContext["timing"];
  /** 22.12: pasūtījuma aprēķini likumu pārbaudei (`buildLawOrderContext`). */
  order?: AiLintContext["order"];
  /** `false` - drukā tikai vienu sadaļu (dīlera / ASV PDF) bez 1. lapas kartītēm: kartīšu un tekstu nesalīdzina. */
  sections?: boolean;
};

function flag(
  id: string,
  message: string,
  sentence: string,
  level: FactCheckFlag["level"] = "E",
): FactCheckFlag {
  return { id, kind: "contradiction", level, message, sentence };
}

function parseKmFromDisplay(raw: string): number | null {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  const n = Number.parseInt(digits, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function sameDayMs(a: string, b: string): boolean {
  const ma = parseDotOrIsoDateToMs(a);
  const mb = parseDotOrIsoDateToMs(b);
  if (ma <= 0 || mb <= 0) return false;
  const da = new Date(ma);
  const db = new Date(mb);
  return (
    da.getUTCFullYear() === db.getUTCFullYear() &&
    da.getUTCMonth() === db.getUTCMonth() &&
    da.getUTCDate() === db.getUTCDate()
  );
}

export function csddMileageOnSameDate(csdd: CsddFormFields | null | undefined, date: string): string {
  if (!csdd || !date.trim()) return "";
  for (const r of csdd.mileageHistory ?? []) {
    if (!csddMileageRowHasData(r)) continue;
    if (sameDayMs(r.date, date) && r.odometer.trim()) return r.odometer.trim();
  }
  return "";
}

function mileageRowsFromInput(input: PdfSummaryInput) {
  return prepareUnifiedMileageDisplayRows(
    collectUnifiedMileageRows({
      csddForm: input.csddForm ?? undefined,
      autoRecordsBlock: input.autoRecordsBlock ?? undefined,
      oneautoBlock: input.oneautoBlock ?? undefined,
      ccVinBlock: input.ccVinBlock ?? null,
      asvBlock: input.asvBlock ?? null,
      manualVendorBlocks: input.manualVendorBlocks ?? undefined,
      citiAvotiBlock: input.citiAvoti ?? null,
      tirgusForm: input.tirgusForm ?? null,
      listingUrl: input.listingUrl ?? null,
    }),
  );
}

/**
 * C1-C4, C8 (arī komentāru brīdinājums), C9, C10, kartītes pret tekstiem (R8) un rollback pret galveni. Operatoram rāda pirms PDF.
 */
export function checkPrePdfContradictions(input: PrePdfContradictionInput): FactCheckFlag[] {
  const tiles =
    input.tiles ??
    buildPdfReportSummaryTiles(input.summaryInput, {
      manualBanners: input.manualBanners ?? null,
      pdfBannerInclude: input.pdfBannerInclude ?? null,
    });
  const rows = mileageRowsFromInput(input.summaryInput);
  const flags: FactCheckFlag[] = [];
  const mileageTile = tiles.find((t) => t.id === "mileage");
  const incidentsTile = tiles.find((t) => t.id === "incidents");
  const ownersTile = tiles.find((t) => t.id === "owners");

  const chartCount = countChartMileageReadings(rows);
  const headerCountMatch = mileageTile?.note.match(/(\d+)\s+ierakst/);
  const headerCount = headerCountMatch ? Number(headerCountMatch[1]) : null;
  if (mileageTile && headerCount != null && chartCount > 0 && headerCount !== chartCount) {
    flags.push(
      flag(
        "c1_header_count",
        `Galvenes ierakstu skaits (${headerCount}) nesakrīt ar grafika punktiem (${chartCount}).`,
        mileageTile.note,
      ),
    );
  }

  const activeRollback = hasActiveRollbackAnomaly(rows, input.overrides);
  if (mileageTile && /bez pretrunām/i.test(mileageTile.note) && activeRollback) {
    flags.push(
      flag(
        "c2_rollback_clean_header",
        "Galvenē ir „bez pretrunām”, bet datos ir nobraukuma kritums.",
        mileageTile.note,
      ),
    );
  }

  // 24.11 (Nils A): sludinājumā mazāk nekā fiksēts (operators nav atcēlis) - galvenē nedrīkst „bez pretrunām”.
  const activeListingBelow = activeListingBelowAnomalies(rows, input.overrides);
  if (mileageTile && /bez pretrunām/i.test(mileageTile.note) && activeListingBelow.length > 0) {
    flags.push(
      flag(
        "c2_listing_below_clean_header",
        "Galvenē ir „bez pretrunām”, bet sludinājumā norādīts mazāks nobraukums nekā agrāk fiksēts.",
        mileageTile.note,
      ),
    );
  }

  const newest = selectNewestChartMileageRow(rows);
  const headerKm = mileageTile ? parseKmFromDisplay(mileageTile.value) : null;
  const lastKm = newest ? parseOdometerKm(newest.odometer) : null;
  if (mileageTile && headerKm != null && lastKm != null && Math.abs(headerKm - lastKm) > 500) {
    flags.push(
      flag(
        "c3_header_km",
        `Galvenes nobraukums (${formatForensicsInt(headerKm)} km) nav pēdējais grafika punkts (${formatForensicsInt(lastKm)} km).`,
        mileageTile.value,
      ),
    );
  }

  const events =
    input.lifecycleEvents ??
    buildVehicleLifecycleEvents({
      csddForm: input.summaryInput.csddForm,
      autoRecordsBlock: input.summaryInput.autoRecordsBlock,
      oneautoBlock: input.summaryInput.oneautoBlock,
      ccVinBlock: input.summaryInput.ccVinBlock,
      asvBlock: input.summaryInput.asvBlock,
      manualVendorBlocks: input.summaryInput.manualVendorBlocks,
      manualLtabBlock: input.summaryInput.manualLtabBlock,
      citiAvoti: input.summaryInput.citiAvoti,
      tirgusForm: input.summaryInput.tirgusForm,
      listingUrl: input.summaryInput.listingUrl,
    });
  for (const e of events) {
    if (e.kind !== "inspection" || !e.sources.includes("CSDD")) continue;
    const csddKm = parseOdometerKm(csddMileageOnSameDate(input.summaryInput.csddForm, e.date));
    const eventKm = parseOdometerKm(e.odometer);
    if (csddKm != null && eventKm != null && Math.abs(csddKm - eventKm) > 50) {
      flags.push(
        flag(
          "c4_timeline_ta_km",
          `Laika līnijas TA ${e.date} rāda ${formatForensicsInt(eventKm)} km, CSDD nobraukuma vēsturē tajā datumā ${formatForensicsInt(csddKm)} km.`,
          `${e.date} ${e.title} ${e.odometer}`,
        ),
      );
    }
  }

  const classified = applyOdometerAnomalyOverrides(classifyOdometerAnomalies(rows), input.overrides);
  for (const a of classified) {
    const level: FactCheckFlag["level"] = a.class === "rollback" ? "E" : "W";
    flags.push({
      id: `odo_${a.class}_${a.key}`,
      kind: "contradiction",
      level,
      message:
        a.class === "listing_below"
          ? `${a.labelLv}: fiksēts ${formatForensicsInt(a.fromKm)} km (${a.fromDate}) → sludinājumā ${formatForensicsInt(a.toKm)} km (${a.toDate}), par ${formatForensicsInt(a.dropKm)} km mazāk. Ja tā nav pretruna - nobraukuma anomāliju panelī spied «Nav pretruna».`
          : `${a.labelLv}: ${formatForensicsInt(a.fromKm)} km (${a.fromDate}) → ${formatForensicsInt(a.toKm)} km (${a.toDate}), ${a.class === "typo_outlier" ? "starpība" : "kritums"} ${formatForensicsInt(a.dropKm)} km.`,
      sentence: `${a.toDate} ${formatForensicsInt(a.toKm)} km`,
    });
  }

  const loss = detectTotalLossFromPdfInput(input.summaryInput);
  const incidentsBlob = incidentsTile ? `${incidentsTile.value} ${incidentsTile.note}` : "";
  if (loss.found && incidentsTile && !headerMentionsTotalLoss(incidentsBlob)) {
    flags.push(
      flag(
        "c8_total_loss",
        "Avotos ir pilnīgs zaudējums / bojāeja, bet kopsavilkuma kartītē tas nav norādīts.",
        incidentsTile.value || "Negadījumi",
      ),
    );
  }

  // CARFAX u.c. PDF „Citi avoti” sadaļā: fakts ir avotā, tikai ne strukturētā rindā - nav pretruna.
  if (!loss.found && !detectTotalLossInSourceEvidence(input.summaryInput).found) {
    // Tikai komentārā (operatora / AI) minēts zaudējums: kartīti neieslēdz, bet operators to redz.
    const commentFields = input.clientTextFields ?? totalLossCommentFieldsFromInput(input.summaryInput);
    for (const m of findTotalLossCommentMentions(commentFields)) {
      flags.push(
        flag(
          "c8_total_loss_comment",
          `Komentārā „${m.label}” minēts norakstījums vai pilnīgs zaudējums („${m.quote}”), bet avotu datos tas nav - pārbaudi.`,
          `${m.label}: ${m.quote}`,
        ),
      );
    }
  }

  const changeCount = countVendorOwnershipChangeEvents(input.summaryInput.manualVendorBlocks);
  const lvEvents = (input.summaryInput.csddForm?.ownerRegistrationEvents ?? []).filter(
    (r) => r.date.trim() || r.label.trim(),
  ).length;
  if (ownersTile && /nav ierakstu/i.test(ownersTile.value) && (changeCount > 0 || lvEvents > 0)) {
    flags.push(
      flag(
        "c9_owners_empty",
        "Īpašnieku kartīte rāda „Nav ierakstu”, lai gan datos ir reģistrāciju maiņas.",
        ownersTile.value,
      ),
    );
  }

  // 26.12 (R8): 1. lapas kartītes pret teksta laukiem un avotu komentāriem.
  if (input.sections !== false) {
    const fields = (input.clientTextFields ?? []).map((f) => ({ field: f.field ?? "", label: f.label, text: f.text }));
    // Kā 1. lapā: tukšā kartīte («Nav datu») arī ir redzama; paslēptās - nē.
    const cards =
      input.tiles ??
      buildPdfReportSummaryTiles(input.summaryInput, {
        manualBanners: input.manualBanners ?? null,
        pdfBannerInclude: input.pdfBannerInclude ?? null,
        keepEmpty: true,
      });
    flags.push(...checkPdfSectionContradictions({ summaryInput: input.summaryInput, tiles: cards, events, fields }));
  }

  flags.push(...checkInternalNoteLeaks(input.clientTextFields));
  flags.push(
    ...checkAiCommentLint(input.clientTextFields, {
      totalLossFound: loss.found,
      isBev: /elektr|electric|\bBEV\b/i.test(input.summaryInput.csddForm?.fuelType ?? ""),
      timing: input.timing ?? null,
      order: input.order ?? null,
    }),
  );

  flags.sort((a, b) => (a.level === b.level ? 0 : a.level === "E" ? -1 : 1));
  return flags;
}
