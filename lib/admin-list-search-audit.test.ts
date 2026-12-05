/**
 * Admin sarakstu meklēšanas / filtru / kārtošanas audits (1. solis).
 * Tikai esošās `lib/` uzvedība; komponentu parādi dokumentēti `docs/audits/sarakstu-meklesana.md`.
 */
import { describe, expect, it } from "vitest";
import { adminOrderMatchesQuery, foldSearchText, parseAdminOrdersQuery, queryAdminOrderRows } from "@/lib/admin-orders-page-query";
import { adminSearchRecordMatches, adminSearchVinSuffixMatches, type AdminSearchRecord } from "@/lib/admin-global-search";
import { filterPartnerArchiveRows } from "@/lib/b2b-partner-archive-search";
import { paginateB2bDemoOrderIndex, parseB2bDemoOrderListQuery, emptyB2bDemoOrdersIndex, upsertB2bDemoOrderListRow, b2bDemoOrderToListRow } from "@/lib/b2b-demo-order-list";
import { createB2bDemoOrder } from "@/lib/b2b-demo-orders";
import { filterAutoparksV2Rows, sortAutoparksV2Rows, type AutoparksV2ListRow } from "@/lib/iriss-autoparks-v2-list";
import { filterIrissOfferClientOptions, irissOfferClientOptions } from "@/lib/iriss-offer-client-picker";
import { irissListingVehicleMatchesQuery, irissScanRecordMatchesQuery } from "@/lib/iriss-admin-list-search";
import { irissListRowMatchesQuery, irissPasutijumsToListRow } from "@/lib/iriss-pasutijumi-list-row";
import { emptyIrissPasutijums } from "@/lib/iriss-pasutijumi-types";
import { parseListingSort, parsePriceBound, sortListingVehicles, vehicleInPriceRange } from "@/lib/iriss-listings-list-view";
import { filterWaybillTradeCars, type WaybillTradeCar } from "@/lib/iriss-waybill-trade-cars";
import { mergeVinScanHistory, parseVinScanHistory, pushVinScanHistory } from "@/lib/vin-scan/camera-vin";

/** Sinhronizēt ar `it.todo` zemāk (īstie defekti, ne produkta lēmumi). */
export const LIST_SEARCH_KNOWN_DEBT_COUNT = 0;

const samplePasutijumsRow = () => {
  const rec = emptyIrissPasutijums("audit-1", "2026-04-22T10:00:00.000Z");
  rec.clientFirstName = "Anna";
  rec.clientLastName = "Bērziņa";
  rec.brandModel = "VW Golf";
  rec.phone = "20000000";
  rec.vin = "WVWZZZ1JZ3W386752";
  return irissPasutijumsToListRow(rec);
};

const autoparksRow = (partial: Partial<AutoparksV2ListRow> & Pick<AutoparksV2ListRow, "id" | "title">): AutoparksV2ListRow => ({
  year: "2020",
  color: "Balta",
  vin: "WDD00000000000001",
  status: "for_sale",
  owner: "IRISS",
  archived: false,
  hasPhoto: true,
  statusChangedAt: "2026-10-01T00:00:00.000Z",
  make: "Škoda",
  purchaseDate: "2026-09-01",
  purchasePriceEur: 12000,
  vatMode: "",
  clientOrder: false,
  inTrade: false,
  ...partial,
});

