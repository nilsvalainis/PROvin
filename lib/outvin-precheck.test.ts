import { describe, expect, it } from "vitest";
import { applyOutvinPrecheckMetadata, buildOutvinCapabilitySlots } from "@/lib/outvin-precheck";
import { emptyOutvinDataBundle } from "@/lib/outvin-data-bundle";

const VIN = "TESTVIN00000000001";

describe("applyOutvinPrecheckMetadata", () => {
  it("normalizes VIN and fills capability slots", () => {
    const bundle = applyOutvinPrecheckMetadata(` ${VIN.toLowerCase()} `);
    expect(bundle.vin).toBe(VIN);
    expect(bundle.precheckAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(bundle.capabilitySlots.length).toBeGreaterThan(0);
  });

  it("merges into existing bundle", () => {
    const base = emptyOutvinDataBundle("OLDVIN0000000001");
    base.purchases.push({ historyType: 1, fetchedAt: "2026-01-01", payload: null });
    const next = applyOutvinPrecheckMetadata(VIN, base);
    expect(next.purchases).toHaveLength(1);
    expect(next.vin).toBe(VIN);
  });
});

describe("buildOutvinCapabilitySlots", () => {
  it("marks type-1 purchase as purchased", () => {
    const b = emptyOutvinDataBundle(VIN);
    b.purchases.push({ historyType: 1, fetchedAt: "2026-01-01", payload: null });
    const slots = buildOutvinCapabilitySlots(VIN, b);
    const service = slots.find((s) => s.historyType === 1);
    expect(service?.status).toBe("purchased");
  });
});