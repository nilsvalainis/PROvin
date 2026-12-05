import { describe, expect, it } from "vitest";
import { createB2bDemoOrder, emptyB2bDemoOffer, newB2bDemoOfferId } from "@/lib/b2b-demo-orders";
import {
  b2bDemoVatModeLabel,
  formatB2bDemoMoney,
  resolveB2bDemoOfferPricing,
} from "@/lib/b2b-demo-order-pricing";
import { emptyB2bDemoSettings } from "@/lib/b2b-demo-settings";

const TENANT = "tnt_prctest";

describe("formatB2bDemoMoney", () => {
  it("formatē ar komatu un eiro zīmi", () => {
    expect(formatB2bDemoMoney(12.345)).toBe("12,35 €");
    expect(formatB2bDemoMoney(-1)).toBe("0,00 €");
    expect(formatB2bDemoMoney(Number.NaN)).toBe("0,00 €");
  });
});

describe("b2bDemoVatModeLabel", () => {
  it("trīs PVN režīmi", () => {
    expect(b2bDemoVatModeLabel("standard")).toBe("PVN 21%");
    expect(b2bDemoVatModeLabel("margin")).toBe("Maržas PVN");
    expect(b2bDemoVatModeLabel("none")).toBe("Bez PVN");
  });
});

describe("resolveB2bDemoOfferPricing PVN un noapaļošana", () => {
  it("standarta PVN 21% no subtotal, marža/bez PVN = 0", () => {
    const settings = emptyB2bDemoSettings(TENANT);
    settings.vatMode = "standard";
    settings.commissionEur = 100;
    settings.transportEur = 0;
    settings.auctionFeeEur = 0;
    settings.unexpectedEur = 0;
    const order = createB2bDemoOrder(TENANT, { brandModel: "Test" });
    const offer = emptyB2bDemoOffer(newB2bDemoOfferId(), order.createdAt, "P");
    offer.carPrice = "10 000,50";
    offer.commissionFee = "";
    offer.deliveryPrice = "";
    order.offers = [offer];

    const p = resolveB2bDemoOfferPricing(order, offer, settings);
    expect(p.subtotalEur).toBe(10100.5);
    expect(p.vatEur).toBe(2121.11);
    expect(p.totalEur).toBe(12221.61);

    settings.vatMode = "margin";
    const m = resolveB2bDemoOfferPricing(order, offer, settings);
    expect(m.vatEur).toBe(0);
    expect(m.totalEur).toBe(m.subtotalEur);
  });

  it("tukšas offer rindas ņem no settings", () => {
    const settings = emptyB2bDemoSettings(TENANT);
    settings.commissionEur = 199.995;
    const order = createB2bDemoOrder(TENANT, {});
    const offer = emptyB2bDemoOffer(newB2bDemoOfferId(), order.createdAt, "P");
    offer.carPrice = "";
    offer.commissionFee = "";
    offer.deliveryPrice = "";
    order.offers = [offer];
    const p = resolveB2bDemoOfferPricing(order, offer, settings);
    expect(p.lines.find((l) => l.label === "Komisija")).toMatchObject({ amountEur: 200, source: "settings" });
  });
});