import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const generate = vi.fn();
vi.mock("@/lib/admin-ai-dispatch", () => ({
  adminGenerateExpertText: (opts: unknown) => generate(opts),
}));
const polish = vi.fn();
const fromNotes = vi.fn();
vi.mock("@/lib/manual-field-polish", () => ({ polishManualField: (a: unknown) => polish(a), writeFieldFromOwnNotes: (a: unknown) => fromNotes(a) }));
vi.mock("@/lib/admin-ai-order-context", () => ({
  buildAiCommentGenerationContext: async () => "KONTEKSTS",
}));

import { LISTING_PHOTO_NOT_SEEN_ERROR, generateListingFieldCommentWithAi } from "@/lib/admin-ai-listing-field";
import {
  LISTING_PHOTO_NO_DEFECTS_LEGACY_TEXT,
  LISTING_PHOTO_NO_DEFECTS_TEXT,
  applyListingPhotoNoDefectsTemplate,
} from "@/lib/admin-listing-photo-comment-presets";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";

function input(photoAnalysis: string) {
  const sourceBlocks = createDefaultSourceBlocks();
  sourceBlocks.listing_analysis = { ...sourceBlocks.listing_analysis, photoAnalysis };
  return { sessionId: "cs_test", sourceBlocks, field: "photoAnalysis" as const };
}

describe("✨ foto lauks ar operatora atzīmi „Nav vizuālo defektu”", () => {
  beforeEach(() => {
    generate.mockReset();
    polish.mockReset();
  });

  it("atgriež tieši Nila tekstu un modeli neizsauc", async () => {
    const out = await generateListingFieldCommentWithAi(input(applyListingPhotoNoDefectsTemplate("")) as never);
    expect(out).toBe(
      "Virspusēji izvērtējot sludinājuma fotogrāfijas, būtiski vizuālie defekti netika novēroti. Redzamas tikai deklarētajam vecumam un nobraukumam pieļaujamas lietošanas pazīmes.",
    );
    expect(generate).not.toHaveBeenCalled();
  });

  it("vecais pogas teksts laukā arī skaitās kā atzīme", async () => {
    const out = await generateListingFieldCommentWithAi(input(LISTING_PHOTO_NO_DEFECTS_LEGACY_TEXT) as never);
    expect(out).toBe(LISTING_PHOTO_NO_DEFECTS_TEXT);
    expect(generate).not.toHaveBeenCalled();
  });

  it("tukšam laukam modeli neizsauc (bildes neredz); ar roku rakstīto noslīpē (27.12)", async () => {
    await expect(generateListingFieldCommentWithAi(input("") as never)).rejects.toThrow(LISTING_PHOTO_NOT_SEEN_ERROR);
    expect(polish).not.toHaveBeenCalled();
    polish.mockResolvedValueOnce("Labais spārns ir citā tonī.");
    expect(await generateListingFieldCommentWithAi(input("labais sparns ir cita toni") as never)).toBe("Labais spārns ir citā tonī.");
    expect(polish).toHaveBeenCalledWith(expect.objectContaining({ manual: "labais sparns ir cita toni" }));
    polish.mockResolvedValueOnce(null);
    await expect(generateListingFieldCommentWithAi(input("labais sparns ir cita toni") as never)).rejects.toThrow("Ar roku labots lauks nav mainīts");
    expect(generate).not.toHaveBeenCalled();
  });

  it("tukšs lauks + ✨ logā ierakstīts teksts -> komentārs no tā (27.12)", async () => {
    fromNotes.mockResolvedValueOnce("Redzamas rūsas pazīmes.");
    expect(await generateListingFieldCommentWithAi({ ...input(""), photoOwnNotes: "ir redzamas rusas pazimes" } as never)).toBe("Redzamas rūsas pazīmes.");
    expect(fromNotes).toHaveBeenCalledWith(expect.objectContaining({ manual: "", notes: "ir redzamas rusas pazimes" }));
  });

  it("pārdošanas konteksts strādā kā līdz šim", async () => {
    generate.mockResolvedValue("Cena ir atbilstoša.");
    const i = input("");
    i.sourceBlocks.listing_analysis.listingPasteRaw = "Pārdod auto";
    expect(await generateListingFieldCommentWithAi({ ...i, field: "listingSalesContext" } as never)).toContain("Cena ir atbilstoša");
  });
});
