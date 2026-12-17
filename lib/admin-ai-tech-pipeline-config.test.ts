import { describe, expect, it } from "vitest";
import {
  allowCostBands,
  isTechRiskV2Enabled,
  parseAnthropicComponentsFromOperatorNotes,
  resolveTechRiskV2Tiers,
} from "@/lib/admin-ai-tech-pipeline-config";
import { isGeminiAdminTier } from "@/lib/ai-admin-model-tier";

function env(partial: Record<string, string>): NodeJS.ProcessEnv {
  return { NODE_ENV: "test", ...partial } as NodeJS.ProcessEnv;
}

describe("tech risk v2 config", () => {
  it("is off unless TECH_RISK_V2=1", () => {
    expect(isTechRiskV2Enabled(env({}))).toBe(false);
    expect(isTechRiskV2Enabled(env({ TECH_RISK_V2: "0" }))).toBe(false);
    expect(isTechRiskV2Enabled(env({ TECH_RISK_V2: "1" }))).toBe(true);
  });

  it("keeps cost bands off by default", () => {
    expect(allowCostBands(env({}))).toBe(false);
    expect(allowCostBands(env({ ALLOW_COST_BANDS: "1" }))).toBe(true);
  });

  it("noklusējums (Smart): karte + QA Gemini 2.5 Pro, teksts Flash; bez Claude (Nils 17.12, A)", () => {
    for (const sel of [null, "gemini-flash"] as const) {
      const t = resolveTechRiskV2Tiers(sel, env({}));
      expect(t.facts).toBe("gemini");
      expect(t.qa).toBe("gemini");
      expect(t.lv).toBe("gemini-flash");
      expect(t.anthropicComponentsTier).toBeNull();
    }
  });

  it("kartes solis vairs NAV gemini-flash pēc noklusējuma (vecā kļūda)", () => {
    expect(resolveTechRiskV2Tiers(null, env({})).facts).not.toBe("gemini-flash");
  });

  it("env TECH_RISK_V2_MAP_TIER=gemini-flash - atpakaļceļš bez koda; Claude vērtība env neder", () => {
    expect(resolveTechRiskV2Tiers(null, env({ TECH_RISK_V2_MAP_TIER: "gemini-flash" })).facts).toBe("gemini-flash");
    expect(resolveTechRiskV2Tiers(null, env({ TECH_RISK_V2_MAP_TIER: "opus" })).facts).toBe("gemini");
  });

  it("Gemini 2.5 Pro izvēle -> visi soļi Pro", () => {
    expect(resolveTechRiskV2Tiers("gemini", env({}))).toEqual({
      facts: "gemini",
      lv: "gemini",
      qa: "gemini",
      anthropicComponentsTier: null,
    });
  });

  it("PRO / Claude izvēle REĀLI strādā: karte ar Claude, teksts un QA Gemini", () => {
    for (const tier of ["lite", "flash", "pro"] as const) {
      const t = resolveTechRiskV2Tiers(tier, env({}));
      expect(t.facts).toBe(tier);
      expect(isGeminiAdminTier(t.lv)).toBe(true);
      expect(t.qa).toBe("gemini");
    }
  });

  it("parses Claude component list from operator notes", () => {
    expect(parseAnthropicComponentsFromOperatorNotes("labo stilu\nClaude: N57, ZF 8HP; xDrive")).toEqual([
      "N57",
      "ZF 8HP",
      "xDrive",
    ]);
    expect(parseAnthropicComponentsFromOperatorNotes("bez komandas")).toEqual([]);
  });
});
