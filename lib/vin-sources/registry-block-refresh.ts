/**
 * Reģistra avota bloks (mnt.ee, lkf.ee, tjekbil, car.info) pēc operatora «Pārskenēt» (03.12).
 *
 * Problēma: viena avota pārskenēšana atjaunoja tikai VIN SCAN rindu, bet pasūtījuma bloks palika ar
 * veco (piem. kļūdaini parsētu) nobraukumu un piezīmēm. Tagad bloks tiek atjaunots no jaunajiem datiem.
 *
 * Operatora labojumi: katrs automātikas ieraksts saglabā lauku nospiedumus (`autoFingerprint`).
 * Ja lauka vērtība vairs neatbilst nospiedumam - to ir labojis operators, un pārskenēšana to atstāj.
 * Komentārs, AI konteksts un foto vienmēr ir operatora - tos nekad nemaina.
 * Vecajiem blokiem (bez nospieduma) atjauno visus automātikas laukus; iepriekšējā versija paliek
 * melnraksta revīzijā (izsaucējs raksta ar `forceRevision`).
 */
import {
  VIN_REGISTRY_AUTO_FIELDS,
  repairVinRegistryBlock,
  type VinRegistryAutoField,
  type VinRegistryBlockState,
} from "@/lib/admin-source-blocks";
import { normalizeUnknownDayDatesInText } from "@/lib/clean-date-str";

export const VIN_REGISTRY_AUTO_FIELD_LABELS: Record<VinRegistryAutoField, string> = {
  mileage: "Nobraukums",
  incidents: "Negadījumi",
  timeline: "Hronoloģija",
  ownersSummary: "Īpašnieki",
  statusRecords: "Statusa ieraksti",
  rawUnprocessedData: "RAW dati",
  autoNotes: "Piezīmes",
};

function normText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return normalizeUnknownDayDatesInText(raw)
    .replace(/[\u0000-\u001F\u007F﻿]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Lauka vērtība salīdzināmā formā: teksts bez atstarpju atšķirībām, rindas bez tukšajām un secības. */
function canonicalFieldValue(block: VinRegistryBlockState, field: VinRegistryAutoField): string {
  const v = (block as Record<string, unknown>)[field];
  if (Array.isArray(v)) {
    return v
      .map((row) => {
        if (!row || typeof row !== "object") return "";
        const o = row as Record<string, unknown>;
        const cells = Object.keys(o)
          .sort()
          .map((k) => `${k}=${normText(o[k])}`);
        return cells.some((c) => !c.endsWith("=")) ? cells.join("|") : "";
      })
      .filter(Boolean)
      .sort()
      .join("\n");
  }
  return normText(v);
}

/** FNV-1a 32 bit -> base36 (īss, deterministisks, strādā gan serverī, gan pārlūkā). */
function shortHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

export function vinRegistryFieldFingerprint(block: VinRegistryBlockState, field: VinRegistryAutoField): string {
  return shortHash(canonicalFieldValue(block, field));
}

/** Automātikas ierakstītam blokam pieliek nospiedumus visiem automātikas laukiem. */
export function withVinRegistryAutoFingerprint(block: VinRegistryBlockState): VinRegistryBlockState {
  const fp: Partial<Record<VinRegistryAutoField, string>> = {};
  for (const f of VIN_REGISTRY_AUTO_FIELDS) fp[f] = vinRegistryFieldFingerprint(block, f);
  return { ...block, autoFingerprint: fp };
}

/** Lauki, ko operators labojis pēc pēdējās automātiskās ielases. Bez nospieduma - neviens (nevar zināt). */
export function vinRegistryManuallyEditedFields(block: VinRegistryBlockState): VinRegistryAutoField[] {
  const fp = block.autoFingerprint;
  if (!fp) return [];
  return VIN_REGISTRY_AUTO_FIELDS.filter((f) => typeof fp[f] === "string" && fp[f] !== vinRegistryFieldFingerprint(block, f));
}

export type VinRegistryRefreshOutcome = {
  block: VinRegistryBlockState;
  /** Atjaunotie lauki (vērtība no jaunās ielases). */
  replaced: VinRegistryAutoField[];
  /** Operatora labotie lauki, kas palika neskarti. */
  kept: VinRegistryAutoField[];
};

/**
 * `fetched` - jaunās ielases bloks (`vinSourceResultToBlock`). Atgriež atjaunoto bloku: automātikas lauki
 * no jaunās ielases, izņemot operatora labotos; komentārs / AI / foto - no esošā bloka.
 */
export function refreshVinRegistryBlock(
  current: VinRegistryBlockState,
  fetched: VinRegistryBlockState,
  nowIso: string,
  message: string,
): VinRegistryRefreshOutcome {
  const cur = repairVinRegistryBlock(current);
  const fresh = withVinRegistryAutoFingerprint(repairVinRegistryBlock(fetched));
  const kept = vinRegistryManuallyEditedFields(cur);
  const replaced = VIN_REGISTRY_AUTO_FIELDS.filter((f) => !kept.includes(f));
  const next: Record<string, unknown> = { ...cur };
  const fp: Partial<Record<VinRegistryAutoField, string>> = { ...(fresh.autoFingerprint ?? {}) };
  for (const f of VIN_REGISTRY_AUTO_FIELDS) {
    if (kept.includes(f)) {
      // Operatora vērtība paliek, un vecais nospiedums paliek - lauks arī turpmāk skaitās labots.
      fp[f] = cur.autoFingerprint?.[f] ?? fp[f];
      continue;
    }
    next[f] = (fresh as Record<string, unknown>)[f];
  }
  const block = repairVinRegistryBlock({
    ...(next as VinRegistryBlockState),
    comments: cur.comments,
    aiContextRaw: cur.aiContextRaw,
    photos: cur.photos ?? [],
    photoGroups: cur.photoGroups ?? [],
    fetchedAt: fresh.fetchedAt || nowIso,
    fetchMessage: message.slice(0, 400),
    autoFingerprint: fp,
    refreshedAt: nowIso,
    refreshKeptFields: kept,
  });
  return { block, replaced, kept };
}
