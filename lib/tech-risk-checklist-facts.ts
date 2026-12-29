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
import { resolveServiceIntervals, type ServiceIntervalEntry } from "@/lib/kb-service-intervals";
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

/** KB diapazons `[min, max]` (piem. `timing_recommend_km: [180000, 210000]`). */
function kbRange(v: unknown): readonly [number, number] | null {
  if (!Array.isArray(v) || v.length < 1) return null;
  const a = Number(v[0]);
  const b = Number(v[v.length - 1]);
  return Number.isFinite(a) && Number.isFinite(b) && a > 0 && b >= a ? [a, b] : null;
}

/**
 * 29.12 (Nils): «ieteikumu intervāli» šim auto - kārba no identifikācijas / kanoniskās kārbas, zobsiksna un eļļas sūkņa
 * siksna no KB pēc dzinēja koda, DPF dīzelim. Skaitļi tikai no `kb-service-intervals.ts` tabulas un KB.
 */
export function serviceIntervalsForOrder(args: {
  engineCode: string;
  gearboxText: string;
  gearbox: CanonicalGearbox | null;
  fuelRaw: string;
}): ServiceIntervalEntry[] {
  const kb = args.engineCode.trim() ? findProvinKbEntry(args.engineCode) : null;
  const secondary = kb?.raw.timing_secondary;
  const inOil =
    Boolean(secondary) && typeof secondary === "object" && !Array.isArray(secondary)
      ? String((secondary as Record<string, unknown>).location ?? "") === "in_oil"
      : false;
  const timingDrive = resolveChecklistDrive(null, kb);
  return resolveServiceIntervals({
    gearboxText: [args.gearboxText, args.gearbox?.labelLv ?? "", ...(args.gearbox?.evidence ?? []).map((e) => e.raw)].join(" "),
    gearboxKind: args.gearbox?.conflict ? "unknown" : (args.gearbox?.kind ?? null),
    kbTimingRecommendKm: timingDrive === "belt" ? kbRange(kb?.raw.timing_recommend_km) : null,
    kbOilPumpBeltInOil: inOil,
    dieselDpf: classifyFuelKind(args.fuelRaw) === "diesel",
  });
}
