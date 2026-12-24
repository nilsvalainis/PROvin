import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { isUnsupportedSellerReviewClaim, stripUnsupportedSellerReviewClaims } from "@/lib/seller-review-claims-guard";

const NO_DATA = "Pārdod SIA Paraugs Auto, Rīga. Dīzelis, 2016. gads.";

describe("pārdevēja portrets: atsauksmes tikai no datiem (23.12)", () => {
  it.each([
    "Google vērtējums ap 4,5 no 5.",
    "Uzņēmumam ir 4.8/5 zvaigznes.",
    "Sistemātiskas sūdzības nav konstatētas.",
    "Publiski pieejamajos avotos negatīvas atsauksmes nav atrastas.",
    "Klientu atsauksmes pārsvarā ir pozitīvas.",
    "Sudzibas.lv ierakstu par uzņēmumu nav.",
    "Pārdevējam ir laba reputācija.",
    "Pārbaudi dokumentus, jo atsauksmēs konstatētas problēmas.",
  ])("bez datiem izņem: %s", (s) => expect(isUnsupportedSellerReviewClaim(s, NO_DATA)).toBe(true));

  it.each([
    "Pārdevējs ir auto tirgotājs Rīgā.",
    "Pirms darījuma ieteicams izlasīt uzņēmuma atsauksmes.",
    "Tehniskās apskates novērtējums ir 1.",
    "Sludinājumā norādīts 4,5 l motors.",
    "Atslēgas ir 2 no 2.",
    "Izsoles lapā auto stāvoklis ir 4 no 5.",
    "Auto ir labā stāvoklī, vērtējums par virsbūvi jāveic klātienē.",
  ])("neaiztiek: %s", (s) => expect(isUnsupportedSellerReviewClaim(s, NO_DATA)).toBe(false));

  it("datos esošu vērtējumu patur, citu skaitli - nē", () => {
    const data = "Mūsu Google vērtējums ir 4.8 no 5 (120 atsauksmes).";
    expect(isUnsupportedSellerReviewClaim("Sludinājumā norādīts Google vērtējums 4,8 no 5.", data)).toBe(false);
    expect(isUnsupportedSellerReviewClaim("Google vērtējums ap 4,5 no 5.", data)).toBe(true);
    // Atsauksmes datos nepamato apgalvojumu par sūdzībām.
    expect(isUnsupportedSellerReviewClaim("Sūdzības nav konstatētas.", data)).toBe(true);
    expect(isUnsupportedSellerReviewClaim("Piezīmēs minēta viena sūdzība.", "Operators: 1 sūdzība par atmaksu")).toBe(false);
  });

  it("izņem tikai teikumu; tukšu rindkopu - ar virsrakstu", () => {
    const text = [
      "Pārdevējs\nSIA Paraugs Auto ir tirgotājs Rīgā. Google vērtējums ap 4,5 no 5. Adrese norādīta sludinājumā.",
      "Atsauksmes\nSistemātiskas sūdzības nav konstatētas. Atsauksmes ir pozitīvas.",
      "Ko darīt\nLūdz servisa dokumentus.",
    ].join("\n\n");
    expect(stripUnsupportedSellerReviewClaims(text, NO_DATA)).toBe(
      "Pārdevējs\nSIA Paraugs Auto ir tirgotājs Rīgā. Adrese norādīta sludinājumā.\n\nKo darīt\nLūdz servisa dokumentus.",
    );
    expect(stripUnsupportedSellerReviewClaims("Kas pārdod\n\nTirgotājs.\n\nPublikā telpā\n\nSūdzību nav.", NO_DATA)).toBe("Kas pārdod\n\nTirgotājs.");
    const clean = "Pārdevējs\nPrivātpersona.\n\nKo darīt\nLūdz dokumentus.";
    expect(stripUnsupportedSellerReviewClaims(clean, NO_DATA)).toBe(clean);
  });
});

const ai = vi.hoisted(() => ({ generate: vi.fn(), context: vi.fn() }));
vi.mock("@/lib/admin-ai-dispatch", () => ({ adminGenerateTextWithWebSearch: ai.generate }));
vi.mock("@/lib/admin-ai-order-context", () => ({ buildAiCommentGenerationContext: ai.context }));

describe("pārdevēja portreta ģenerēšana", () => {
  const OLD = "SIA Paraugs Auto ir tirgotājs. Google vērtējums ap 4,5 no 5.";
  const run = async (over: { paste?: string; operatorNotes?: string } = {}) => {
    const { generateSellerAnalysisWithAi } = await import("@/lib/admin-ai-seller");
    const sourceBlocks = createDefaultSourceBlocks();
    sourceBlocks.listing_analysis = { ...sourceBlocks.listing_analysis, listingPasteRaw: over.paste ?? NO_DATA, sellerPortrait: OLD };
    return generateSellerAnalysisWithAi({
      sessionId: "order_x", vin: null, listingUrl: null, customerName: null, notes: null, sourceBlocks,
      extraSellerName: "SIA Paraugs Auto", operatorNotes: over.operatorNotes,
    });
  };
  beforeEach(() => {
    ai.context.mockReset().mockResolvedValue("KONTEKSTS");
    ai.generate.mockReset().mockResolvedValue(`${OLD} Sistemātiskas sūdzības nav konstatētas.`);
  });

  it("AI izdomātais vērtējums līdz tekstam nenonāk, arī ja tas bija vecajā melnrakstā", async () => {
    expect(await run()).toBe("SIA Paraugs Auto ir tirgotājs.");
    // Vecais portrets nav «dati» arī AI kontekstā.
    expect(ai.context.mock.calls[0]![0].sourceBlocks.listing_analysis.sellerPortrait).toBe("");
    const prompt = ai.generate.mock.calls[0]![0].userPrompt as string;
    expect(prompt).not.toContain("4,5 no 5");
  });

  it("operatora piezīmē vai sludinājumā dots vērtējums paliek", async () => {
    expect(await run({ operatorNotes: "Google vērtējums 4,5 no 5, skatīts šodien" })).toBe(OLD);
    expect(await run({ paste: `${NO_DATA} Mums ir 4.5/5 Google atsauksmēs!` })).toBe(OLD);
  });
});
