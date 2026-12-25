import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const generate = vi.fn();
vi.mock("@/lib/admin-ai-dispatch", () => ({
  adminGenerateExpertText: (opts: unknown) => generate(opts),
}));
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
  beforeEach(() => generate.mockReset());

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

  it("25.12: bez bildēm modeli neizsauc nekad - ne tukšam laukam, ne ar roku rakstītam, ne pogas tekstam ar piebildi", async () => {
    const extra = `${LISTING_PHOTO_NO_DEFECTS_TEXT} Labais spogulis ir ieplaisājis.`;
    for (const t of ["", "Labais spārns ir citā tonī.", extra]) {
      await expect(generateListingFieldCommentWithAi(input(t) as never)).rejects.toThrow(LISTING_PHOTO_NOT_SEEN_ERROR);
    }
    expect(generate).not.toHaveBeenCalled();
  });

  it("pārdošanas konteksts strādā kā līdz šim", async () => {
    generate.mockResolvedValue("Cena ir atbilstoša.");
    const i = input("");
    i.sourceBlocks.listing_analysis.listingPasteRaw = "Pārdod auto";
    expect(await generateListingFieldCommentWithAi({ ...i, field: "listingSalesContext" } as never)).toContain("Cena ir atbilstoša");
  });
});
