import { afterEach, describe, expect, it, vi } from "vitest";
import { loadAdminBadgeCountsCached, resetAdminBadgeCountsCacheForTests } from "@/lib/admin-badge-counts-cache";

vi.mock("@/lib/admin-badge-counts", () => ({
  loadAdminBadgeCounts: vi.fn(async () => ({
    openCount: 1,
    openOldestAt: null,
    unseenCount: 0,
    activeCount: 2,
    overdueCount: 0,
    urgentCount: 0,
    irissMatchCount: 0,
    irissLogisticsCount: 0,
    proHome: { orders: { count: 0, nearestDeadlineUnix: null }, dealers: { count: 0, nearestDeadlineUnix: null }, today: { revenueCents: 0, count: 0 } },
  })),
}));

describe("loadAdminBadgeCountsCached", () => {
  afterEach(() => {
    resetAdminBadgeCountsCacheForTests();
    vi.clearAllMocks();
  });

  it("returns cached counts within 25 s for the same admin key", async () => {
    const { loadAdminBadgeCounts } = await import("@/lib/admin-badge-counts");
    const a = await loadAdminBadgeCountsCached("admin:test-1");
    const b = await loadAdminBadgeCountsCached("admin:test-1");
    expect(a).toEqual(b);
    expect(loadAdminBadgeCounts).toHaveBeenCalledTimes(1);
  });

  it("loads again for a different admin key", async () => {
    const { loadAdminBadgeCounts } = await import("@/lib/admin-badge-counts");
    await loadAdminBadgeCountsCached("admin:a");
    await loadAdminBadgeCountsCached("admin:b");
    expect(loadAdminBadgeCounts).toHaveBeenCalledTimes(2);
  });
});