describe("audits: PRO pasūtījumi (lib/admin-orders-page-query)", () => {
  it("foldSearchText noņem garumzīmes un reģistru", () => {
    expect(foldSearchText("Škoda Jānis")).toBe("skoda janis");
  });

  it("adminOrderMatchesQuery: daļējs VIN, vārdi atsevišķi, e-pasts", () => {
    const row = {
      id: "cs_1",
      created: 1,
      vin: "WAUZZZF50NA000042",
      makeModel: "Audi A6",
      customerEmail: "klients@example.com",
      customerName: "Jānis Bērziņš",
    };
    expect(adminOrderMatchesQuery(row, "000042")).toBe(true);
    expect(adminOrderMatchesQuery(row, "skoda")).toBe(false);
    expect(adminOrderMatchesQuery(row, "janis berzins")).toBe(true);
    expect(adminOrderMatchesQuery(row, "audi a6")).toBe(true);
    expect(adminOrderMatchesQuery(row, "klients@example.com")).toBe(true);
  });

  it("parseAdminOrdersQuery: limit noapaļo uz 50, meklēšanā minimums 50", () => {
    expect(parseAdminOrdersQuery({ limit: "60" }).limit).toBe(100);
    expect(parseAdminOrdersQuery({ q: "bmw", limit: "5" }).limit).toBe(50);
    expect(parseAdminOrdersQuery({ limit: "99999" }).limit).toBe(5000);
  });

  it("queryAdminOrderRows: aktīvie vienmēr augšā; izpildītie pēc limit", () => {
    const rows = Array.from({ length: 80 }, (_, i) => ({
      id: `d${i}`,
      created: i,
      auditComplete: true,
    }));
    rows.push({ id: "active", created: 999, auditComplete: false });
    const r = queryAdminOrderRows(rows, parseAdminOrdersQuery({ limit: "50" }));
    expect(r.rows[0]!.id).toBe("active");
    expect(r.doneShown).toBe(50);
    expect(r.rows).toHaveLength(51);
  });

  it("veiktspēja: 5000+ rindas meklēšana un kārtošana < 5 s", () => {
    const rows = Array.from({ length: 5200 }, (_, i) => ({
      id: `o${i}`,
      created: i,
      auditComplete: i % 3 === 0,
      makeModel: i === 42 ? "Škoda Octavia" : "BMW 320",
      customerName: i === 42 ? "Jānis Bērziņš" : null,
      vin: `WAUZZZZZZZZZZ${String(i).padStart(5, "0")}`,
    }));
    const t0 = performance.now();
    const out = queryAdminOrderRows(rows, parseAdminOrdersQuery({ q: "skoda janis" }));
    const ms = performance.now() - t0;
    expect(out.matched).toBeGreaterThan(0);
    expect(ms).toBeLessThan(5000);
  });
});

describe("audits: globālā admin meklēšana", () => {
  const irissOrderRecord = (text: string, vin: string): AdminSearchRecord => ({
    kind: "iriss-order",
    id: "io1",
    tenantId: "operator",
    title: "Anna",
    subtitle: "Golf",
    href: "/admin/iriss/pasutijumi/io1",
    text,
    vin,
  });

  it("adminSearchRecordMatches lieto foldSearchText (IRISS pasūtījumu katalogā)", () => {
    const rec = irissOrderRecord("Anna Bērziņa VW Golf", "WVWZZZ1JZ3W386752");
    expect(adminSearchRecordMatches(rec, "berzina")).toBe(true);
    expect(adminSearchRecordMatches(rec, "anna golf")).toBe(true);
  });

  it("adminSearchVinSuffixMatches: daļējs VIN no 6 zīmēm", () => {
    expect(adminSearchVinSuffixMatches("WVWZZZ1JZ3W386752", "386752")).toBe(true);
    expect(adminSearchVinSuffixMatches("WVWZZZ1JZ3W386752", "12345")).toBe(false);
  });
});

describe("audits: IRISS pasūtījumu saraksts (lib)", () => {
  it("meklēšana: garumzīmes, vairāki vārdi, daļējs VIN", () => {
    const row = samplePasutijumsRow();
    expect(irissListRowMatchesQuery(row, "bērzi")).toBe(true);
    expect(irissListRowMatchesQuery(row, "berzina")).toBe(true);
    expect(irissListRowMatchesQuery(row, "anna golf")).toBe(true);
    expect(irissListRowMatchesQuery(row, "WVW ZZZ")).toBe(true);
    expect(irissListRowMatchesQuery(row, "386752")).toBe(true);
  });
});

