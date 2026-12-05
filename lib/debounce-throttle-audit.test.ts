/**
 * Debounce / throttle audits: docs/audits/debounce-throttle.md
 * Solis 2: helperu uzvedība ar fake timers; atlikušais parāds tikai „lēmums” DEB.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IrissPasutijumiListOrder } from "@/lib/iriss-pasutijumi-types";
import { isStaleAsyncGeneration } from "@/lib/async-request-generation";
import {
  ADMIN_DASHBOARD_QUERY_DEBOUNCE_MS,
  buildAdminDashboardOrderSearchHref,
} from "@/lib/admin-dashboard-order-search-url";
import { createDebouncedRunner } from "@/lib/debounced-runner";
import { flushPendingIrissListOrderPersist, IRISS_LIST_ORDER_PERSIST_DEBOUNCE_MS } from "@/lib/iriss-list-order-persist-flush";

/** Atlikušie DEB ar lēmumu „labot”, kas solī 2 nav skarti (DEB-010, 020, 031, 032). */
export const DEBOUNCE_THROTTLE_KNOWN_DEBT_COUNT = 4;

describe("debounce-throttle helpers (solis 2)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("createDebouncedRunner izpilda pēc delay un flush agri izsauc fn", () => {
    const runner = createDebouncedRunner(300, globalThis);
    const calls: number[] = [];
    runner.schedule(() => calls.push(1));
    expect(calls).toEqual([]);
    expect(runner.pending()).toBe(true);
    runner.flush();
    expect(calls).toEqual([1]);
    expect(runner.pending()).toBe(false);
    vi.advanceTimersByTime(300);
    expect(calls).toEqual([1]);
  });

  it("createDebouncedRunner cancel neļauj timeout izpildīt", () => {
    const runner = createDebouncedRunner(200, globalThis);
    const calls: number[] = [];
    runner.schedule(() => calls.push(1));
    runner.cancel();
    vi.advanceTimersByTime(400);
    expect(calls).toEqual([]);
  });

  it("isStaleAsyncGeneration atšķir novecojušu atbildi", () => {
    expect(isStaleAsyncGeneration(1, 2)).toBe(true);
    expect(isStaleAsyncGeneration(2, 2)).toBe(false);
  });

  it("flushPendingIrissListOrderPersist atceļ taimeri un persistē pēdējo secību", () => {
    const timerRef = { current: 99 as number | null };
    const persisted: string[] = [];
    const cleared: number[] = [];
    const order: IrissPasutijumiListOrder = { pinnedOrder: ["a"], unpinnedOrder: ["b"] };
    flushPendingIrissListOrderPersist(timerRef, order, (o) => persisted.push(o.pinnedOrder[0] ?? ""), (id) => {
      cleared.push(id);
    });
    expect(cleared).toEqual([99]);
    expect(timerRef.current).toBeNull();
    expect(persisted).toEqual(["a"]);
  });

  it("buildAdminDashboardOrderSearchHref saglabā 300 ms konstanti un URL parametrus", () => {
    expect(ADMIN_DASHBOARD_QUERY_DEBOUNCE_MS).toBe(300);
    expect(IRISS_LIST_ORDER_PERSIST_DEBOUNCE_MS).toBe(380);
    const href = buildAdminDashboardOrderSearchHref(
      "/admin/dashboard",
      new URLSearchParams("limit=50"),
      { q: "  vin123 ", sort: "oldest" },
      { q: "", sort: "newest" },
    );
    expect(href).toBe("/admin/dashboard?q=vin123&sort=oldest");
  });
});

describe("debounce / throttle audit debt (atlikušais)", () => {
  it.todo("DEB-010: OrderDetailWorkspace - viens servera autosave debounce slānis, ne ~7 s dubults");
  it.todo("DEB-020: sludinājumu search-costs debounce 800 ms (dokumentēts)");
  it.todo("DEB-031: Loģistikas directions paralēlie requesti uz bucket (ja vajag serializāciju)");
  it.todo("DEB-032: IRISS autosave PATCH rinda kā admin-workspace-persist-queue");
});