import { beforeEach, describe, expect, it, vi } from "vitest";

import { createMemoryBlob } from "@/lib/testing/memory-blob";

const mem = createMemoryBlob();
vi.mock("@vercel/blob", () => mem.api);
vi.mock("@/lib/admin-order-draft-store", () => ({
  getOrderDraftBlobConfig: () => ({ token: "t", prefix: "o/" }),
  getOrderDraftStorageDir: () => null,
  isSafeOrderDraftSessionId: () => true,
}));

const { readAuctionArchiveOffers } = await import("@/lib/auction-archive-offer-store");

const IDS = Array.from({ length: 50 }, (_, i) => `cs_${i}`);
const gets = () => mem.take().filter((o) => o.op === "get").map((o) => o.key);

describe("izsoļu arhīva piedāvājumi sarakstam", () => {
  beforeEach(() => {
    mem.reset();
    mem.set("o/auction_archive_offers/cs_7.json", { sessionId: "cs_7" });
    mem.set("o/auction_archive_offers/cs_7/report.json", {});
  });

  it("lasa tikai esošos piedāvājumus, ne 404 katram dīlera pasūtījumam", async () => {
    await readAuctionArchiveOffers(IDS);
    expect(gets()).toEqual(["o/auction_archive_offers/cs_7.json"]);
  });

  it("ja `list` neizdodas, pārbauda visus, lai statuss sarakstā nepazūd", async () => {
    mem.fail.list = true;
    await readAuctionArchiveOffers(IDS);
    expect(gets()).toHaveLength(50);
  });

  it("bez dīlera pasūtījumiem krātuvi neaiztiek", async () => {
    await readAuctionArchiveOffers([]);
    expect(mem.take()).toEqual([]);
  });
});