describe("audits: Autoparks v2 (lib)", () => {
  const rows = [
    autoparksRow({ id: "sk", title: "Škoda Octavia", make: "Škoda", plate: "ZZ999-1" }),
    autoparksRow({ id: "vw", title: "VW Passat", make: "Volkswagen", vin: "WVWZZZ3CZKE012345", plate: "AB1234" }),
  ];

  it("meklēšana: atstarpes markā, numurzīme bez defises, daļējs VIN", () => {
    expect(filterAutoparksV2Rows(rows, { owner: "all", query: "passat ke012" }).map((r) => r.id)).toEqual(["vw"]);
    expect(filterAutoparksV2Rows(rows, { owner: "all", query: "ab-1234" }).map((r) => r.id)).toEqual(["vw"]);
    expect(filterAutoparksV2Rows(rows, { owner: "all", query: "škoda" }).map((r) => r.id)).toEqual(["sk"]);
    expect(filterAutoparksV2Rows(rows, { owner: "all", query: "skoda" }).map((r) => r.id)).toEqual(["sk"]);
  });

  it("kārtošana: tukšs iegādes datums / summa beigās", () => {
    const mixed = [
      autoparksRow({ id: "a", title: "A", purchaseDate: "", purchasePriceEur: null }),
      autoparksRow({ id: "b", title: "B", purchaseDate: "2026-08-01", purchasePriceEur: 9000 }),
    ];
    expect(sortAutoparksV2Rows(mixed, "date_desc").map((r) => r.id)).toEqual(["b", "a"]);
    expect(sortAutoparksV2Rows(mixed, "sum_asc").map((r) => r.id)).toEqual(["b", "a"]);
  });

});

describe("audits: IRISS LIST kārtošana un URL (lib)", () => {
  it("parseListingSort noraida nezināmu vērtību", () => {
    expect(parseListingSort("nope")).toBeNull();
    expect(parseListingSort("price-asc")).toBe("price-asc");
  });

  it("parsePriceBound pieņem komatu kā decimālu atdalītāju", () => {
    expect(parsePriceBound("12,5")).toBe(12.5);
    expect(parsePriceBound("abc")).toBeNull();
  });

  it("vehicleInPriceRange: bez cenas ārpus diapazona filtra", () => {
    const v = {
      platform: "autobid" as const,
      priceCurrent: null,
      priceStart: null,
      priceBuyNow: null,
      priceMinimal: null,
    };
    expect(vehicleInPriceRange(v, 1000, 5000)).toBe(false);
  });

  it("sortListingVehicles: null cenas / km / gads beigās", () => {
    const now = Date.parse("2026-10-08T12:00:00.000Z");
    const rows = [
      { id: "b", title: "B", manufacturer: "B", year: "", firstRegistration: "", mileageKm: 50000, firstSeenAt: "", auctionEndAt: "", priceStart: null, priceCurrent: 2000, priceBuyNow: null, priceHistory: [] },
      { id: "a", title: "A", manufacturer: "A", year: "", firstRegistration: "", mileageKm: null, firstSeenAt: "", auctionEndAt: "", priceStart: null, priceCurrent: null, priceBuyNow: null, priceHistory: [] },
    ];
    expect(sortListingVehicles(rows, "price-asc", now).map((r) => r.id)).toEqual(["b", "a"]);
  });

  it("LIST meklēšanas lib: vairāki vārdi un VIN", () => {
    expect(
      irissListingVehicleMatchesQuery(
        {
          title: "Golf",
          manufacturer: "VW",
          year: "2018",
          location: "DE",
          vin: "WVWZZZ1JZ3W386752",
          stockNumber: "",
          orderBrandModels: [],
          linkedOrderText: "Anna Bērziņa",
          platformLabel: "Auto1",
        },
        "anna auto1",
      ),
    ).toBe(true);
  });
});

describe("audits: IRISS Radars un pavadzīmes (lib / komponente)", () => {
  it("Radars meklēšanas lib: marka bez garumzīmēm", () => {
    expect(irissScanRecordMatchesQuery({ brandModel: "Škoda Octavia", vin: "TMBZZZ5FZMD012345" }, "skoda")).toBe(true);
  });

  it("filterWaybillTradeCars: vairāki vārdi AND", () => {
    const cars: WaybillTradeCar[] = [
      { id: "a", brandModel: "Volvo XC60", vin: "YV1MZ84BDK2123456", year: "2021", statusLabel: "Tirdzniecībā", owner: "DZA", accepted: true },
      { id: "b", brandModel: "Audi A4", vin: "WAUZZZ8V9KA876543", year: "2019", statusLabel: "Tirdzniecībā", owner: "DZA", accepted: true },
    ];
    expect(filterWaybillTradeCars(cars, "xc60 2021").map((c) => c.id)).toEqual(["a"]);
    expect(filterWaybillTradeCars(cars, "volvo xc60").map((c) => c.id)).toEqual(["a"]);
  });
});

