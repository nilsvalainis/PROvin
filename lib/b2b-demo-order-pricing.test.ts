import { describe, expect, it } from "vitest";
import type { B2bDemoOffer, B2bDemoOrder, B2bDemoSettings } from "@/lib/b2b-demo-types";
import {
  b2bDemoVatModeLabel,
  formatB2bDemoMoney,
  resolveB2bDemoOfferPricing,
} from "@/lib/b2b-demo-order-pricing";

const TENANT = "tnt_demo0001";

function settings(over: Partial<B2bDemoSettings> = {}): B2bDemoSettings {
  return {
    tenantId: TENANT,
    logoUrl: "",
    companyName: "Demo",
    companyReg: "",
    vatNumber: "",
    bank: "",
    address: "",
    phone: "",
    email: "",
    commissionEur: 100,
    transportEur: 200,
    auctionFeeEur: 50,
    unexpectedEur: 25,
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
    orderId: "ord_demo0001",
    clientName: "Klients",
    clientFirstName: "K",
    clientLastName: "K",
    phone: "",
    email: "",
    orderDate: "01.01.2026",
    brandModel: "Test",
    vin: "TSTVIN00000000001",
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
    status: "active",
    offers: [],
    createdAt: "",
    updatedAt: "",
    ...over,
  };
}

function offer(over: Partial<B2bDemoOffer> = {}): B2bDemoOffer {
  return {
    offerId: "off_demo0001",
    title: "",
    brandModel: "",
    vin: "TSTVIN00000000001",
    firstRegistration: "",
    odometerReading: "50000",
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
    carPrice: "10 000",
    deliveryPrice: "",
    commissionFee: "",
    offerValidDays: "",
    validUntil: "",
    createdAt: "",
    updatedAt: "",
    ...over,
  };
}

describe("resolveB2bDemoOfferPricing", () => {
  it("aprēķina subtotal, PVN 21% un total", () => {
    const p = resolveB2bDemoOfferPricing(order(), offer(), settings());
    expect(p.subtotalEur).toBe(10_375);
    expect(p.vatEur).toBe(2_178.75);
    expect(p.totalEur).toBe(12_553.75);
  });

  it("maržas režīmā PVN ir nulle", () => {
    const p = resolveB2bDemoOfferPricing(order(), offer(), settings({ vatMode: "margin" }));
    expect(p.vatEur).toBe(0);
    expect(p.totalEur).toBe(p.subtotalEur);
  });

  it("tukšs piedāvājuma transports ņem no iestatījumiem", () => {
    const p = resolveB2bDemoOfferPricing(order(), offer({ deliveryPrice: "" }), settings({ transportEur: 300 }));
    const delivery = p.lines.find((l) => l.label.includes("Piegāde"));
    expect(delivery?.amountEur).toBe(300);
    expect(delivery?.source).toBe("settings");
  });
});

describe("formatB2bDemoMoney", () => {
  it("formatē ar komatu un eiro simbolu", () => {
    expect(formatB2bDemoMoney(12.5)).toBe("12,50 €");
  });
});

describe("b2bDemoVatModeLabel", () => {
  it("atgriež latviešu etiķetes", () => {
    expect(b2bDemoVatModeLabel("standard")).toBe("PVN 21%");
    expect(b2bDemoVatModeLabel("none")).toBe("Bez PVN");
  });
});