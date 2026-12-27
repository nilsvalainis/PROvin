import { describe, expect, it } from "vitest";
import { irissListingRowView } from "@/lib/iriss-listing-row";

const NOW = Date.parse("2026-12-23T12:00:00.000Z");
const v = { platform: "auto1" as const, title: " Audi A6 ", year: "", firstRegistration: "2020-05", mileageKm: 98000, auctionEndAt: "2026-12-24T14:10:00.000Z", priceHistory: [], priceCurrent: 24300, priceStart: null, priceBuyNow: null };

describe("Sludinājuma rinda", () => {
  it("īsi fakti, cena un atlikušais laiks", () => {
    const r = irissListingRowView(v, NOW);
    expect(r).toMatchObject({ title: "Audi A6", time: "1 d. 2 st.", change: "" });
    expect(r.facts.replace(/\u00a0/g, " ")).toMatch(/^2020 · 98 000 km · auto1$/i);
    expect(r.price.replace(/\s/g, " ")).toBe("24 300 €");
  });
  it("bez cenas, laika un nobraukuma nekas netiek izdomāts", () => {
    expect(irissListingRowView({ ...v, priceCurrent: null, auctionEndAt: "", mileageKm: null }, NOW)).toMatchObject({ price: "Nav cenas", time: "" });
    expect(irissListingRowView(v, null).time).toBe("");
  });
  it("cenas maiņa un pēdējā stunda", () => {
    const r = irissListingRowView({ ...v, auctionEndAt: "2026-12-23T12:20:00.000Z", priceHistory: [{ at: "2026-12-23T10:00:00.000Z", field: "current", from: 24900, to: 24300 }] }, NOW);
    expect(r.change.replace(/\s/g, " ")).toBe("-600 €");
    expect(r.time).toBe("20 min.");
  });
});
