import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: vi.fn(async () => true),
}));
vi.mock("@/lib/admin-ai-polish-lv", () => ({
  getGroqApiKeyFromEnv: () => "test-key",
  analyzeListingPasteForSalesContextWithGroq: vi.fn(async () => "Analīze"),
}));

import { POST } from "@/app/api/ai/analyze/route";

describe("POST /api/ai/analyze", () => {
  it("nederīgs JSON -> 400", async () => {
    const res = await POST(
      new Request("https://www.provin.lv/api/ai/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "",
      }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "invalid_json" });
  });

  it("analīzes kļūda neatgriež iekšēju detail", async () => {
    const { analyzeListingPasteForSalesContextWithGroq } = await import("@/lib/admin-ai-polish-lv");
    vi.mocked(analyzeListingPasteForSalesContextWithGroq).mockRejectedValueOnce(new Error("Groq upstream secret detail"));
    const res = await POST(
      new Request("https://www.provin.lv/api/ai/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: "Sludinājuma teksts ar pietiekamu garumu." }),
      }),
    );
    expect(res.status).toBe(502);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({ error: "analysis_failed" });
  });
});