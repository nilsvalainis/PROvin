import { describe, expect, it } from "vitest";
import {
  parseJsonArray,
  parseStorageJson,
  safeGetItem,
  safeRemoveItem,
  safeSetItem,
  stringifyStorageJson,
} from "@/lib/safe-browser-storage";

function mem(): Storage {
  const map = new Map<string, string>();
  return {
    length: 0,
    clear: () => map.clear(),
    key: () => null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

describe("safe-browser-storage", () => {
  it("safeGetItem/setItem/removeItem neiet bojā pie kvotas", () => {
    const s = mem();
    expect(safeSetItem(s, "a", "1")).toBe(true);
    expect(safeGetItem(s, "a")).toBe("1");
    safeRemoveItem(s, "a");
    expect(safeGetItem(s, "a")).toBeNull();

    const bad: Storage = {
      ...s,
      setItem: () => {
        throw new DOMException("QuotaExceededError", "QuotaExceededError");
      },
    };
    expect(safeSetItem(bad, "x", "y")).toBe(false);
  });

  it("parseStorageJson atbalsta v+payload aploksni", () => {
    const raw = stringifyStorageJson({ n: 1 }, { schemaVersion: 2 });
    const parsed = parseStorageJson(raw, (v) =>
      v && typeof v === "object" && "n" in (v as object) ? (v as { n: number }) : null,
    );
    expect(parsed?.n).toBe(1);
  });

  it("parseJsonArray ierobežo garumu", () => {
    const raw = JSON.stringify([1, 2, 3, 4]);
    expect(parseJsonArray(raw, (x) => (typeof x === "number" ? x : null), 2)).toEqual([1, 2]);
  });
});