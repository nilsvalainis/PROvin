import { LKF_IN_TRAFFIC_REGISTRY, LKF_IN_TRAFFIC_REGISTRY_NOTE, MNT_NOT_FOUND } from "@/lib/vin-sources/estonia-parse";
import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";

/**
 * 09.12: lkf.ee (OCTA) auto atpazīst («on liiklusregistris registreeritud»), bet mnt.ee (Transpordiamet) publiskajā
 * meklēšanā ieraksta nav. Tas ir pretruna, nevis vienkārši «auto ir Igaunijas satiksmes reģistrā».
 */
export const EE_REGISTRY_CONTRADICTION_NOTE =
  "PRETRUNA: Igaunijas apdrošināšanas reģistrs (lkf.ee) auto atpazīst, bet Transpordiamet (mnt.ee) publiskajā meklēšanā ieraksta nav - datums, numurs un nobraukums Igaunijā nav pieejami.";

type EeBlock = { fetchMessage?: string; rawUnprocessedData?: string; autoNotes?: string } | null | undefined;

export function lkfBlockConfirmsEstonianRegistry(b: EeBlock): boolean {
  if (!b) return false;
  return (
    LKF_IN_TRAFFIC_REGISTRY.test(b.rawUnprocessedData ?? "") ||
    (b.autoNotes ?? "").includes(LKF_IN_TRAFFIC_REGISTRY_NOTE) ||
    (b.autoNotes ?? "").includes(EE_REGISTRY_CONTRADICTION_NOTE)
  );
}

export function mntBlockSaysNotFound(b: EeBlock): boolean {
  if (!b) return false;
  return (
    MNT_NOT_FOUND.test(b.rawUnprocessedData ?? "") ||
    /nav Igaunijas transportlīdzekļu reģistrā/i.test(b.fetchMessage ?? "")
  );
}

export function hasEstoniaRegistryContradiction(blocks: Pick<WorkspaceSourceBlocks, "mnt_ee" | "lkf_ee">): boolean {
  return lkfBlockConfirmsEstonianRegistry(blocks.lkf_ee) && mntBlockSaysNotFound(blocks.mnt_ee);
}

/**
 * Ja ir pretruna - lkf.ee piezīmē «auto ir Igaunijas satiksmes reģistrā» aizstāj ar pretrunas tekstu (idempotenti).
 * Citādi bloki netiek mainīti (tas pats objekts).
 */
export function applyEstoniaRegistryContradiction<T extends WorkspaceSourceBlocks>(blocks: T): T {
  if (!hasEstoniaRegistryContradiction(blocks)) return blocks;
  const lkf = blocks.lkf_ee;
  const lines = (lkf.autoNotes ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.includes(EE_REGISTRY_CONTRADICTION_NOTE)) return blocks;
  const rest = lines.filter((l) => l !== LKF_IN_TRAFFIC_REGISTRY_NOTE);
  return { ...blocks, lkf_ee: { ...lkf, autoNotes: [...rest, EE_REGISTRY_CONTRADICTION_NOTE].join("\n") } };
}
