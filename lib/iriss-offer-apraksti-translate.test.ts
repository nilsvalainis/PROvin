import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { adminGenerateTextWithVocabulary } = vi.hoisted(() => ({
  adminGenerateTextWithVocabulary: vi.fn(async (_opts: unknown) => "Tulkots."),
}));

vi.mock("@/lib/admin-ai-dispatch", () => ({
  adminGenerateTextWithVocabulary,
}));

import {
  IRISS_APRAKSTI_TRANSLATE_ONLY_RULE,
  translateOfferAprakstiTextLv,
} from "@/lib/iriss-offer-apraksti-translate";
import { UNTRUSTED_DATA_RULE } from "@/lib/ai-untrusted-data";

describe("translateOfferAprakstiTextLv", () => {
  it("norobežo avota tekstu un sistēmā ir tulkošanas noteikumi", async () => {
    adminGenerateTextWithVocabulary.mockClear();
    await translateOfferAprakstiTextLv("Wenn man um Kurven fährt");
    expect(adminGenerateTextWithVocabulary).toHaveBeenCalledTimes(1);
    const call = adminGenerateTextWithVocabulary.mock.calls[0]?.[0] as {
      systemInstruction: string;
      userPrompt: string;
    };
    expect(call.systemInstruction).toContain(UNTRUSTED_DATA_RULE);
    expect(call.systemInstruction).toContain(IRISS_APRAKSTI_TRANSLATE_ONLY_RULE);
    expect(call.userPrompt).toContain('<data source="izsoles-apraksts">');
    expect(call.userPrompt).not.toMatch(/=== OPERATORA KOMANDAS/);
  });
});