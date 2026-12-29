import "server-only";

/**
 * Risku pamatojuma DATU SIGNĀLI (Nils 29.12.2026): savāc no pasūtījuma un zināšanu bāzes faktus, pēc kuriem
 * `tech-risk-grounding.ts` lemj, vai sadaļa paliek. Deterministiski, bez AI. Kļūda signālu savākšanā
 * nedrīkst nogāzt ģenerēšanu - tad atgriež null (17.12 kārtība).
 */
import { mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { classifyFuelKind, extractLoadedPowertrainIdentity } from "@/lib/comment-powertrain-guard";
import type { CanonicalGearbox } from "@/lib/gearbox-kind-guard";
import type { TimingDriveFact } from "@/lib/unit-facts/timing-drive";
import type { TechnicalRiskIdentification } from "@/lib/admin-ai-technical-risk-map-types";
import type { DealerFacts } from "@/lib/admin-ai-dealer-facts";
import { buildOilIntervalSeriesForBlock } from "@/lib/oil-change-interval-chart";
import { sourceBlocksAreBev } from "@/lib/vehicle-bev-blocks";
import { dpfForeignInspectionLaw } from "@/lib/dpf-foreign-inspection-law";
import { particulateRiskFact } from "@/lib/csdd-inspection-emissions";
import { analyzeWinterSaltRust } from "@/lib/admin-ai-winter-salt-rust";
import { vehicleWrapSourceFacts } from "@/lib/vehicle-wrap-facts";
import { extractVehicleReportFingerprint } from "@/lib/admin-vehicle-report-fingerprint";
import {
  formatPowertrainKnowledgeForPrompt,
  kbComponentsOf,
  lookupPowertrainKnowledge,
  type PowertrainKnowledge,
} from "@/lib/powertrain-knowledge-lookup";
import type { RiskGroundSignals } from "@/lib/tech-risk-grounding";

export const GROUND_OIL_KM = 25_000;
export const GROUND_OIL_MONTHS = 24;

const AWD_RE = /4\s?motion|quattro|xdrive|4matic|4x4|awd|all[\s-]?wheel|pilnpiedziņ|allrad|haldex|q4\b/iu;
const TWO_WD_RE = /priekšpiedziņ|aizmugures\s+piedziņ|front[\s-]?wheel|rear[\s-]?wheel|\bfwd\b|\brwd\b|frontantrieb|heckantrieb/iu;

function num(raw: string | number | null | undefined): number | null {
  const n = Number(String(raw ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export type GroundSignalsInput = {
  sourceBlocks: WorkspaceSourceBlocks;
  vin?: string | null;
  notes?: string | null;
  identification?: TechnicalRiskIdentification | null;
  gearbox?: CanonicalGearbox | null;
  timing?: TimingDriveFact | null;
  engineCode?: string | null;
  dealerFacts?: Pick<DealerFacts, "rows"> | null;
  latestKm?: number | null;
  /** Avotu faktu brīfs / dīlera brīfs - mezgla minējumam datos. */
  dataText?: string;
};

/** Zināšanu meklēšana šim pasūtījumam (koda, ģimenes un aizstājēja secībā). */
export function lookupPowertrainKnowledgeForOrder(input: Pick<GroundSignalsInput, "sourceBlocks" | "vin" | "identification" | "engineCode">): PowertrainKnowledge {
  const blocks = mergeSourceBlocksWithDefaults(input.sourceBlocks);
  const fp = extractVehicleReportFingerprint(blocks, { vin: input.vin });
  const identity = extractLoadedPowertrainIdentity(input.sourceBlocks, { vin: input.vin });
  const id = input.identification;
  return lookupPowertrainKnowledge({
    engineCode: input.engineCode || id?.engine.value || identity.engineCode || fp.engineCode,
    engineCandidates: id?.engine.candidates ?? [],
    gearboxCode: id?.gearbox.value || fp.transmission || "",
    makeModel: fp.makeModel,
    fuel: classifyFuelKind(identity.fuelRaw || fp.fuelType),
    displacementCm3: num(fp.engineDisplacementCm3),
    powerKw: num(fp.enginePowerKw),
    year: fp.year,
    fingerprint: fp,
  });
}

/** Prompta bloks «atrasts pēc ģimenes» / IDENTIFIKĀCIJAS LAPA (tukšs, ja KB ir pēc precīza koda). */
export function powertrainKnowledgeBriefForOrder(
  input: Pick<GroundSignalsInput, "sourceBlocks" | "vin" | "identification" | "engineCode" | "gearbox" | "latestKm">,
): string {
  try {
    const blocks = mergeSourceBlocksWithDefaults(input.sourceBlocks);
    const fp = extractVehicleReportFingerprint(blocks, { vin: input.vin });
    const k = lookupPowertrainKnowledgeForOrder(input);
    const id = input.identification;
    return formatPowertrainKnowledgeForPrompt(k, {
      makeModel: fp.makeModel,
      firstRegistration: blocks.csdd.firstRegistration,
      year: fp.year,
      displacementCm3: num(fp.engineDisplacementCm3),
      powerKw: num(fp.enginePowerKw),
      fuelLv: blocks.csdd.fuelType || fp.fuelType,
      engineCode: k.engineCode || "",
      gearboxLabel: input.gearbox?.labelLv || "",
      gearboxCode: id?.gearbox.value || fp.transmission || "",
      drive: id?.drive?.value || "",
      latestKm: input.latestKm ?? null,
    });
  } catch (e) {
    console.warn("[tech-risk] powertrain_knowledge_failed", e instanceof Error ? e.message : e);
    return "";
  }
}

/** Signāli pamatojuma sargam; null, ja savākšana neizdevās. */
export function buildRiskGroundSignals(input: GroundSignalsInput): RiskGroundSignals | null {
  try {
    const blocks = mergeSourceBlocksWithDefaults(input.sourceBlocks);
    const identity = extractLoadedPowertrainIdentity(input.sourceBlocks, { vin: input.vin });
    const fp = extractVehicleReportFingerprint(blocks, { vin: input.vin });
    const bev = sourceBlocksAreBev(input.sourceBlocks);
    const fuel = bev ? "electric" : classifyFuelKind(identity.fuelRaw || fp.fuelType);
    const knowledge = lookupPowertrainKnowledgeForOrder(input);
    const kbTiming = knowledge.engineKb?.entry.raw.timing;
    const kbDrive =
      kbTiming && typeof kbTiming === "object" && !Array.isArray(kbTiming) ? String((kbTiming as Record<string, unknown>).type ?? "") : "";
    const timingDrive =
      input.timing?.status === "verified" && input.timing.drive
        ? input.timing.drive
        : kbDrive === "belt" || kbDrive === "chain" || kbDrive === "gears"
          ? kbDrive
          : null;
    const points = bev ? [] : buildOilIntervalSeriesForBlock(blocks.auto_records).points.filter((p) => p.kind !== "gap");
    const maxKm = Math.max(0, ...points.map((p) => p.intervalKm ?? 0));
    const maxMonths = Math.max(0, ...points.map((p) => p.intervalMonths ?? 0));
    const driveRaw = [input.identification?.drive?.value ?? "", fp.makeModel, fp.typeCode].join(" ");
    const awd = AWD_RE.test(driveRaw) ? true : TWO_WD_RE.test(input.identification?.drive?.value ?? "") ? false : null;
    const engineIdentified =
      Boolean((input.engineCode || identity.engineCode || "").trim()) ||
      (fuel !== "unknown" && (num(fp.engineDisplacementCm3) != null || num(fp.enginePowerKw) != null));
    const rust = analyzeWinterSaltRust({ csdd: blocks.csdd, sourceBlocks: input.sourceBlocks });
    return {
      fuel,
      gearbox: input.gearbox ?? null,
      gearboxCode: input.identification?.gearbox.value || fp.transmission || "",
      timingDrive: bev ? null : timingDrive,
      secondaryDrive: Boolean(knowledge.engineKb?.entry.raw.timing_secondary),
      awd,
      engineIdentified,
      kbComponents: kbComponentsOf(knowledge),
      latestKm: input.latestKm ?? null,
      oilIntervalData: points.length > 0,
      longOilIntervals: maxKm >= GROUND_OIL_KM || maxMonths >= GROUND_OIL_MONTHS,
      dpfForeignInspection: dpfForeignInspectionLaw(blocks.csdd).status === "applies",
      csddParticulate: particulateRiskFact(blocks.csdd) != null,
      rustExposure: rust.required,
      wrapFilm: vehicleWrapSourceFacts({ sourceBlocks: input.sourceBlocks, notes: input.notes }).length > 0,
      hasDealerData: input.dealerFacts ? input.dealerFacts.rows.length > 0 : undefined,
      dataText: input.dataText ?? "",
    };
  } catch (e) {
    console.warn("[tech-risk] ground_signals_failed", e instanceof Error ? e.message : e);
    return null;
  }
}
