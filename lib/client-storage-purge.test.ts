import { describe, expect, it, vi } from "vitest";
import { DRAFT_MAX_AGE_MS, purgeStaleDraftStorage } from "@/lib/client-storage-purge";

function mem(): Storage {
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

describe("client-storage-purge", () => {
  it("dzēš vecu order-edits melnrakstu", () => {
    const ls = mem();
    vi.stubGlobal("localStorage", ls);
    vi.stubGlobal("window", { localStorage: ls });
    const old = new Date(Date.now() - DRAFT_MAX_AGE_MS - 1000).toISOString();
    ls.setItem(
      "provin-admin-order-edits-v1-cs_old",
      JSON.stringify({ savedAt: old, orderEdits: { vin: "ZZ999999999ZZZZZ9" } }),
    );
    const r = purgeStaleDraftStorage();
    expect(r.removed).toBe(1);
    expect(ls.getItem("provin-admin-order-edits-v1-cs_old")).toBeNull();
    vi.unstubAllGlobals();
  });
});