describe("audits: B2B un klienti", () => {
  it("B2B demo: pēdējā lapa un tukša lapa pēc total", () => {
    const tenant = "tnt_audit1";
    let index = emptyB2bDemoOrdersIndex(tenant);
    for (let i = 0; i < 35; i += 1) {
      const order = createB2bDemoOrder(tenant, { clientName: `K${i}`, brandModel: "BMW" }, `2026-10-16T00:00:${String(i).padStart(2, "0")}.000Z`);
      index = upsertB2bDemoOrderListRow(index, b2bDemoOrderToListRow(order), order.updatedAt);
    }
    const last = paginateB2bDemoOrderIndex(index, tenant, { page: 2, limit: 30 });
    expect(last.rows).toHaveLength(5);
    const past = paginateB2bDemoOrderIndex(index, tenant, { page: 99, limit: 30 });
    expect(past.rows).toHaveLength(0);
    expect(past.total).toBe(35);
  });

  it("parseB2bDemoOrderListQuery normalizē nederīgu lapu un limitu", () => {
    expect(parseB2bDemoOrderListQuery({ page: 0, limit: 999 })).toEqual({ page: 1, limit: 50, status: null });
  });

  it("partnera arhīvs: VIN fragments, produkts, datums Europe/Riga", () => {
    const rows = [
      {
        id: "o1",
        vin: "WVWZZZ3HZHE703058",
        createdAt: "2026-10-01T09:00:00.000Z",
        invoiceNumber: "-",
        amountLabel: "1 €",
        plan: "dealer" as const,
        kind: "order" as const,
        status: "ready" as const,
        reportHref: "/api/partner/report/o1",
        walletProduct: "dealer_raw" as const,
      },
    ];
    expect(filterPartnerArchiveRows(rows, { vin: "3hzhe", dateFrom: "2026-10-01", dateTo: "2026-10-01", product: "" }).map((r) => r.id)).toEqual([
      "o1",
    ]);
  });

  it("IRISS «Klients ▾»: meklēšana ar fold (kā vajadzētu visur)", () => {
    const opts = irissOfferClientOptions([
      {
        id: "1",
        clientFirstName: "Jānis",
        clientLastName: "Bērziņš",
        phone: "",
        brandModel: "BMW",
        totalBudget: "25000",
        updatedAt: "2026-10-01T00:00:00.000Z",
      },
    ]);
    expect(filterIrissOfferClientOptions(opts, "berzins")).toHaveLength(1);
  });

  it.todo("lēmums Claude/Nils: admin B2B Partneri saraksts bez meklēšanas/filtru");

  it.todo("lēmums Claude/Nils: IRISS pavadzīmju saraksts bez teksta meklēšanas (tikai skati)");

  it.todo("lēmums Claude/Nils: VIN SCAN vēsture max 15 bez meklēšanas");
});

describe("audits: VIN SCAN vēsture (lib)", () => {
  it("parseVinScanHistory atmet nederīgu VIN; merge saglabā jaunāko laiku", () => {
    const raw = JSON.stringify([
      { vin: "WVWZZZ1JZ3W386752", at: "2026-10-01T10:00:00.000Z" },
      { vin: "NOTVALIDVIN123456", at: "2026-10-02T10:00:00.000Z" },
    ]);
    expect(parseVinScanHistory(raw)).toHaveLength(1);
    const merged = mergeVinScanHistory(
      [{ vin: "WVWZZZ1JZ3W386752", at: "2026-10-01T10:00:00.000Z" }],
      [{ vin: "WVWZZZ1JZ3W386752", at: "2026-10-03T10:00:00.000Z" }],
    );
    expect(merged[0]!.at).toBe("2026-10-03T10:00:00.000Z");
  });

  it("pushVinScanHistory: viens VIN, jaunākais augšā", () => {
    const list = pushVinScanHistory([], "WVWZZZ1JZ3W386752", "2026-10-01T10:00:00.000Z");
    const again = pushVinScanHistory(list, "WVWZZZ1JZ3W386752", "2026-10-02T10:00:00.000Z");
    expect(again).toHaveLength(1);
    expect(again[0]!.at).toBe("2026-10-02T10:00:00.000Z");
  });
});