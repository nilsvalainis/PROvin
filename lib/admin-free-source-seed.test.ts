import { beforeEach, describe, expect, it, vi } from "vitest";

const priceHistory = vi.fn();
const aiSnapshot = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/listing-price-history", () => ({ fetchListingPriceHistory: (...a: unknown[]) => priceHistory(...a) }));
vi.mock("@/lib/listing-scrape-server", () => ({ fetchListingAiSnapshot: (...a: unknown[]) => aiSnapshot(...a) }));
vi.mock("@/lib/csdd-tech-data-counted", () => ({ fetchCsddTechDataCounted: vi.fn() }));
vi.mock("@/lib/vin-sources", () => ({ fetchVinSource: vi.fn() }));
vi.mock("@/lib/captcha-solver", () => ({ hasCaptchaSolverKey: () => false }));

import { computeFreeSourceSeed } from "@/lib/admin-free-source-seed";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import type { ListingAiSnapshot } from "@/lib/listing-scrape";

const SS = "https://www.ss.com/msg/lv/transport/cars/audi/a4/xxxxx.html";

function snapshot(url: string, description: string | null): ListingAiSnapshot {
  return {
    ok: true,
    url,
    host: "ss.com",
    fetchedAt: "2026-11-24T10:00:00.000Z",
    daysListed: null,
    postedDateRaw: null,
    currentKm: null,
    currentPriceEur: null,
    priceChanges: [],
    pageTitle: "Audi A4",
    description,
    options: [{ label: "Krāsa", value: "Melna" }],
    photoCount: null,
  };
}

const noHistory = { found: false, message: "nav", rows: [], durationDays: 0, oldestDate: "", newestDate: "", priceChangeEur: 0, listingUrl: null };

describe("computeFreeSourceSeed - sludinājuma apraksts", () => {
  beforeEach(() => {
    priceHistory.mockReset();
    aiSnapshot.mockReset();
    priceHistory.mockResolvedValue(noHistory);
  });

  it("tukšā laukā ieliek pārdevēja aprakstu ar rindiņām", async () => {
    aiSnapshot.mockResolvedValue(snapshot(SS, "Pārdodu Audi.\nNav sists."));
    const out = await computeFreeSourceSeed(createDefaultSourceBlocks(), { listingUrl: SS });
    expect(out.blocks.listing_analysis.listingPasteRaw).toBe("Audi A4\n\nPārdodu Audi.\nNav sists.\n\nKrāsa: Melna");
    // Vēsture nav atrasta (bloķēts) - statuss prasa fona atkārtojumu, nevis «paste».
    expect(out.parts.listing).toBe("history_missing");
    expect(out.listingHistoryMissing).toBe(true);
  });

  it("vēsture atrasta - statuss filled, atkārtojums nav vajadzīgs", async () => {
    priceHistory.mockResolvedValue({
      found: true,
      message: "ok",
      rows: [{ date: "22.09.2026", price: 4650 }],
      durationDays: 72,
      oldestDate: "22.09.2026",
      newestDate: "22.09.2026",
      priceChangeEur: 0,
      listingUrl: null,
    });
    aiSnapshot.mockResolvedValue(snapshot(SS, "Apraksts"));
    const out = await computeFreeSourceSeed(createDefaultSourceBlocks(), { listingUrl: SS });
    expect(out.parts.listing).toBe("filled");
    expect(out.listingHistoryMissing).toBe(false);
    expect(out.blocks.tirgus.listingCreated).toBe("22.09.2026");
  });

  it("ar roku ievadītu tekstu nepārraksta", async () => {
    aiSnapshot.mockResolvedValue(snapshot(SS, "Cits teksts"));
    const base = createDefaultSourceBlocks();
    base.listing_analysis = { ...base.listing_analysis, listingPasteRaw: "Operatora teksts" };
    const out = await computeFreeSourceSeed(base, { listingUrl: SS });
    expect(out.blocks.listing_analysis.listingPasteRaw).toBe("Operatora teksts");
  });

  it("mobile.de lapu NEKAD neprasa (tikai vēsture)", async () => {
    const md = "https://suchen.mobile.de/fahrzeuge/details.html?id=1";
    const out = await computeFreeSourceSeed(createDefaultSourceBlocks(), { listingUrl: md });
    expect(aiSnapshot).not.toHaveBeenCalled();
    expect(out.blocks.listing_analysis.listingPasteRaw).toBe("");
  });

  it("adify.lv vēstures saiti atver līdz īstajam sludinājumam", async () => {
    aiSnapshot.mockResolvedValue(snapshot(SS, "Apraksts no ss.com"));
    await computeFreeSourceSeed(createDefaultSourceBlocks(), {
      listingUrl: `https://adify.lv/history?url=${encodeURIComponent(SS)}`,
    });
    expect(aiSnapshot).toHaveBeenCalledWith(SS);
  });

  it("klienta saitei nav apraksta - ņem jaunāko saiti no vēstures, ja tas pats auto (ne mobile.de)", async () => {
    const newer = "https://www.ss.com/msg/lv/transport/cars/audi/a4/yyyyy.html";
    priceHistory.mockResolvedValue({
      ...noHistory,
      found: true,
      rows: [{ date: "01.10.2026", price: 5000, year: 2015 }],
      listingUrl: newer,
    });
    aiSnapshot.mockImplementation(async (u: string) =>
      u === newer ? withOptions(snapshot(u, "Jaunākais apraksts"), [{ label: "Izlaiduma gads", value: "2015" }]) : snapshot(u, null),
    );
    const base = createDefaultSourceBlocks();
    base.csdd = { ...base.csdd, makeModel: "AUDI A4", modelYear: "2015" };
    const out = await computeFreeSourceSeed(base, { listingUrl: SS });
    expect(aiSnapshot).toHaveBeenCalledWith(newer);
    expect(out.blocks.listing_analysis.listingPasteRaw).toContain("Jaunākais apraksts");
  });
});

