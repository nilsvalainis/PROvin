import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const readOrderDraft = vi.fn();
const patchOrderDraft = vi.fn();
vi.mock("@/lib/admin-order-draft-store", () => ({
  readOrderDraft: (...a: unknown[]) => readOrderDraft(...a),
  patchOrderDraft: (...a: unknown[]) => patchOrderDraft(...a),
}));

import { createDefaultSourceBlocks, type VinRegistryBlockState } from "@/lib/admin-source-blocks";
import { applyVinSourceRescanToOrderDraft } from "@/lib/order-vin-scan-block-refresh";
import { parseOrderVinScanRecord, sameOrderVinScanRecord } from "@/lib/order-vin-scan";
import { vinSourceResultToBlock } from "@/lib/vin-sources/to-block";
import { emptyVinSourceResult, type VinSourceFetchResult } from "@/lib/vin-sources/types";

/** Viltoti dati. */
const VIN = "TESTVIN0MNT000002";
const SESSION = "cs_test_fake_rescan_0001";
const NOW = new Date("2026-12-03T12:05:00.000Z");

function mnt(km: string, notes: string[] = []): VinSourceFetchResult {
  return {
    ...emptyVinSourceResult("mnt_ee", VIN, "Atrasts Igaunijas reģistrā (1 nobraukuma ieraksti)"),
    found: true,
    mileage: [{ date: "2024-05-10", odometer: km, country: "Igaunija", origin: "Transpordiamet" }],
    notes,
    fetchedAt: NOW.toISOString(),
  };
}

function draftWith(block: VinRegistryBlockState, rev = 7) {
  return {
    workspaceRevision: rev,
    workspace: {
      sourceBlocks: { ...createDefaultSourceBlocks(), mnt_ee: block },
      iriss: "",
      apskatesPlāns: "",
      tehniskoRiskuAnalize: "",
      cenasAtbilstiba: "",
      previewConfirmed: true,
    },
  };
}

describe("applyVinSourceRescanToOrderDraft", () => {
  beforeEach(() => {
    readOrderDraft.mockReset();
    patchOrderDraft.mockReset();
  });

  it("atjauno mnt_ee bloku, saglabā operatora labotās piezīmes, raksta ar revīziju un revīzijas pārbaudi", async () => {
    const auto = vinSourceResultToBlock(mnt("9999999", ["Auto piezīme"]));
    readOrderDraft.mockResolvedValue(draftWith({ ...auto, autoNotes: "Operatora piezīme", comments: "Komentārs" }));
    patchOrderDraft.mockResolvedValue({ ok: true, workspaceRevision: 8 });

    const out = await applyVinSourceRescanToOrderDraft(SESSION, "mnt_ee", mnt("123456"), NOW);

    expect(out.applied).toBe(true);
    expect(out.kept).toEqual(["autoNotes"]);
    expect(out.note).toMatch(/^Bloks atjaunots \d{2}:\d{2} · manuāli labotie lauki saglabāti: Piezīmes$/);
    expect(patchOrderDraft).toHaveBeenCalledTimes(1);
    const [sid, patch, opts] = patchOrderDraft.mock.calls[0]!;
    expect(sid).toBe(SESSION);
    expect(opts).toEqual({ expectedWorkspaceRevision: 7, forceRevision: true });
    const block = patch.workspace.sourceBlocks.mnt_ee as VinRegistryBlockState;
    expect(block.mileage[0]!.odometer).toBe("123456");
    expect(block.autoNotes).toBe("Operatora piezīme");
    expect(block.comments).toBe("Komentārs");
    expect(block.refreshedAt).toBe(NOW.toISOString());
    expect(patch.workspace.previewConfirmed).toBe(true);
    // Citi bloki netiek aiztikti.
    expect(patch.workspace.sourceBlocks.lkf_ee).toEqual(createDefaultSourceBlocks().lkf_ee);
  });

  it("avots VIN neatrada - bloku nemaina un melnrakstu neraksta", async () => {
    const out = await applyVinSourceRescanToOrderDraft(
      SESSION,
      "mnt_ee",
      emptyVinSourceResult("mnt_ee", VIN, "mnt.ee relejs noildza - atver pārlūkā vai skenē vēlreiz"),
      NOW,
    );
    expect(out.applied).toBe(false);
    expect(out.note).toMatch(/^Bloks nav mainīts - mnt.ee relejs noildza/);
    expect(readOrderDraft).not.toHaveBeenCalled();
    expect(patchOrderDraft).not.toHaveBeenCalled();
  });

  it("stale_revision - pārlasa un mēģina vēlreiz (operators tikko saglabāja)", async () => {
    readOrderDraft
      .mockResolvedValueOnce(draftWith(vinSourceResultToBlock(mnt("1")), 3))
      .mockResolvedValueOnce(draftWith(vinSourceResultToBlock(mnt("1")), 4));
    patchOrderDraft.mockResolvedValueOnce({ ok: false, error: "stale_revision" }).mockResolvedValueOnce({ ok: true });
    const out = await applyVinSourceRescanToOrderDraft(SESSION, "mnt_ee", mnt("2"), NOW);
    expect(out.applied).toBe(true);
    expect(patchOrderDraft).toHaveBeenCalledTimes(2);
    expect(patchOrderDraft.mock.calls[1]![2]).toEqual({ expectedWorkspaceRevision: 4, forceRevision: true });
  });

  it("blockRefresh ieraksts iztur VIN SCAN ieraksta parsēšanu un salīdzināšanu", () => {
    const rec = {
      at: NOW.toISOString(),
      vin: VIN,
      status: "done",
      indicators: [],
      blockRefresh: { sourceId: "mnt_ee", at: NOW.toISOString(), applied: true, kept: ["autoNotes"], note: "Bloks atjaunots 14:05" },
    };
    const parsed = parseOrderVinScanRecord(rec)!;
    expect(parsed.blockRefresh).toEqual(rec.blockRefresh);
    expect(sameOrderVinScanRecord(parsed, { ...parsed, blockRefresh: undefined })).toBe(false);
    expect(parseOrderVinScanRecord({ ...rec, blockRefresh: { at: "x" } })!.blockRefresh).toBeUndefined();
  });
});
