import { describe, expect, it } from "vitest";

import { B2bDemoIsolationError } from "@/lib/b2b-demo-isolation";
import {
  b2bDemoVatModeLabel,
  formatB2bDemoMoney,
  resolveB2bDemoOfferPricing,
} from "@/lib/b2b-demo-order-pricing";
import type { B2bDemoOffer, B2bDemoOrder, B2bDemoSettings } from "@/lib/b2b-demo-types";

const TENANT = "tnt_demo01";

function settings(over: Partial<B2bDemoSettings> = {}): B2bDemoSettings {
  return {
    tenantId: TENANT,
    logoUrl: "",
    companyName: "SIA Demo",
    companyReg: "40000000001",
    vatNumber: "",
    bank: "",
    address: "Rīga",
    phone: "",
    email: "demo@example.lv",
    commissionEur: 600,
    transportEur: 800,
    auctionFeeEur: 0,
    unexpectedEur: 0,
    vatMode: "standard",
    pdfFooterText: "",
    pdfTermsText: "",
    pdfDepositText: "",
    updatedAt: "",
    ...over,
  };
}

function order(over: Partial<B2bDemoOrder> = {}): B2bDemoOrder {
  return {
    tenantId: TENANT,
    orderId: "ord_demo01",
    clientName: "Klients",
    clientFirstName: "K",
    clientLastName: "lients",
    phone: "",
    email: "",
    orderDate: "",
    brandModel: "",
    vin: "",
    productionYears: "",
    totalBudget: "",
    engineType: "",
    transmission: "",
    bodyType: "",
    driveType: "",
    seatCount: "",
    maxMileage: "",
    preferredColors: "",
    nonPreferredColors: "",
    interiorFinish: "",
    dealLeasingOrCredit: false,
    dealClientFinancing100: false,
    dealClientFinancing20: false,
    dealVat21Required: false,
    dealServiceStartDeposit: false,
    dealEkki: false,
    equipmentRequired: "",
    equipmentDesired: "",
    note: "",
    status: "searching",
    offers: [],
    createdAt: "",
    updatedAt: "",
    ...over,
  };
}

function offer(over: Partial<B2bDemoOffer> = {}): B2bDemoOffer {
  return {
    offerId: "off_demo01",
    title: "",
    brandModel: "",
    vin: "",
    firstRegistration: "",
    odometerReading: "",
    transmission: "",
    location: "",
    hasFullServiceHistory: false,
    hasFactoryPaint: false,
    hasNoRustBody: false,
    hasSecondWheelSet: false,
    specialNotes: "",
    visualAssessment: "",
    technicalAssessment: "",
    summary: "",
    carPrice: "",
    deliveryPrice: "",
    commissionFee: "",
    offerValidDays: "",
    validUntil: "",
    createdAt: "",
    updatedAt: "",
    ...over,
  };
}

describe("b2b-demo-order-pricing", () => {
  it("formatB2bDemoMoney lieto komatu un €", () => {
    expect(formatB2bDemoMoney(1234.5)).toBe("1234,50 €");
    expect(formatB2bDemoMoney(-1)).toBe("0,00 €");
  });

  it("b2bDemoVatModeLabel", () => {
    expect(b2bDemoVatModeLabel("standard")).toBe("PVN 21%");
    expect(b2bDemoVatModeLabel("margin")).toBe("Maržas PVN");
    expect(b2bDemoVatModeLabel("none")).toBe("Bez PVN");
  });

  it("resolveB2bDemoOfferPricing ņem cenas no piedāvājuma un iestatījumiem", () => {
    const r = resolveB2bDemoOfferPricing(
      order(),
      offer({ carPrice: "12 500", deliveryPrice: "", commissionFee: "600" }),
      settings({ transportEur: 800, commissionEur: 600 }),
    );
    expect(r.subtotalEur).toBe(13_900);
    expect(r.vatEur).toBe(2_919);
    expect(r.totalEur).toBe(16_819);
    expect(r.lines.find((l) => l.label === "Piegāde / transports")?.source).toBe("settings");
    expect(r.lines.find((l) => l.label === "Komisija")?.amountEur).toBe(600);
  });

  it("bez PVN režīma vatEur ir 0", () => {
    const r = resolveB2bDemoOfferPricing(
      order(),
      offer({ carPrice: "10 000" }),
      settings({ vatMode: "none", transportEur: 0, commissionEur: 0 }),
    );
    expect(r.vatEur).toBe(0);
    expect(r.totalEur).toBe(10_000);
  });

  it("met kļūdu, ja tenant nesakrīt", () => {
    expect(() =>
      resolveB2bDemoOfferPricing(order({ tenantId: "tnt_other1" }), offer(), settings()),
    ).toThrow(B2bDemoIsolationError);
  });
});