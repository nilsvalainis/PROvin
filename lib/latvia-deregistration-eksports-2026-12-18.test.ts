import { describe, expect, it } from "vitest";

import { emptyCsddFields, type ClientManualVendorBlockPdf } from "@/lib/admin-source-blocks";
import { resolveLatviaDeregistration } from "@/lib/latvia-deregistration";

/** 18.12 (Urus): CSDD statuss «Eksports» + AutoDNA «Transportlīdzekļa noņemšana no uzskaites» 17.11 - posms beidzas 17.11. */
describe("resolveLatviaDeregistration - CSDD «Eksports»", () => {
  const now = Date.UTC(2026, 11, 18);
  const csdd = { ...emptyCsddFields(), registrationStatus: "Eksports", firstRegistrationLatvia: "2026-05-20" };
  const vendor = {
    vehicleHistoryTimeline: [
      { date: "17.11.2026", country: "Latvija", description: "Transportlīdzekļa noņemšana no uzskaites" },
    ],
  } as unknown as ClientManualVendorBlockPdf;

  it("eksports ar avota datumu -> precīzs noņemšanas datums", () => {
    const r = resolveLatviaDeregistration({ csddForm: csdd, manualVendorBlocks: [vendor], nowMs: now });
    expect(r).toEqual({ t: Date.UTC(2026, 10, 17), dateDisplay: "17.11.2026", approx: false });
  });

  it("eksports bez datuma -> noņemts, datums nav zināms", () => {
    const r = resolveLatviaDeregistration({ csddForm: csdd, manualVendorBlocks: [], nowMs: now });
    expect(r).toEqual({ t: null, dateDisplay: "", approx: false });
  });

  it("uzskaitē -> null", () => {
    const r = resolveLatviaDeregistration({ csddForm: { ...csdd, registrationStatus: "Uzskaitē" }, manualVendorBlocks: [vendor], nowMs: now });
    expect(r).toBeNull();
  });
});
