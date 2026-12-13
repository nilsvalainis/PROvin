import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const compute = vi.fn();
vi.mock("@/lib/admin-free-source-seed", () => ({ computeFreeSourceSeed: (...a: unknown[]) => compute(...a) }));
const readDraft = vi.fn();
vi.mock("@/lib/admin-order-draft-store", () => ({
  isSafeOrderDraftSessionId: () => true,
  patchOrderDraft: vi.fn(async () => ({ ok: true })),
  readOrderDraft: (...a: unknown[]) => readDraft(...a),
  upsertOrderDraftAutoIngest: vi.fn(async () => null),
}));
vi.mock("@/lib/order-listing-history-retry", () => ({
  dispatchListingHistoryRetry: vi.fn(async () => false),
  LISTING_PART_PENDING: "history_pending",
}));
vi.mock("@/lib/ecsdd-auto", () => ({ startEcsddLookup: vi.fn(async () => null) }));
vi.mock("@/lib/ltab-auto", () => ({ startLtabLookup: vi.fn(async () => null) }));

import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { effectiveSeedListingUrl, seedPaidOrderAutoSources } from "@/lib/admin-paid-order-source-seed";

const STRIPE_URL = "https://www.ss.com/msg/lv/transport/cars/opel/vivaro/no-stripe.html";
const OPERATOR_URL = "https://www.ss.com/msg/lv/transport/cars/opel/vivaro/operatora.html";
const SESSION = "cs_test_sintetisks0001";

describe("seedPaidOrderAutoSources - sludinājuma saite", () => {
  beforeEach(() => {
    compute.mockReset();
    readDraft.mockReset();
    compute.mockResolvedValue({
      blocks: createDefaultSourceBlocks(),
      parts: {},
      changed: false,
      listingFilled: false,
      listingHistoryMissing: false,
      resolvedVin: "",
    });
  });

  it("operatora labotā saite (orderEdits) uzvar Stripe saiti", async () => {
    readDraft.mockResolvedValue({ orderEdits: { listingUrl: OPERATOR_URL } });
    await seedPaidOrderAutoSources(SESSION, { vin: "W0L0ZZZ0X0SYN0001", listingUrl: STRIPE_URL });
    expect(compute).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ listingUrl: OPERATOR_URL }));
  });

  it("bez operatora saites ņem izsaucēja saiti", async () => {
    readDraft.mockResolvedValue(null);
    await seedPaidOrderAutoSources(SESSION, { vin: "W0L0ZZZ0X0SYN0001", listingUrl: STRIPE_URL });
    expect(compute).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ listingUrl: STRIPE_URL }));
  });

  it("operators saiti noņēma (tukša) - Stripe saiti atpakaļ neliek", () => {
    expect(effectiveSeedListingUrl("", STRIPE_URL)).toBe("");
    expect(effectiveSeedListingUrl(undefined, STRIPE_URL)).toBe(STRIPE_URL);
  });
});
