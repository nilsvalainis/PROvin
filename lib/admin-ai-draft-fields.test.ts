import { describe, expect, it } from "vitest";
import { aiDraftFieldFromAiUrl, withoutManualSentences } from "@/lib/admin-ai-draft-fields";

describe("ai draft revisions", () => {
  it("maps ✨ URLs to field keys", () => {
    expect(aiDraftFieldFromAiUrl("/api/admin/ai/technical-risk-analysis")).toBe("technical_risks");
    expect(aiDraftFieldFromAiUrl("/api/admin/ai/summary-analysis")).toBe("summary");
    expect(aiDraftFieldFromAiUrl("/api/admin/ai/unknown")).toBeNull();
  });

  it("AI papildinātā laukā cilvēka teikums neskaitās AI teksts", () => {
    expect(withoutManualSentences("AI teikums par kārbu. Mans teikums par turbīnu. Jauns AI teikums.", "AI teikums par kārbu. Mans teikums par turbīnu.", "AI teikums par kārbu.")).toBe(
      "AI teikums par kārbu.\nJauns AI teikums.",
    );
  });
});