function withOptions(s: ListingAiSnapshot, options: { label: string; value: string }[]): ListingAiSnapshot {
  return { ...s, options };
}

/** Izdomāti VIN un saites (nekādu reālu auto datu). */
const ORDER_VIN = "W0L0ZZZ0X0SYN0001";
const OTHER_VIN = "W0L0ZZZ0X0SYN0002";
const CLIENT_URL = "https://www.ss.com/msg/lv/transport/cars/opel/vivaro/klients.html";
const OTHER_URL = "https://www.ss.com/msg/lv/transport/cars/opel/vivaro/cits-auto.html";

/** Vēsture, ko Adify / tirgusdati.lv atgrieza par CITA auto vecāku sludinājumu. */
const otherCarHistory = {
  found: true,
  message: "ok",
  rows: [{ date: "11.11.2026", price: 10500, mileage: 270000, year: 2016, delta: 0 }],
  durationDays: 30,
  oldestDate: "11.11.2026",
  newestDate: "11.11.2026",
  priceChangeEur: 0,
  listingUrl: OTHER_URL,
};

function clientListing(description: string | null): ListingAiSnapshot {
  return {
    ...snapshot(CLIENT_URL, description),
    pageTitle: "Opel Vivaro",
    currentKm: "238 000 km",
    postedDateRaw: "10.12.2026",
    options: [
      { label: "Marka", value: "Opel Vivaro" },
      { label: "Izlaiduma gads", value: "2012" },
    ],
  };
}

function otherCarListing(): ListingAiSnapshot {
  return {
    ...snapshot(OTHER_URL, "Cita auto apraksts, 1.6 dīzelis"),
    pageTitle: "Opel Vivaro",
    currentKm: "270 000 km",
    postedDateRaw: "11.11.2026",
    options: [
      { label: "Marka", value: "Opel Vivaro" },
      { label: "Izlaiduma gads", value: "2016" },
    ],
  };
}

