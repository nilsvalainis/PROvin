import "server-only";

/**
 * Tehnisko risku kontrolsaraksta DATI (Nils 29.12.2026): savāc faktus no pasūtījuma (dzinēja kods, kārba, nobraukums,
 * eļļas intervāli) un no KB (otrā siksna), un nodod tīrajam `tech-risk-checklist.ts`.
 */
import { mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { buildOilIntervalSeriesForBlock } from "@/lib/oil-change-interval-chart";
import { classifyFuelKind } from "@/lib/comment-powertrain-guard";
import { sourceBlocksAreBev } from "@/lib/vehicle-bev-blocks";
import { findProvinKbEntry, type ProvinKbEntry } from "@/lib/provin-kb";
import type { CanonicalGearbox } from "@/lib/gearbox-kind-guard";
import { buildTechRiskChecklist, type ChecklistDrive, type TechRiskChecklistInput } from "@/lib/tech-risk-checklist";
import type { TimingDriveFact } from "@/lib/unit-facts/timing-drive";

function driveOf(v: unknown): ChecklistDrive | null {
  return v === "belt" || v === "chain" || v === "gears" ? v : null;
}

/** Gāzu sadales piedziņa: verificēta tabula pirmā, tad KB `timing.type`. */
export function resolveChecklistDrive(timing: TimingDriveFact | null, kb: ProvinKbEntry | null): ChecklistDrive | null {
  if (timing?.status === "verified" && timing.drive) return timing.drive;
  const t = kb?.raw.timing;
  return t && typeof t === "object" && !Array.isArray(t) ? driveOf((t as Record<string, unknown>).type) : null;
}

/** Otrā piedziņa no KB (`timing_secondary` + `timing_secondary_status`). */
export function resolveChecklistSecondary(kb: ProvinKbEntry | null): TechRiskChecklistInput["secondaryDrive"] {
  const s = kb?.raw.timing_secondary;
  if (!s || typeof s !== "object" || Array.isArray(s)) return null;
  const label = String((s as Record<string, unknown>).component ?? "").trim();
  if (!label) return null;
  return { label, confirmed: String(kb?.raw.timing_secondary_status ?? "").toLowerCase() === "verified" };
}

export function techRiskChecklistInputFromOrder(args: {
  sourceBlocks: WorkspaceSourceBlocks;
  engineCode: string;
  timing: TimingDriveFact | null;
  gearbox: CanonicalGearbox;
  latestKm: number | null;
  fuelRaw: string;
}): TechRiskChecklistInput {
  const blocks = mergeSourceBlocksWithDefaults(args.sourceBlocks);
  const bev = sourceBlocksAreBev(args.sourceBlocks);
  const kb = args.engineCode.trim() ? findProvinKbEntry(args.engineCode) : null;
  const fuel = classifyFuelKind(args.fuelRaw);
  const points = bev ? [] : buildOilIntervalSeriesForBlock(blocks.auto_records).points;
  return {
    engineCode: args.engineCode,
    timingDrive: bev ? null : resolveChecklistDrive(args.timing, kb),
    secondaryDrive: bev ? null : resolveChecklistSecondary(kb),
    gearbox: args.gearbox.kind,
    diesel: fuel === "unknown" ? null : fuel === "diesel",
    latestKm: args.latestKm,
    oilIntervals: points.filter((p) => p.kind !== "gap").map((p) => ({ km: p.intervalKm ?? null, months: p.intervalMonths ?? null })),
  };
}

export function buildTechRiskChecklistForOrder(args: Parameters<typeof techRiskChecklistInputFromOrder>[0]) {
  return buildTechRiskChecklist(techRiskChecklistInputFromOrder(args));
}
