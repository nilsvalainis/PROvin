import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyListScrollSnapshot,
  buildListScrollRouteKey,
  clearListScrollRestore,
  readListScrollSnapshot,
  shouldRestoreListScroll,
  writeListScrollSnapshot,
} from "@/lib/list-scroll-restore";

describe("list-scroll-restore", () => {
  const routeKey = buildListScrollRouteKey("/admin/dashboard", "view=all");
  const sessionBacking = new Map<string, string>();

  const scrollTo = vi.fn();

  beforeEach(() => {
    sessionBacking.clear();
    scrollTo.mockClear();
    vi.stubGlobal("window", { scrollTo });
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => sessionBacking.get(key) ?? null,
      setItem: (key: string, value: string) => {
        sessionBacking.set(key, value);
      },
      removeItem: (key: string) => {
        sessionBacking.delete(key);
      },
      clear: () => {
        sessionBacking.clear();
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("buildListScrollRouteKey apvieno ceļu un query", () => {
    expect(buildListScrollRouteKey("/admin/iriss/pasutijumi", "")).toBe("/admin/iriss/pasutijumi");
    expect(buildListScrollRouteKey("/admin/dashboard", "a=1&b=2")).toBe("/admin/dashboard?a=1&b=2");
  });

  it("shouldRestoreListScroll ir true tikai ar back_forward un pending", () => {
    writeListScrollSnapshot(routeKey, { scrollY: 120, mainScrollTop: 0 });
    expect(shouldRestoreListScroll(routeKey, "navigate")).toBe(false);
    expect(shouldRestoreListScroll(routeKey, "reload")).toBe(false);
    expect(shouldRestoreListScroll(routeKey, "back_forward")).toBe(true);
  });

  it("jauna ienākšana (navigate) nelasa saglabāto snapšotu kā atjaunošanu", () => {
    writeListScrollSnapshot(routeKey, { scrollY: 400, mainScrollTop: 12, listLimit: 72 });
    expect(shouldRestoreListScroll(routeKey, "navigate")).toBe(false);
    clearListScrollRestore(routeKey);
    expect(readListScrollSnapshot(routeKey)).toBeNull();
  });

  it("applyListScrollSnapshot iestata window un admin-main-scroll", () => {
    const main = { scrollTop: 0 };
    vi.stubGlobal("document", {
      getElementById: (id: string) => (id === "admin-main-scroll" ? main : null),
    });
    applyListScrollSnapshot({ scrollY: 333, mainScrollTop: 44 });
    expect(scrollTo).toHaveBeenCalledWith(0, 333);
    expect(main.scrollTop).toBe(44);
  });
});