describe("computeFreeSourceSeed - cita auto vēsture netiek ielikta", () => {
  beforeEach(() => {
    priceHistory.mockReset();
    aiSnapshot.mockReset();
  });

  it("klienta sludinājums ielasās ar aprakstu - vēsture par cita gada auto netiek lietota, apraksts no klienta saites", async () => {
    priceHistory.mockResolvedValue(otherCarHistory);
    aiSnapshot.mockImplementation(async (u: string) => (u === CLIENT_URL ? clientListing("Tikko ievests no Vācijas") : otherCarListing()));
    const out = await computeFreeSourceSeed(createDefaultSourceBlocks(), { vin: ORDER_VIN, listingUrl: CLIENT_URL });
    expect(aiSnapshot).not.toHaveBeenCalledWith(OTHER_URL);
    expect(out.blocks.listing_analysis.listingPasteRaw).toContain("Tikko ievests no Vācijas");
    expect(out.blocks.listing_analysis.listingPasteRaw).not.toContain("Cita auto apraksts");
    expect(out.blocks.tirgus.priceHistory.some((r) => r.price === 10500)).toBe(false);
    expect(out.blocks.tirgus.listingMileageOdometer).not.toContain("270");
    expect(out.parts.listing).toBe("history_other_vehicle");
    expect(out.listingHistoryMissing).toBe(false);
  });

  it("klienta saite bez apraksta un nav ar ko apstiprināt - cita sludinājuma lapu neielasa un neko neieliek", async () => {
    priceHistory.mockResolvedValue({ ...otherCarHistory, rows: [{ ...otherCarHistory.rows[0]!, year: null }] });
    aiSnapshot.mockImplementation(async (u: string) => (u === CLIENT_URL ? snapshot(CLIENT_URL, null) : otherCarListing()));
    const out = await computeFreeSourceSeed(createDefaultSourceBlocks(), { vin: ORDER_VIN, listingUrl: CLIENT_URL });
    expect(aiSnapshot).not.toHaveBeenCalledWith(OTHER_URL);
    expect(out.blocks.tirgus.priceHistory).toHaveLength(0);
    expect(out.blocks.listing_analysis.listingPasteRaw).not.toContain("Cita auto apraksts");
  });

  it("vēsture apstiprināta pēc gada, bet cita saite rāda citu VIN - tās aprakstu neliek", async () => {
    priceHistory.mockResolvedValue({ ...otherCarHistory, rows: [{ ...otherCarHistory.rows[0]!, year: 2012 }] });
    aiSnapshot.mockImplementation(async (u: string) =>
      u === CLIENT_URL
        ? { ...clientListing(null), description: null }
        : withOptions(otherCarListing(), [
            { label: "Izlaiduma gads", value: "2012" },
            { label: "VIN kods", value: OTHER_VIN },
          ]),
    );
    const out = await computeFreeSourceSeed(createDefaultSourceBlocks(), { vin: ORDER_VIN, listingUrl: CLIENT_URL });
    expect(out.blocks.listing_analysis.listingPasteRaw).not.toContain("Cita auto apraksts");
  });

  it("cita saite ar to pašu VIN - apraksts tiek ņemts", async () => {
    priceHistory.mockResolvedValue({ ...otherCarHistory, rows: [{ ...otherCarHistory.rows[0]!, year: 2012 }] });
    aiSnapshot.mockImplementation(async (u: string) =>
      u === CLIENT_URL
        ? { ...clientListing(null), description: null }
        : withOptions(otherCarListing(), [{ label: "VIN kods", value: ORDER_VIN }]),
    );
    const out = await computeFreeSourceSeed(createDefaultSourceBlocks(), { vin: ORDER_VIN, listingUrl: CLIENT_URL });
    expect(out.blocks.listing_analysis.listingPasteRaw).toContain("Cita auto apraksts");
  });

  it("pašas klienta saites vēsture ar saskanīgu gadu tiek ielikta", async () => {
    priceHistory.mockResolvedValue({
      ...otherCarHistory,
      rows: [{ date: "10.12.2026", price: 9000, mileage: 238000, year: 2012, delta: 0 }],
      listingUrl: CLIENT_URL,
    });
    aiSnapshot.mockResolvedValue(clientListing("Apraksts"));
    const out = await computeFreeSourceSeed(createDefaultSourceBlocks(), { vin: ORDER_VIN, listingUrl: CLIENT_URL });
    expect(out.blocks.tirgus.priceHistory.some((r) => r.price === 9000)).toBe(true);
    expect(out.parts.listing).toBe("filled");
  });
});
