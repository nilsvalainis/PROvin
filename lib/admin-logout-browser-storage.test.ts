import { describe, expect, it, vi } from "vitest";
import {
  adminClientLogout,
  clearAdminSensitiveLocalStorage,
  shouldClearAdminStorageKey,
} from "@/lib/admin-logout-browser-storage";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => {
      map.delete(k);
    },
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

describe("admin logout browser storage", () => {
  it("noņem darba zonas, VIN SCAN, meklēšanu un copilot atslēgas", () => {
    expect(shouldClearAdminStorageKey("provin-admin-search-recent")).toBe(true);
    expect(shouldClearAdminStorageKey("provin-vin-scan-v2:ZZ999ZZ999ZZZZZ99")).toBe(true);
    expect(shouldClearAdminStorageKey("provin-admin-copilot-chat-v1:cs_ZZ9999")).toBe(true);
    expect(shouldClearAdminStorageKey("provin-admin-client-id")).toBe(false);

    const ls = memoryStorage();
    ls.setItem("provin-admin-workspace-v3-cs_1", "{}");
    ls.setItem("provin-admin-search-recent", "[]");
    ls.setItem("provin-vin-scan-history-v1", "[]");
    ls.setItem("provin-admin-client-id", "x");
    clearAdminSensitiveLocalStorage(ls);
    expect(ls.getItem("provin-admin-client-id")).toBe("x");
    expect(ls.getItem("provin-admin-search-recent")).toBeNull();
    expect(ls.getItem("provin-vin-scan-history-v1")).toBeNull();
    expect(ls.getItem("provin-admin-workspace-v3-cs_1")).toBeNull();
  });

  it("adminClientLogout tīra krātuvi arī ja POST izmet kļūdu", async () => {
    const ls = memoryStorage();
    ls.setItem("provin-admin-search-recent", "[]");
    vi.stubGlobal("window", { localStorage: ls });
    vi.stubGlobal("indexedDB", undefined);
    await adminClientLogout(() => Promise.reject(new Error("net"))).catch(() => undefined);
    vi.unstubAllGlobals();
    expect(ls.getItem("provin-admin-search-recent")).toBeNull();
  });
});