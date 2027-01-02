/**
 * Radara dzinēja atlase: kW saraksts + tilpuma diapazons (Volvo radari A un B, Nils 30.12.2026).
 * Izsoles kW filtrē tikai diapazonu, tāpēc precīzo sarakstu un tilpumu atlasa pie mums.
 * Tilpums zināms (auto lapa / kartīte) - obligāti jāatbilst. Nav zināms - izmanto klasi («2.0»), virsrakstu un Euro klasi;
 * ja tilpumu tomēr nevar zināt, auto paliek ar atzīmi. Klientu pasūtījumus šis neskar (tikai radaru avoti ar `spec`).
 */

import { IRISS_POWER_ROUNDING_KW } from "@/lib/iriss-criteria-tolerance";
import { parseIrissCriteriaV1 } from "@/lib/iriss-criteria-types";
import {
  listingFirstYear,
  litersOfCc,
  titleEngineLiters,
  type IrissEngineCheck,
} from "@/lib/iriss-listings-engine-cc";
import { resolveListingPowerKw, shouldExcludeIrissListing, type IrissListingExcludeFields } from "@/lib/iriss-listings-exclude-rules";
import type { IrissRadarRead } from "@/lib/iriss-listings-types";
import { irissPowerKwMatches, parseIrissPowerKwFieldSpec, type IrissPowerKwRange } from "@/lib/iriss-power-kw-spec";

export type IrissRadarSpec = {
  /** null = kW saraksta nav (der jebkurš kW, ko jau atlasa saites diapazons). */
  kwRanges: IrissPowerKwRange[] | null;
  ccFrom: number | null;
  ccTo: number | null;
};

export type IrissRadarVehicle = IrissListingExcludeFields & {
  fuel?: string | null;
  engineLiters?: number | null;
  engineCcSource?: "detail" | "card";
  engineCheck?: IrissEngineCheck;
};

export type IrissRadarVerdict = { keep: boolean; check: IrissEngineCheck | null };

/** Radara kritērijs -> atlases specifikācija. null = parasts radars (nekas nemainās). */
export function irissRadarSpecFromCriteria(raw: unknown): IrissRadarSpec | null {
  const criteria = parseIrissCriteriaV1(raw);
  const f = criteria?.filters.find((x) => x.enabled) ?? criteria?.filters[0];
  if (!f) return null;
  const ccFrom = f.ccFrom.value;
  const ccTo = f.ccTo.value;
  const spec = parseIrissPowerKwFieldSpec(f.kwFrom.manual) ?? parseIrissPowerKwFieldSpec(f.kwTo.manual);
  const list = spec && spec.ranges.length > 1 ? spec.ranges : null;
  if (ccFrom == null && ccTo == null && !list) return null;
  const kwFrom = f.kwFrom.value;
  const kwTo = f.kwTo.value;
  const kwRanges: IrissPowerKwRange[] | null = list ?? (kwFrom != null || kwTo != null ? [[kwFrom, kwTo]] : null);
  return { kwRanges, ccFrom, ccTo };
}

const PLUG_IN_RE = /\bplug-?in\b|\bphev\b|twin engine|\bD6\b/i;

/** Pirms tilpuma noskaidrošanas: vai auto vispār kandidāts, un kāda atzīme tam pienākas. */
export function irissRadarVerdict(v: IrissRadarVehicle, spec: IrissRadarSpec): IrissRadarVerdict {
  const drop: IrissRadarVerdict = { keep: false, check: null };
  if (PLUG_IN_RE.test(`${v.title ?? ""} ${v.fuel ?? ""}`)) return drop;
  const kw = resolveListingPowerKw(v);
  if (spec.kwRanges && kw != null && !irissPowerKwMatches(kw, spec.kwRanges, IRISS_POWER_ROUNDING_KW)) return drop;
  if (spec.ccFrom == null && spec.ccTo == null) return { keep: true, check: null };

  if (v.engineCc != null) {
    const low = spec.ccFrom != null && v.engineCc < spec.ccFrom;
    const high = spec.ccTo != null && v.engineCc > spec.ccTo;
    return low || high ? drop : { keep: true, check: null };
  }
  const liters = v.engineLiters ?? titleEngineLiters(v.title);
  if (liters != null) {
    const lo = litersOfCc(spec.ccFrom ?? spec.ccTo!);
    const hi = litersOfCc(spec.ccTo ?? spec.ccFrom!);
    if (liters < lo || liters > hi) return drop;
  }
  const isVolvo = /\bvolvo\b/i.test(`${v.manufacturer ?? ""} ${v.title ?? ""}`);
  if (kw != null && Math.abs(kw - 110) <= IRISS_POWER_ROUNDING_KW) return { keep: true, check: "check_110" };
  const year = listingFirstYear(v);
  if (isVolvo && kw != null && Math.abs(kw - 100) <= IRISS_POWER_ROUNDING_KW && year != null && year <= 2011) {
    return { keep: true, check: "check_100" };
  }
  return { keep: true, check: liters != null ? null : "cc_unknown" };
}

