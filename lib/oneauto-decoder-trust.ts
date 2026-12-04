/**
 * 03.12 (Lexus JTHADAAD205Z00030): OneAuto VIN Decoder (Cartell) deva «NX 350H», bet auto ir LEXUS LM 350h
 * (mnt.ee). VIN Decoder modelis nāk no VIN šablona, ne no konkrētā auto - tas nedrīkst pārrakstīt ticamākus
 * avotus. Prioritāte: OE (VIN Lookup / Build Sheet) un reģistri (CSDD, mnt.ee u.c.) > VIN Decoder.
 * Konfliktā modeli no Decoder neaizpilda un adminā rāda neitrālu atzīmi «avoti nesakrīt».
 * Tīrs modulis (pārlūks un serveris).
 */

import { buildOneautoDisplay, type OneautoProductId } from "@/lib/oneauto-catalog";
import { oneautoPowertrainToVehicleInfo, type AutoRecordsOneautoIngest } from "@/lib/oneauto-to-auto-records";

export type RegistryModelCandidate = { source: string; value: string };

type RegistryLikeBlocks = {
  csdd?: { makeModel?: string } | null;
} & Partial<Record<"mnt_ee" | "lkf_ee" | "tjekbil" | "carinfo", { ownersSummary?: string } | null | undefined>>;

const REGISTRY_LABELS: Record<"mnt_ee" | "lkf_ee" | "tjekbil" | "carinfo", string> = {
  mnt_ee: "mnt.ee",
  lkf_ee: "lkf.ee",
  tjekbil: "tjekbil.dk",
  carinfo: "car.info",
};

/** Reģistru modeļi: CSDD «Marka, modelis», ārvalstu reģistru «… reģ. nr. / modelis: 420ATH - LEXUS LM350H». */
export function registryModelCandidates(blocks: RegistryLikeBlocks | null | undefined): RegistryModelCandidate[] {
  if (!blocks) return [];
  const out: RegistryModelCandidate[] = [];
  const csdd = (blocks.csdd?.makeModel ?? "").trim();
  if (csdd) out.push({ source: "CSDD", value: csdd });
  for (const key of Object.keys(REGISTRY_LABELS) as (keyof typeof REGISTRY_LABELS)[]) {
    const summary = blocks[key]?.ownersSummary ?? "";
    for (const line of summary.split("\n")) {
      const m = line.match(/modelis:\s*(?:[A-Z0-9]{2,10}\s+-\s+)?(.+)$/iu);
      const v = m?.[1]?.trim();
      if (v) {
        out.push({ source: REGISTRY_LABELS[key], value: v.slice(0, 120) });
        break;
      }
    }
  }
  return out;
}

function compact(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Modeļa sērija (NX, LM, X5, A4) ir reģistra modeļa vārdu sākumā? Neskaidros gadījumos - «sakrīt». */
function seriesMatchesRegistry(series: string, registry: string): boolean {
  const s = compact(series);
  if (!/^[A-Z][A-Z0-9]{0,4}$/.test(s)) return true;
  const words = registry
    .toUpperCase()
    .split(/[\s/,-]+/)
    .map(compact)
    .filter(Boolean);
  return words.some((w) => w.startsWith(s) || (w.length >= 2 && s.startsWith(w)));
}

export type DecoderModelConflict = {
  decoder: string;
  registry: RegistryModelCandidate;
  /** Ko VIN Decoder ierakstītu laukos (lai agrāk ierakstītu nepareizo vērtību varētu noņemt). */
  values: { model: string; modelSeries: string };
};

/**
 * VIN Decoder modelis pret reģistriem. `null` - nav konflikta (vai nav ar ko salīdzināt, vai modeli deva OE).
 */
export function oneautoDecoderModelConflict(
  ingest: Pick<AutoRecordsOneautoIngest, "results"> | null | undefined,
  registry: readonly RegistryModelCandidate[],
): DecoderModelConflict | null {
  if (!ingest || registry.length === 0) return null;
  const payload = (id: OneautoProductId) => {
    const r = ingest.results[id];
    return r?.ok === true ? r.payload : undefined;
  };
  const decoderPayload = payload("vin_decoder");
  if (decoderPayload == null) return null;
  const oe = oneautoPowertrainToVehicleInfo(
    buildOneautoDisplay({ oe_vin_lookup: payload("oe_vin_lookup"), oe_build_sheet: payload("oe_build_sheet") }).powertrain,
  ).vehicleInfo;
  // OE (konkrētā auto) modelis ir ticams - Decoder tad nav noteicošais.
  if ((oe.modelSeries ?? "").trim() || (oe.model ?? "").trim()) return null;
  const dec = oneautoPowertrainToVehicleInfo(buildOneautoDisplay({ vin_decoder: decoderPayload }).powertrain).vehicleInfo;
  const series = (dec.modelSeries ?? "").trim();
  if (!series) return null;
  const hit = registry.find((c) => !seriesMatchesRegistry(series, c.value));
  if (!hit) return null;
  const model = (dec.model ?? "").trim();
  return { decoder: [series, model].filter(Boolean).join(" · "), registry: hit, values: { model, modelSeries: series } };
}

/** Atzīme adminā (neitrāli). */
export function oneautoDecoderConflictText(c: DecoderModelConflict): string {
  return `Modelis: avoti nesakrīt - VIN Decoder «${c.decoder}», ${c.registry.source} «${c.registry.value}». No VIN Decoder nav aizpildīts.`;
}
