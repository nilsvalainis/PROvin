import { describe, expect, it } from "vitest";
import {
  INTERMEDIARY_REPLACEMENT_SENTENCE,
  detectIntermediaryImport,
  findSellerHistoryAsks,
  rewriteSellerHistoryAsks,
} from "@/lib/intermediary-import-guard";
import { applyExpertFieldGuards } from "@/lib/ai-expert-field-guards";
import { AI_STYLE_CANON_SHARED } from "@/lib/provin-style-canon";
import { AI_INSPECTION_RECOMMENDATIONS_SYSTEM, AI_SUMMARY_ANALYSIS_SYSTEM, AI_SELLER_ANALYSIS_SYSTEM } from "@/lib/admin-ai-prompts";

const VIVARO_CONTEXT = `Opel Vivaro. Pirmā reģistrācija Slovēnijā 2011. gadā. Servisa ieraksti Vācijā 2014-2018.
CSDD: transportlīdzeklis Latvijā nav reģistrēts. Sludinājumu ievietojis autoplacis (pārdevējs: tirgotājs).
AutoDNA: 2014. gadā priekšējās daļas remonts.`;

const PRIVATE_CONTEXT = `Opel Vivaro. Reģistrēts Latvijā kopš 2011. gada. Pārdevējs: privātpersona, ilggadējs īpašnieks.`;

describe("detectIntermediaryImport", () => {
  it("Vivaro: Slovēnija + Vācija, LV neregistrēts, autoplacis -> starpnieku ķēde", () => {
    expect(detectIntermediaryImport(VIVARO_CONTEXT)).toBe(true);
  });
  it("privātpersona-ilggadējs īpašnieks -> nē", () => {
    expect(detectIntermediaryImport(PRIVATE_CONTEXT)).toBe(false);
  });
  it("tikai vairākas valstis bez tirgotāja un LV neregistrēta -> nē", () => {
    expect(detectIntermediaryImport("Reģistrēts Vācijā un Zviedrijā, tagad Latvijā 2015. gadā.")).toBe(false);
  });
  it("tirgotājs + LV pirmā reģistrācija nesen + 2 valstis -> jā", () => {
    expect(
      detectIntermediaryImport("Pārdevējs: autosalons. Pirmā reģistrācija Latvijā 2026. gadā. Vācija, Beļģija.", new Date("2026-12-17")),
    ).toBe(true);
  });
});

describe("rewriteSellerHistoryAsks", () => {
  const bad =
    "Ieteicams pajautāt pārdevējam par 2014. gada priekšējās daļas remontu un tā apjomu. Jāpārbauda šuves un spraugas.";

  it("Vivaro: jautājums par 2014. gada remontu tiek pārrakstīts uz fizisku pārbaudi + dokumentiem", () => {
    const out = applyExpertFieldGuards(bad, { sourceText: VIVARO_CONTEXT });
    expect(out).toContain(INTERMEDIARY_REPLACEMENT_SENTENCE);
    expect(out).toContain("Jāpārbauda šuves un spraugas.");
    expect(out).not.toMatch(/pajautāt pārdevējam/);
  });

  it("privātpersonai-ilggadējam īpašniekam jautāt drīkst - teksts nemainās", () => {
    expect(applyExpertFieldGuards(bad, { sourceText: PRIVATE_CONTEXT })).toBe(bad);
  });

  it("lūgums uzrādīt dokumentus un jautājums par pašreizējo stāvokli paliek", () => {
    const ok =
      "Lūdziet pārdevējam uzrādīt ārzemju reģistrācijas apliecību un servisa grāmatiņu. Pajautājiet pārdevējam, vai ir otrā atslēga.";
    expect(rewriteSellerHistoryAsks(ok, true)).toBe(ok);
  });

  it("vairāki šādi teikumi: aizvietojums tikai vienreiz, pārējie izmesti", () => {
    const text =
      "Lūdziet pārdevējam paskaidrot 2014. gada remontu. Vaicājiet pārdevējam par negadījumu Vācijā.";
    const out = rewriteSellerHistoryAsks(text, true);
    expect(out).toBe(INTERMEDIARY_REPLACEMENT_SENTENCE);
    expect(findSellerHistoryAsks(out)).toEqual([]);
  });

  it("ir idempotents", () => {
    const once = rewriteSellerHistoryAsks(bad, true);
    expect(rewriteSellerHistoryAsks(once, true)).toBe(once);
  });

  it("bez starpnieka karoga neko nemaina", () => {
    expect(rewriteSellerHistoryAsks(bad, false)).toBe(bad);
  });
});

describe("prompti satur STARPNIEKU ĶĒDE noteikumu", () => {
  it("kopīgais kanons un klātienes / kopsavilkuma / pārdevēja prompti", () => {
    expect(AI_STYLE_CANON_SHARED).toContain("STARPNIEKU ĶĒDE");
    for (const p of [AI_INSPECTION_RECOMMENDATIONS_SYSTEM, AI_SUMMARY_ANALYSIS_SYSTEM, AI_SELLER_ANALYSIS_SYSTEM]) {
      expect(p).toContain("STARPNIEKU ĶĒDE");
      expect(p).toContain("ārzemju reģistrācijas apliecība");
    }
  });
});