export type IrissRadarDetail = { engineCc: number | null; emissionStandard: string };

export type IrissRadarApplyContext = {
  /** Auto lapas nolasīšana (relejs). Nav = tikai to, kas jau zināms. */
  lookup?: (v: { id: string; platform: string; externalId: string; stockNumber?: string; detailUrl: string }) => Promise<IrissRadarDetail | null>;
  /** Lapa jau lasīta iepriekš (arī ja tilpuma tajā nebija) - otrreiz nelasa. */
  alreadyRead?: (id: string, platform: string) => boolean;
  /** Cik auto lapas drīkst nolasīt šajā palaišanā (kopīgs visiem radariem). */
  budget: { left: number };
  /** Vai vēl ir laiks nākamajai lapai. */
  canContinue?: () => boolean;
};

type ApplyVehicle = IrissRadarVehicle & { id: string; platform: string; externalId: string; stockNumber?: string; detailUrl: string };

export const IRISS_RADAR_READS_KEEP_DAYS = 30;
/** Lapa bez tilpuma: pēc tik dienām pamēģina vēlreiz. */
export const IRISS_RADAR_EMPTY_READ_RETRY_DAYS = 3;
const IRISS_RADAR_READS_MAX = 2000;

/** Iepriekšējie + jaunie lapu nolasījumi: jaunākais uzvar, vecos un tukšos ar laiku aizmirst. */
export function mergeIrissRadarReads(previous: readonly IrissRadarRead[], current: readonly IrissRadarRead[], nowMs: number): IrissRadarRead[] {
  const byId = new Map<string, IrissRadarRead>();
  for (const r of [...previous, ...current]) {
    const ageDays = (nowMs - Date.parse(r.at)) / 86_400_000;
    const keepDays = r.engineCc != null || r.emissionStandard ? IRISS_RADAR_READS_KEEP_DAYS : IRISS_RADAR_EMPTY_READ_RETRY_DAYS;
    if (!(ageDays <= keepDays)) continue;
    byId.set(r.id, r);
  }
  return [...byId.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, IRISS_RADAR_READS_MAX);
}

/**
 * Radara atlase vienam sarakstam. Auto lapu lasa tikai neskaidriem kandidātiem (110 kW un Euro 6 jau izmests
 * pirms tam), tikai Auto1 un Openlane; rezultāts paliek auto ierakstā (`engineCc`), tāpēc nākamreiz netiek lasīts.
 */
export async function applyIrissRadarEngine<T extends ApplyVehicle>(vehicles: readonly T[], spec: IrissRadarSpec, ctx: IrissRadarApplyContext): Promise<T[]> {
  const out: T[] = [];
  for (const original of vehicles) {
    let v = original;
    if (shouldExcludeIrissListing(v)) continue;
    let verdict = irissRadarVerdict(v, spec);
    if (!verdict.keep) continue;
    const canRead = v.engineCc == null && verdict.check != null && (v.platform === "auto1" || v.platform === "openline") && !ctx.alreadyRead?.(v.id, v.platform);
    if (canRead && ctx.lookup && ctx.budget.left > 0 && (ctx.canContinue?.() ?? true)) {
      ctx.budget.left -= 1;
      const detail = await ctx.lookup(v).catch(() => null);
      if (detail && (detail.engineCc != null || detail.emissionStandard)) {
        v = {
          ...v,
          ...(detail.engineCc != null ? { engineCc: detail.engineCc, engineCcSource: "detail" as const } : {}),
          ...(detail.emissionStandard ? { emissionStandard: detail.emissionStandard } : {}),
        };
        if (shouldExcludeIrissListing(v)) continue;
        verdict = irissRadarVerdict(v, spec);
        if (!verdict.keep) continue;
      }
    }
    out.push(verdict.check ? { ...v, engineCheck: verdict.check } : v.engineCheck ? { ...v, engineCheck: undefined } : v);
  }
  return out;
}
