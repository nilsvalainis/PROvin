import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const generate = vi.fn();
vi.mock("@/lib/admin-ai-dispatch", () => ({ adminGenerateExpertText: (o: unknown) => generate(o) }));
vi.mock("@/lib/admin-ai-order-context", () => ({ buildAiCommentGenerationContext: async () => "KONTEKSTS" }));
const stamps = vi.fn();
vi.mock("@/lib/ai-field-origin-store", () => ({ readFieldOriginStamps: () => stamps() }));

import { generateListingFieldCommentWithAi, withListingPhotoManualBase } from "@/lib/admin-ai-listing-field";
import { MANUAL_FACTS_KEPT_PREFIX, makeFieldOriginStamp } from "@/lib/ai-field-origin";
import { LISTING_PHOTO_NO_DEFECTS_TEXT } from "@/lib/admin-listing-photo-comment-presets";
import { applyClientWordingReplacements, findClientWordingHits } from "@/lib/provin-client-wording";
import { compactListingPhotoText, listingPhotoBodySentences, listingPhotoFindingSentences, listingPhotoKeepsFindings } from "@/lib/listing-photo-length";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";

const run = (extra: Record<string, unknown> = {}) =>
  generateListingFieldCommentWithAi({ sessionId: "cs_test", sourceBlocks: createDefaultSourceBlocks(), field: "photoAnalysis", ...extra } as never);

const LONG_CLEAN =
  "Virsbūves stāvoklis\nAttēlos virsbūve ir spīdīga un bez acīmredzamiem defektiem. Spraugas izskatās vienādas.\n\nSalons\nSēdekļi un stūre ir ar vecumam atbilstošu nolietojumu. Redzama panorāmas lūka.";
const LONG_DAMAGE =
  "Virsbūves stāvoklis\nAttēlos virsbūve ir spīdīga. Uz kreisā sliekšņa redzama rūsa.\n\nSalons\nSēdekļi ir ar nolietojumu. Aizmugurējā bamperī redzams skrāpējums. Redzama panorāmas lūka.";

beforeEach(() => {
  generate.mockReset();
  stamps.mockReset().mockResolvedValue({});
});

