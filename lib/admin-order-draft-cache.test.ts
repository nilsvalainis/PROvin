import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("admin order draft cache (SD-008)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-04T12:00:00.000Z"));
    vi.stubEnv("ADMIN_ORDER_DRAFT_CACHE_TTL_MS", "15000");
  });

  afterEach(async () => {
    const { invalidateAllOrderDraftCache } = await import("@/lib/admin-order-draft-cache");
    invalidateAllOrderDraftCache();
    vi.unstubAllEnvs();
    vi.useRealTimers();
    vi.resetModules();
  });

  it("refetches after default 15s TTL", async () => {
    vi.resetModules();
    const { readOrderDraftCached } = await import("@/lib/admin-order-draft-cache");
    const fetcher = vi.fn(async () => ({ version: 1, sessionId: "cs_test", edits: {} }) as never);
    await readOrderDraftCached("cs_test", fetcher);
    await readOrderDraftCached("cs_test", fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(15_001);
    await readOrderDraftCached("cs_test", fetcher);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("invalidate forces immediate refetch", async () => {
    vi.resetModules();
    const { readOrderDraftCached, invalidateOrderDraftCache } = await import("@/lib/admin-order-draft-cache");
    const fetcher = vi.fn(async () => ({ version: 1, sessionId: "cs_test", edits: {} }) as never);
    await readOrderDraftCached("cs_test", fetcher);
    invalidateOrderDraftCache("cs_test");
    await readOrderDraftCached("cs_test", fetcher);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});