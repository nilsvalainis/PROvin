import { describe, expect, it } from "vitest";

import {
  adminAiRouteCatchResult,
  redactSecretsForLog,
} from "@/lib/admin-ai-route-safe-error";

describe("adminAiRouteCatchResult", () => {
  it("zināmas kļūdas atgriež kodu bez detail lauka klientam", () => {
    const r = adminAiRouteCatchResult("[test]", new Error("empty_mileage_data"), {
      empty_mileage_data: 400,
    });
    expect(r).toEqual({ error: "empty_mileage_data", status: 400 });
  });

  it("nezināmas kļūdas mapē uz generation_failed", () => {
    const r = adminAiRouteCatchResult("[test]", new Error("Anthropic upstream kaboom"));
    expect(r).toEqual({ error: "generation_failed", status: 502 });
  });
});

describe("redactSecretsForLog", () => {
  it("noņem iespējamos atslēgu fragmentus no žurnāla teksta", () => {
    expect(redactSecretsForLog("key=sk-ant-api03-abcdef")).toContain("[redacted]");
    expect(redactSecretsForLog("plain timeout")).toBe("plain timeout");
  });
});