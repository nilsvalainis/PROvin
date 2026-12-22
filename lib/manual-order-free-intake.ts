import "server-only";

/**
 * Manuāls pasūtījums (admins ieraksta VIN / sludinājuma saiti): tā pati bezmaksas ielase, ko Stripe pasūtījumam
 * dara webhook - CSDD API un, ja ir saite, sludinājums. Pēc tam VIN SCAN jau ar CSDD numurzīmi un 1. reģ. datumu.
 * Nekā maksas: bez maksas captcha, TheCarApi, izziņām, LTAB / e.csdd un ārzemju reģistru blokiem.
 */
import { computeFreeSourceSeed } from "@/lib/admin-free-source-seed";
import {
  isSafeOrderDraftSessionId,
  patchOrderDraft,
  readOrderDraft,
  upsertOrderDraftAutoIngest,
} from "@/lib/admin-order-draft-store";
import type { OrderDraftWorkspaceBody } from "@/lib/admin-order-draft-types";
import { plainTextLen } from "@/lib/admin-cleared-fields";
import { createDefaultSourceBlocks, mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { orderAutoIntakeScanInputFromCsdd } from "@/lib/order-auto-intake-core";
import { isPlaceholderVin, isPlausibleListingUrl, isValidVin, normalizeVin } from "@/lib/order-field-validation";
import { runOrderFreeVinScan } from "@/lib/order-vin-scan-run";

const LOG = "[manual-order-intake]";
/** Bloki, ko šī ielase drīkst aizpildīt. */
const INTAKE_BLOCKS = ["csdd", "tirgus", "listing_analysis"] as const;

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Vai laukā ir saturs (noklusējuma tukšām rindām ir tikai ģenerēts `id`). */
function hasContent(v: unknown): boolean {
  if (typeof v === "string") return plainTextLen(v) > 0;
  if (typeof v === "number" || v === true) return true;
  if (Array.isArray(v)) return v.some(hasContent);
  if (v && typeof v === "object") return Object.entries(v).some(([k, x]) => k !== "id" && hasContent(x));
  return false;
}

/** Ielases lauki virs jaunākā bloka; ko operators pa to laiku aizpildījis, to nepārraksta. */
function overlaySeeded(before: object, seeded: object, fresh: object): Record<string, unknown> {
  const b = before as Record<string, unknown>;
  const s = seeded as Record<string, unknown>;
  const out = { ...fresh } as Record<string, unknown>;
  for (const f of Object.keys(s)) {
    if (!same(s[f], b[f]) && (same(out[f], b[f]) || !hasContent(out[f]))) out[f] = s[f];
  }
  return out;
}

/** Ieraksta tikai šīs ielases blokus, pa laukiem. */
async function writeSeededBlocks(sessionId: string, before: WorkspaceSourceBlocks, seeded: WorkspaceSourceBlocks): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const draft = await readOrderDraft(sessionId);
    const workspace: OrderDraftWorkspaceBody = draft?.workspace ?? {
      sourceBlocks: createDefaultSourceBlocks(),
      iriss: "",
      apskatesPlāns: "",
      tehniskoRiskuAnalize: "",
      cenasAtbilstiba: "",
      previewConfirmed: false,
    };
    const fresh = mergeSourceBlocksWithDefaults(workspace.sourceBlocks);
    const sourceBlocks = {
      ...fresh,
      ...Object.fromEntries(INTAKE_BLOCKS.map((k) => [k, overlaySeeded(before[k], seeded[k], fresh[k])])),
    };
    const res = await patchOrderDraft(
      sessionId,
      { workspace: { ...workspace, sourceBlocks } },
      draft?.workspaceRevision ? { expectedWorkspaceRevision: draft.workspaceRevision } : {},
    );
    if (res.ok) return;
    if (res.error !== "stale_revision") {
      console.warn(LOG, "draft write failed", { sessionId: sessionId.slice(-8), error: res.error });
      return;
    }
  }
}

async function seedCsddAndListing(sessionId: string, vin: string, listingUrl: string): Promise<void> {
  const draft = await readOrderDraft(sessionId);
  const before = mergeSourceBlocksWithDefaults(draft?.workspace?.sourceBlocks);
  const seeded = await computeFreeSourceSeed(before, { vin, listingUrl, csddAndListingOnly: true });
  if (seeded.changed) await writeSeededBlocks(sessionId, before, seeded.blocks);
  // Izlaistās daļas («skip») nepārraksta agrākās ielases statusu.
  const parts = Object.fromEntries(Object.entries(seeded.parts).filter(([, v]) => v && v !== "skip"));
  await upsertOrderDraftAutoIngest(sessionId, {
    at: new Date().toISOString(),
    parts: { ...(draft?.autoIngest?.parts ?? {}), ...parts },
  });
}

export async function runManualOrderFreeIntake(
  sessionId: string,
  input: { vin?: string | null; listingUrl?: string | null; /** Mainīta tikai saite - VIN SCAN jau ir. */ skipVinScan?: boolean },
): Promise<void> {
  if (!isSafeOrderDraftSessionId(sessionId)) return;
  const vinRaw = normalizeVin(input.vin ?? "");
  const vin = isValidVin(vinRaw) && !isPlaceholderVin(vinRaw) ? vinRaw : "";
  const draft = await readOrderDraft(sessionId).catch(() => null);
  const urlRaw = (input.listingUrl ?? draft?.orderEdits?.listingUrl ?? "").trim();
  const listingUrl = urlRaw && isPlausibleListingUrl(urlRaw) ? urlRaw : "";

  if (vin || listingUrl) {
    await seedCsddAndListing(sessionId, vin, listingUrl).catch((err) => {
      console.error(LOG, "seed failed", err instanceof Error ? err.message : "unknown");
    });
  }
  if (!vin || input.skipVinScan) return;
  const after = await readOrderDraft(sessionId).catch(() => null);
  const scan = orderAutoIntakeScanInputFromCsdd(mergeSourceBlocksWithDefaults(after?.workspace?.sourceBlocks).csdd);
  const r = await runOrderFreeVinScan(sessionId, {
    vin,
    listingUrl: listingUrl || null,
    plates: scan.plates,
    firstRegDate: scan.firstRegDate,
  });
  console.info(LOG, "vin scan", { sessionId: sessionId.slice(-8), ...r });
}
