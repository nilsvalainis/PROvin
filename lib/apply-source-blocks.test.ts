import { describe, expect, it, vi } from "vitest";

import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { mergeRequestSourceBlocksOverStored, sourceBlocksRequestMissingKeys } from "@/lib/apply-source-blocks";

/** Saglabātais melnraksts ar nopirktiem dīlera datiem un ar roku rakstītu LTAB komentāru (izdomāti dati). */
function storedBlocks() {
  const b = createDefaultSourceBlocks();
  b.auto_records = {
    ...b.auto_records,
    serviceWorks: [{ date: "14.03.2019", odometer: "48 411", location: "Autohaus Musterstadt", works: "Eļļas maiņa" }],
  };
  b.ltab = { ...b.ltab, comments: "Ar roku: izziņa pārbaudīta" } as typeof b.ltab;
  return b;
}

describe("«Ievietot» maršruti: bloks, kura pieprasījumā nav, netiek iztukšots", () => {
  it("bez sourceBlocks - visi bloki no saglabātā melnraksta (auto_records nepazūd)", () => {
    expect(sourceBlocksRequestMissingKeys(undefined)).toContain("auto_records");
    const out = mergeRequestSourceBlocksOverStored(undefined, storedBlocks());
    expect(out.auto_records.serviceWorks?.[0]?.works).toBe("Eļļas maiņa");
    expect((out.ltab as { comments?: string }).comments).toBe("Ar roku: izziņa pārbaudīta");
  });

  it("daļējs pieprasījums: esošie bloki no pieprasījuma, trūkstošie no melnraksta", () => {
    const req = { carvertical: { ...createDefaultSourceBlocks().carvertical, mileagePasteRaw: "jauns" } };
    expect(sourceBlocksRequestMissingKeys(req)).not.toContain("carvertical");
    const out = mergeRequestSourceBlocksOverStored(req, storedBlocks());
    expect(out.carvertical.mileagePasteRaw).toBe("jauns");
    expect(out.auto_records.serviceWorks?.[0]?.works).toBe("Eļļas maiņa");
  });

  it("pilns pieprasījums (admin lapa) uzvar - arī apzināti iztukšots bloks paliek tukšs", () => {
    const req = createDefaultSourceBlocks();
    expect(sourceBlocksRequestMissingKeys(req)).toEqual([]);
    const out = mergeRequestSourceBlocksOverStored(req, storedBlocks());
    expect((out.auto_records.serviceWorks ?? []).filter((r) => r.works)).toEqual([]);
  });

  it("nav melnraksta - noklusējuma bloki kā līdz šim", () => {
    const out = mergeRequestSourceBlocksOverStored({}, null);
    expect(out.auto_records).toEqual(createDefaultSourceBlocks().auto_records);
  });
});

const readOrderDraft = vi.fn();
vi.mock("@/lib/admin-order-draft-store", () => ({ readOrderDraft: (id: string) => readOrderDraft(id) }));

describe("resolveApplySourceBlocks", () => {
  it("pilns pieprasījums melnrakstu nelasa; trūkstošs bloks - lasa; lasīšanas kļūda netiek apklusināta", async () => {
    const { resolveApplySourceBlocks } = await import("@/lib/apply-source-blocks-server");
    readOrderDraft.mockReset();
    await resolveApplySourceBlocks("cs_test_1", createDefaultSourceBlocks());
    expect(readOrderDraft).not.toHaveBeenCalled();

    readOrderDraft.mockResolvedValueOnce({ workspace: { sourceBlocks: storedBlocks() } });
    const out = await resolveApplySourceBlocks("cs_test_1", undefined);
    expect(out.auto_records.serviceWorks?.[0]?.works).toBe("Eļļas maiņa");

    readOrderDraft.mockReset();
    await resolveApplySourceBlocks("cs_test_1", { ltab: createDefaultSourceBlocks().ltab }, ["ltab"]);
    expect(readOrderDraft).not.toHaveBeenCalled();

    readOrderDraft.mockRejectedValueOnce(new Error("blob down"));
    await expect(resolveApplySourceBlocks("cs_test_1", {})).rejects.toThrow("blob down");
  });
});
