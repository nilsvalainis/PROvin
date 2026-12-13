import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const upsert = vi.fn(async () => ({ ok: true as const, updatedAt: "x" }));
vi.mock("@/lib/admin-order-draft-store", () => ({
  isSafeOrderDraftSessionId: () => true,
  readOrderDraft: vi.fn(async () => ({ autoIngest: { at: "t", parts: { csdd: "filled", listing: "history_pending" } } })),
  patchOrderDraft: vi.fn(),
  upsertOrderDraftAutoIngest: (...a: unknown[]) => upsert(...(a as [])),
}));
vi.mock("@/lib/listing-price-history", () => ({ fetchListingPriceHistory: vi.fn() }));
vi.mock("@/lib/listing-scrape-server", () => ({ fetchListingAiSnapshot: vi.fn() }));

import { applyAdifyHistoryLate } from "@/lib/admin-ss-lv-adify-autofill";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import type { AdifyListingHistorySnapshot } from "@/lib/adify-listing-history";
import { readOrderDraft, patchOrderDraft } from "@/lib/admin-order-draft-store";
import { fetchListingPriceHistory } from "@/lib/listing-price-history";
import { fetchListingAiSnapshot } from "@/lib/listing-scrape-server";
import { retryListingHistoryOnce, runListingHistoryRetries } from "@/lib/order-listing-history-retry";

const snap: AdifyListingHistorySnapshot = {
  found: true,
  message: "ok",
  rows: [
    { date: "28.11.2026", price: 3999 },
    { date: "22.09.2026", price: 4650 },
  ] as AdifyListingHistorySnapshot["rows"],
  durationDays: 72,
  oldestDate: "22.09.2026",
  newestDate: "28.11.2026",
  priceChangeEur: -651,
  listingUrl: null,
};

describe("applyAdifyHistoryLate", () => {
  it("aizstāj seed ielikto lapas datumu un papildina vēsturi", () => {
    const prev = { ...createDefaultSourceBlocks().tirgus, listingCreated: "29.11.2026", listingMileageDate: "29.11.2026", listingMileageOdometer: "289 000" };
    const next = applyAdifyHistoryLate(prev, snap, "29.11.2026")!;
    expect(next.listingCreated).toBe("22.09.2026");
    expect(next.listingMileageDate).toBe("22.09.2026");
    expect(next.listedForSale).toBe("72");
    expect(next.priceHistory).toHaveLength(2);
    expect(next.listingMileageOdometer).toBe("289 000");
  });
  it("nepārraksta operatora labotu datumu un dienas", () => {
    const prev = { ...createDefaultSourceBlocks().tirgus, listingCreated: "01.10.2026", listedForSale: "50" };
    const next = applyAdifyHistoryLate(prev, snap, "29.11.2026")!;
    expect(next.listingCreated).toBe("01.10.2026");
    expect(next.listedForSale).toBe("50");
    expect(next.priceHistory).toHaveLength(2);
  });
  it("null, ja vēsture jau ir vai snapshot nav atrasts", () => {
    const has = { ...createDefaultSourceBlocks().tirgus, priceHistory: snap.rows };
    expect(applyAdifyHistoryLate(has, snap, null)).toBeNull();
    expect(applyAdifyHistoryLate(createDefaultSourceBlocks().tirgus, { ...snap, found: false }, null)).toBeNull();
  });
});

describe("runListingHistoryRetries", () => {
  it("2 mēģinājumi, tad history_failed", async () => {
    upsert.mockClear();
    const retryOnce = vi.fn(async () => "missing" as const);
    const sleep = vi.fn(async () => {});
    await runListingHistoryRetries("s", "https://www.ss.lv/x.html", { retryOnce, sleep });
    expect(retryOnce).toHaveBeenCalledTimes(2);
    expect(upsert).toHaveBeenCalledWith("s", expect.objectContaining({ parts: expect.objectContaining({ csdd: "filled", listing: "history_failed" }) }));
  });
  it("apstājas pēc veiksmes un liek filled", async () => {
    upsert.mockClear();
    const retryOnce = vi.fn().mockResolvedValueOnce("missing").mockResolvedValueOnce("filled");
    await runListingHistoryRetries("s", "u", { retryOnce, sleep: async () => {} });
    expect(retryOnce).toHaveBeenCalledTimes(2);
    expect(upsert).toHaveBeenCalledWith("s", expect.objectContaining({ parts: expect.objectContaining({ listing: "filled" }) }));
  });
  it("pirmais veiksmīgs - otrs nenotiek", async () => {
    const retryOnce = vi.fn().mockResolvedValue("filled");
    await runListingHistoryRetries("s", "u", { retryOnce, sleep: async () => {} });
    expect(retryOnce).toHaveBeenCalledTimes(1);
  });
});

describe("retryListingHistoryOnce - cita auto vēsture", () => {
  it("vēsture par citu sludinājumu ar citu gadu - neko neraksta, rezultāts other_vehicle", async () => {
    const client = "https://www.ss.com/msg/lv/transport/cars/opel/vivaro/klients.html";
    const base = createDefaultSourceBlocks();
    base.csdd = { ...base.csdd, makeModel: "OPEL VIVARO", modelYear: "2012" };
    vi.mocked(readOrderDraft).mockResolvedValue({
      orderEdits: { vin: "W0L0ZZZ0X0SYN0001" },
      workspace: { sourceBlocks: base },
    } as never);
    vi.mocked(fetchListingPriceHistory).mockResolvedValue({
      ...snap,
      rows: [{ date: "11.11.2026", price: 10500, year: 2016 }] as AdifyListingHistorySnapshot["rows"],
      listingUrl: "https://www.ss.com/msg/lv/transport/cars/opel/vivaro/cits-auto.html",
    });
    vi.mocked(fetchListingAiSnapshot).mockResolvedValue(null as never);
    vi.mocked(patchOrderDraft).mockClear();
    await expect(retryListingHistoryOnce("s", client)).resolves.toBe("other_vehicle");
    expect(patchOrderDraft).not.toHaveBeenCalled();
  });

  it("other_vehicle - atkārtojumi apstājas, statuss history_other_vehicle", async () => {
    upsert.mockClear();
    const retryOnce = vi.fn().mockResolvedValue("other_vehicle");
    await runListingHistoryRetries("s", "u", { retryOnce, sleep: async () => {} });
    expect(retryOnce).toHaveBeenCalledTimes(1);
    expect(upsert).toHaveBeenCalledWith("s", expect.objectContaining({ parts: expect.objectContaining({ listing: "history_other_vehicle" }) }));
  });
});
