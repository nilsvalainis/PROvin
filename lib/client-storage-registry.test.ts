import { describe, expect, it, vi } from "vitest";
import { classifyClientStorageKey, clearCacheStorageOnLogout } from "@/lib/client-storage-registry";
import { COPILOT_CHAT_STORAGE_PREFIX as CHAT_PREFIX } from "@/lib/admin-copilot-local-storage";

describe("client-storage-registry", () => {
  it("klasificē melnrakstu un kešu", () => {
    expect(classifyClientStorageKey("provin-admin-order-edits-v1-cs_x")).toBe("draft");
    expect(classifyClientStorageKey(`${CHAT_PREFIX}cs_x`)).toBe("cache");
    expect(classifyClientStorageKey("provin-menu-v3-pro")).toBe("preference");
  });

  it("logout notīra tikai keša atslēgas", () => {
    const map = new Map<string, string>();
    const local: Storage = {
      get length() {
        return map.size;
      },
      clear: () => map.clear(),
      key: (i) => [...map.keys()][i] ?? null,
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => void map.set(k, v),
      removeItem: (k) => void map.delete(k),
    };
    const session = memSession();
    vi.stubGlobal("localStorage", local);
    vi.stubGlobal("sessionStorage", session);

    local.setItem(`${CHAT_PREFIX}cs1`, "x");
    local.setItem("provin-admin-order-edits-v1-cs1", "y");
    session.setItem("admin-badge:/api/x", "{}");

    const r = clearCacheStorageOnLogout();
    expect(r.removedLocal).toBeGreaterThanOrEqual(1);
    expect(local.getItem("provin-admin-order-edits-v1-cs1")).toBe("y");
    expect(local.getItem(`${CHAT_PREFIX}cs1`)).toBeNull();
    vi.unstubAllGlobals();
  });
});

function memSession(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}