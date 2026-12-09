import { describe, expect, it } from "vitest";
import { mergeIrissPasutijumsForwardCompatExtras } from "@/lib/iriss-pasutijumi-forward-compat";
import { emptyIrissPasutijums } from "@/lib/iriss-pasutijumi-types";

describe("mergeIrissPasutijumsForwardCompatExtras", () => {
  it("pievieno nezināmus laukus no avota JSON", () => {
    const normalized = emptyIrissPasutijums("p-fc-1", "2026-01-01T10:00:00.000Z");
    normalized.brandModel = "Toyota Yaris";
    const merged = mergeIrissPasutijumsForwardCompatExtras(
      { brandModel: "Toyota Yaris", legacyMarker: "audit-unknown", futureListStatus: "custom" },
      normalized,
    );
    expect(merged.brandModel).toBe("Toyota Yaris");
    expect((merged as { legacyMarker?: string }).legacyMarker).toBe("audit-unknown");
    expect((merged as { futureListStatus?: string }).futureListStatus).toBe("custom");
  });
});