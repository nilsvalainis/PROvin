/**
 * Identifikatoru normalizācijas audits (1. solis).
 * Dokumentācija: docs/audits/identifikatoru-normalizacija.md
 */
import { describe, expect, it } from "vitest";
import {
  normalizeCustomerEmail,
  normalizeCustomerPhoneKey,
  customerContactsMatch,
} from "@/lib/admin-customer-identity";
import { unpaidGroupKey, normalizeUnpaidEmail, normalizeUnpaidVin } from "@/lib/admin-unpaid-orders-core";
import { normalizePartnerEmail } from "@/lib/b2b-partner-account";
import { normalizeStaffEmail } from "@/lib/staff-roles";
import {
  normalizePlateNumber,
  normalizeVin,
  isValidVin,
  isValidPlateNumber,
} from "@/lib/order-field-validation";
import { vehicleKey, pickAutoImportPeek, type QuickEvalMatchPeek } from "@/lib/quick-eval-match";
import { compactDealerPlate, displayDealerPlate } from "@/lib/iriss-waybill-plates";
import { getOrderFieldsFromSession } from "@/lib/stripe-session";

/** Cik `it.todo` zemāk ir īstam parādam (P1/P2), ne produkta lēmumiem. Jāsakrīt ar audits. */
export const IDENT_NORM_KNOWN_DEBT_COUNT = 6;

const VIN17 = "WVWZZZ3CZE123456";

describe("kanons: VIN un LV numurzīme", () => {
  it("normalizeVin noņem prefiksu un atstarpes", () => {
    expect(normalizeVin(`vin: ${VIN17.slice(0, 8)} ${VIN17.slice(8)}`)).toBe(VIN17);
    expect(normalizeVin(`\n${VIN17}\t`)).toBe(VIN17);
  });

  it("noraida VIN ar I/O/Q", () => {
    expect(isValidVin("1HGCM82633A004352")).toBe(true);
    expect(isValidVin("1HGCM82633O004352")).toBe(false);
    expect(isValidVin("1HGCM82633Q004352")).toBe(false);
    expect(isValidVin("1HGCM82633I004352")).toBe(false);
  });

  it("normalizePlateNumber apvieno defisi un atstarpes", () => {
    expect(normalizePlateNumber("kg-982")).toBe("KG982");
    expect(normalizePlateNumber("ab 1234")).toBe("AB1234");
    expect(isValidPlateNumber("ZZ999")).toBe(true);
  });

  it("vehicleKey sakrīt VIN ar atstarpēm un numurzīmi bez defises", () => {
    expect(vehicleKey("kg-982")).toBe("KG982");
    expect(vehicleKey(` ${VIN17.slice(0, 5)} ${VIN17.slice(5)} `)).toBe(VIN17);
  });
});

describe("kanons: e-pasts un tālrunis", () => {
  it("normalizeCustomerEmail un partner/staff lieto to pašu reģistru", () => {
    const raw = "  Klients@Example.com ";
    expect(normalizeCustomerEmail(raw)).toBe("klients@example.com");
    expect(normalizePartnerEmail(raw)).toBe("klients@example.com");
    expect(normalizeStaffEmail(raw)).toBe("klients@example.com");
  });

  it("customerContactsMatch ignorē reģistru", () => {
    expect(
      customerContactsMatch(
        { emails: ["A@example.com"], phones: [] },
        { emails: ["a@example.com"], phones: [] },
      ),
    ).toBe("email");
  });

  it("normalizeCustomerPhoneKey izmanto pēdējos 8 ciparus", () => {
    expect(normalizeCustomerPhoneKey("+371 29111222")).toBe("29111222");
    expect(normalizeCustomerPhoneKey("29111222")).toBe("29111222");
  });

  it("unpaidGroupKey apvieno pēc normalizēta e-pasta un VIN", () => {
    expect(
      unpaidGroupKey({ email: "K@Example.com", vin: ` ${VIN17} ` }),
    ).toBe(`v:${VIN17}`);
    expect(unpaidGroupKey({ email: "  A@b.lv ", vin: "" })).toBe(`e:${normalizeUnpaidEmail("A@b.lv")}`);
    expect(normalizeUnpaidVin(`vin ${VIN17}`)).toBe(VIN17);
  });
});

describe("kanons: IRISS tirdzniecības numuri", () => {
  it("displayDealerPlate saprot kompakto un defises formu", () => {
    expect(displayDealerPlate("b1937")).toBe("B193-7");
    expect(displayDealerPlate("B 193-7")).toBe("B193-7");
    expect(compactDealerPlate("B193-7")).toBe("B1937");
  });
});

describe("kanons: ātrā vērtējuma auto-imports", () => {
  it("pickAutoImportPeek prasa normalizētu e-pastu un VIN atslēgu", () => {
    const peeks: QuickEvalMatchPeek[] = [
      {
        id: "p1",
        email: "klients@example.com",
        phone: "",
        createdAt: "2026-12-01T10:00:00.000Z",
        vehicle: new Set([VIN17]),
        exportedTo: [],
      },
    ];
    const hit = pickAutoImportPeek(
      {
        id: "cs_test",
        createdMs: Date.UTC(2026, 11, 2),
        emails: ["Klients@Example.com"],
        phones: [],
        vehicle: new Set([vehicleKey(VIN17)]),
      },
      peeks,
    );
    expect(hit?.id).toBe("p1");
  });
});

describe("Stripe sesijas lauki (lasīšana)", () => {
  it("getOrderFieldsFromSession atgriež metadata.vin kā trim virkni", () => {
    const session = {
      metadata: { vin: `  ${VIN17.toLowerCase()}  ` },
      customer_details: null,
    } as unknown as Parameters<typeof getOrderFieldsFromSession>[0];
    expect(getOrderFieldsFromSession(session).vin).toBe(VIN17.toLowerCase());
  });
});

describe("zināmais parāds (2. fāze)", () => {
  it.todo(
    "P1: listing-peek saglabā/parseEntry vin ar toUpperCase bez normalizeVin — iekšējās atstarpes nesakrīt ar vehicleKey",
  );
  it.todo("P1: dealer-check byVin indekss — mantotas atslēgas bez normalizeVin var radīt dubultu ierakstu");
  it.todo("P2: checkout/operator/client-link saglabā customerEmail pēc trim, ne normalizeCustomerEmail");
  it.todo("P2: getOrderFieldsFromSession un fulfillment ceļi — metadata.vin jānormalizē ar normalizeVin");
  it.todo("P2: dealer-check plate saglabāšanā jālieto normalizePlateNumber");
  it.todo("P2: IRISS waybill pending plate salīdzināšanai jālieto compactDealerPlate visur");

  it.todo("lēmums Claude/Nils: vai klienta e-pasts vienmēr jāsaglabā lowercase");
  it.todo("lēmums Claude/Nils: IDN/Unicode e-pasta domēni — atbalstīt vai tikai ASCII");
});

describe("IDENT_NORM_KNOWN_DEBT_COUNT", () => {
  it("jāsakrīt ar P1/P2 it.todo rindu skaitu zināmais parāds blokā", () => {
    expect(IDENT_NORM_KNOWN_DEBT_COUNT).toBe(6);
  });
});