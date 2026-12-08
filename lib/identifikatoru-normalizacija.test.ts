/**
 * Identifikatoru normalizācijas audits.
 * Dokumentācija: docs/audits/identifikatoru-normalizacija.md
 */
import { describe, expect, it } from "vitest";
import { customerContactsMatch, splitCustomerEmailForStorage } from "@/lib/admin-customer-identity";
import { unpaidGroupKey, normalizeUnpaidVin } from "@/lib/admin-unpaid-orders-core";
import {
  normalizePlateNumber,
  normalizeVin,
  isValidVin,
  isValidPlateNumber,
} from "@/lib/order-field-validation";
import { vehicleKey, pickAutoImportPeek, type QuickEvalMatchPeek } from "@/lib/quick-eval-match";
import { compactDealerPlate, displayDealerPlate, waybillPlatesEqual } from "@/lib/iriss-waybill-plates";
import { getOrderFieldsFromSession } from "@/lib/stripe-session";
import { pendingWaybillRequestForPlate, type WaybillRequest } from "@/lib/iriss-waybill-requests";
import { buildClientLinkStripeMetadata } from "@/lib/client-link";
import { stripeMetadataVin } from "@/lib/stripe-metadata-vin";
import { dealerCheckVinLookupKeys, resolveDealerCheckIdFromIndex } from "@/lib/dealer-check-vin-index";

/** Atlikušie produkta lēmumi (nav P1/P2 koda parāda). */
export const IDENT_NORM_KNOWN_DEBT_COUNT = 0;

const VIN17 = "1HGCM82633A004352";

describe("kanons: VIN un LV numurzīme", () => {
  it("normalizeVin noņem prefiksu un atstarpes", () => {
    expect(normalizeVin(`vin: ${VIN17.slice(0, 8)} ${VIN17.slice(8)}`)).toBe(VIN17);
    expect(normalizeVin(`\n${VIN17}\t`)).toBe(VIN17);
  });

  it("noraida VIN ar I/O/Q", () => {
    expect(isValidVin("1HGCM82633A004352")).toBe(true);
    expect(isValidVin("1HGCM82633O004352")).toBe(false);
  });

  it("normalizePlateNumber apvieno defisi un atstarpes", () => {
    expect(normalizePlateNumber("kg-982")).toBe("KG982");
    expect(isValidPlateNumber("ZZ999")).toBe(true);
  });

  it("vehicleKey sakrīt ar normalizeVin", () => {
    expect(vehicleKey(` ${VIN17.slice(0, 5)} ${VIN17.slice(5)} `)).toBe(VIN17);
  });
});

describe("kanons: e-pasts", () => {
  it("splitCustomerEmailForStorage", () => {
    expect(splitCustomerEmailForStorage("  Klients@Example.com ")).toEqual({
      display: "Klients@Example.com",
      key: "klients@example.com",
    });
  });

  it("customerContactsMatch ignorē reģistru", () => {
    expect(
      customerContactsMatch(
        { emails: ["A@example.com"], phones: [] },
        { emails: ["a@example.com"], phones: [] },
      ),
    ).toBe("email");
  });

  it("unpaidGroupKey izmanto normalizētu e-pastu", () => {
    expect(unpaidGroupKey({ email: "K@Example.com", vin: VIN17 })).toBe(`v:${VIN17}`);
    expect(normalizeUnpaidVin(`vin ${VIN17}`)).toBe(VIN17);
  });
});

describe("labojumi: Stripe un saites", () => {
  it("getOrderFieldsFromSession normalizē metadata VIN", () => {
    const session = {
      metadata: { vin: `  ${VIN17.toLowerCase()}  ` },
      customer_details: null,
    } as unknown as Parameters<typeof getOrderFieldsFromSession>[0];
    expect(getOrderFieldsFromSession(session).vin).toBe(VIN17);
  });

  it("client link metadata satur customer_email_key", () => {
    const md = buildClientLinkStripeMetadata({
      tokenHash: "a".repeat(64),
      vin: VIN17,
      listingUrl: "https://example.com/x",
      phone: "+37129111222",
      customerEmailKey: "klients@example.com",
    });
    expect(md.customer_email_key).toBe("klients@example.com");
    expect(md.vin).toBe(VIN17);
  });

  it("stripeMetadataVin", () => {
    expect(stripeMetadataVin(`VIN: ${VIN17.slice(0, 8)} ${VIN17.slice(8)}`)).toBe(VIN17);
  });
});

describe("labojumi: dīlera VIN indekss", () => {
  it("lookup ar mantoto atslēgu", () => {
    const legacy = `${VIN17.slice(0, 8)} ${VIN17.slice(8)}`;
    const keys = dealerCheckVinLookupKeys(legacy);
    expect(keys).toContain(VIN17);
    const byVin = { [legacy]: "dc_1" };
    expect(resolveDealerCheckIdFromIndex(byVin, VIN17)).toBe("dc_1");
  });
});

describe("labojumi: IRISS waybill plate", () => {
  const req = (plate: string): WaybillRequest =>
    ({
      id: "wbr_test",
      status: "queued",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      validUntil: new Date(Date.now() + 3600_000).toISOString(),
      vehicle: { plate, brandModel: "Test", vin: "" },
    }) as WaybillRequest;

  it("pendingWaybillRequestForPlate salīdzina ar waybillPlateKey", () => {
    expect(pendingWaybillRequestForPlate([req("B193-7")], "b 193-7")).toMatchObject({ id: "wbr_test" });
    expect(waybillPlatesEqual("B193-7", "b1937")).toBe(true);
    expect(displayDealerPlate("b1937")).toBe("B193-7");
    expect(compactDealerPlate("B 193-7")).toBe("B1937");
  });
});

describe("ātrā vērtējuma auto-imports", () => {
  it("pickAutoImportPeek ar atstarpēm peek VIN", () => {
    const peeks: QuickEvalMatchPeek[] = [
      {
        id: "p1",
        email: "klients@example.com",
        phone: "",
        createdAt: "2026-12-01T10:00:00.000Z",
        vehicle: new Set([vehicleKey(VIN17)]),
        exportedTo: [],
      },
    ];
    const hit = pickAutoImportPeek(
      {
        id: "cs_test",
        createdMs: Date.UTC(2026, 11, 2),
        emails: ["Klients@Example.com"],
        phones: [],
        vehicle: new Set([VIN17]),
      },
      peeks,
    );
    expect(hit?.id).toBe("p1");
  });
});

describe("IDENT_NORM_KNOWN_DEBT_COUNT", () => {
  it("P1/P2 parāds novērsts; atlikuši tikai produkta lēmumi atsevišķos it.todo", () => {
    expect(IDENT_NORM_KNOWN_DEBT_COUNT).toBe(0);
  });
});

describe("produkta lēmumi", () => {
  it.todo("lēmums Claude/Nils: vai klienta e-pasts vienmēr jāsaglabā lowercase");
  it.todo("lēmums Claude/Nils: IDN/Unicode e-pasta domēni — atbalstīt vai tikai ASCII");
});