describe("AI foto analīze: 1-2 teikumi", () => {
  it("īss teksts - bez otra izsaukuma un bez virsraksta", async () => {
    generate.mockResolvedValue("Virsbūve\nVirsbūve bez acīmredzamiem defektiem. Salonā redzams vecumam atbilstošs nolietojums.");
    expect(await run()).toBe("Virsbūve bez acīmredzamiem defektiem. Salonā redzams vecumam atbilstošs nolietojums.");
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("garš teksts - vienreiz pārprasa; atradumi ir promptā un gala tekstā", async () => {
    const short = "Uz kreisā sliekšņa redzama rūsa, bet aizmugurējā bamperī - skrāpējums. Salonā redzams nolietojums.";
    generate.mockResolvedValueOnce(LONG_DAMAGE).mockResolvedValueOnce(short);
    expect(await run()).toBe(short);
    expect(generate).toHaveBeenCalledTimes(2);
    const p = (generate.mock.calls[1]![0] as { userPrompt: string }).userPrompt;
    expect(p).toContain("- Uz kreisā sliekšņa redzama rūsa.");
    expect(p).toContain("- Aizmugurējā bamperī redzams skrāpējums.");
  });

  it("īsākais variants pazaudē atradumu vai pusi - paliek sākotnējie veselie teikumi ar visiem atradumiem", async () => {
    const both = "Uz kreisā sliekšņa redzama rūsa. Aizmugurējā bamperī redzams skrāpējums.";
    for (const bad of ["Virsbūve ir kopta. Salonā nolietojums.", "Redzama rūsa un skrāpējums.", "Uz labā sliekšņa redzama rūsa. Aizmugurējā bamperī skrāpējums."]) {
      generate.mockReset().mockResolvedValueOnce(LONG_DAMAGE).mockResolvedValueOnce(bad);
      expect(await run()).toBe(both);
      expect(generate).toHaveBeenCalledTimes(2);
    }
  });

  it("pārprasīšana neizdodas: ar atradumiem - tie, bez atradumiem - pirmie divi veselie teikumi", async () => {
    generate.mockResolvedValueOnce(LONG_CLEAN).mockRejectedValueOnce(new Error("timeout"));
    expect(await run()).toBe("Attēlos virsbūve ir spīdīga un bez acīmredzamiem defektiem. Spraugas izskatās vienādas.");
  });

  it("trīs atradumi netiek nogriezti līdz diviem", () => {
    const t = "Uz jumta ir krusas pēdas. Priekšējais stikls ir ieplaisājis. Kreisais spogulis ir salauzts.";
    expect(compactListingPhotoText(t, null)).toBe(t);
  });

  it("noliegums, vispārīgas frāzes un datu bāzu ieraksti nav redzams bojājums", () => {
    for (const s of [
      "Bez skrāpējumiem, plaisām un rūsas.",
      "Nav redzami skrāpējumi, plaisas vai rūsa.",
      "Datos fiksēts neliels bojājums priekšējā bamperī 2019. gadā.",
      "Virsbūve bez acīmredzamiem defektiem.",
    ]) expect(listingPhotoFindingSentences(s), s).toEqual([]);
    expect(listingPhotoFindingSentences("Bez lieliem defektiem, taču uz kreisā sliekšņa redzama rūsa.")).toHaveLength(1);
    expect(listingPhotoKeepsFindings("Uz kreisā sliekšņa redzama rūsa.", "Rūsas uz kreisā sliekšņa nav.")).toBe(false);
  });

  it("pārdošanas konteksta laukam garuma ierobežojuma nav", async () => {
    generate.mockResolvedValue(LONG_CLEAN);
    const b = createDefaultSourceBlocks();
    b.listing_analysis = { ...b.listing_analysis, listingPasteRaw: "Pārdod auto" };
    expect(listingPhotoBodySentences(await run({ field: "listingSalesContext", sourceBlocks: b })).length).toBeGreaterThan(2);
    expect(generate).toHaveBeenCalledTimes(1);
  });
});

const MANUAL = "Priekšējais spārns ir citā tonī. Lukturis ir aizsvīdis. Salons ir tīrs. Stūre ir nodilusi.";

describe("ar roku rakstītu foto tekstu nekad neīsina", () => {
  it("AI saglabā visus teikumus un papildina - pieņem, otrreiz neprasa", async () => {
    generate.mockResolvedValue(`${MANUAL} Uz diska ir skrāpējums.`);
    expect(await run({ manualBasePlain: MANUAL, existingDraftPlain: MANUAL })).toContain(MANUAL);
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("AI īsina, pārfrāzē vai pieraksta eseju - lauks paliek neskarts", async () => {
    const essay = `${MANUAL} Viens ir. Divi ir. Trīs ir.`;
    for (const bad of ["Salons ir tīrs.", MANUAL.replace("nodilusi", "nolietota"), essay]) {
      generate.mockReset().mockResolvedValue(bad);
      await expect(run({ manualBasePlain: MANUAL, existingDraftPlain: MANUAL })).rejects.toThrow(MANUAL_FACTS_KEPT_PREFIX);
    }
  });

  it("pogas teksts + pierakstīts ar roku - nepazūd; tikai pogas teksts - paliek burtiski", async () => {
    const both = `${LISTING_PHOTO_NO_DEFECTS_TEXT} Labais spogulis ir ieplaisājis.`;
    await expect(run({ manualBasePlain: both, existingDraftPlain: both })).rejects.toThrow(MANUAL_FACTS_KEPT_PREFIX);
    expect(await run({ manualBasePlain: LISTING_PHOTO_NO_DEFECTS_TEXT, existingDraftPlain: LISTING_PHOTO_NO_DEFECTS_TEXT })).toBe(LISTING_PHOTO_NO_DEFECTS_TEXT);
    expect(generate).not.toHaveBeenCalled();
    expect(applyClientWordingReplacements(LISTING_PHOTO_NO_DEFECTS_TEXT)).toBe(LISTING_PHOTO_NO_DEFECTS_TEXT);
    expect(findClientWordingHits(LISTING_PHOTO_NO_DEFECTS_TEXT)).toEqual([]);
  });

  it("tiešais ✨ maršruts: nospiedums sakrīt = AI teksts; atšķiras, trūkst vai krātuve krīt = ar roku", async () => {
    const base = { sessionId: "cs_test", field: "photoAnalysis" as const, existingDraftPlain: MANUAL };
    const manualOf = async () => (await withListingPhotoManualBase(base as never) as { manualBasePlain?: string }).manualBasePlain;
    stamps.mockResolvedValue({ listing_photo: makeFieldOriginStamp(MANUAL) });
    expect(await manualOf()).toBeUndefined();
    stamps.mockResolvedValue({ listing_photo: makeFieldOriginStamp("Cits AI teksts.") });
    expect(await manualOf()).toBe(MANUAL);
    // AI jau reiz papildinājis Nila tekstu - paliek aizsargāts arī nākamajā FLASH MAX.
    stamps.mockResolvedValue({ listing_photo: makeFieldOriginStamp(MANUAL, "", { manualBase: true }) });
    expect(await manualOf()).toBe(MANUAL);
    stamps.mockResolvedValue({});
    expect(await manualOf()).toBe(MANUAL);
    stamps.mockRejectedValue(new Error("blob"));
    expect(await manualOf()).toBe(MANUAL);
  });
});
