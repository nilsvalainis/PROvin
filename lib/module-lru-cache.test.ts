import { describe, expect, it } from "vitest";
import { createModuleLruCache } from "@/lib/module-lru-cache";

describe("createModuleLruCache", () => {
  it("respektē TTL un LRU griestu", () => {
    const cache = createModuleLruCache<string>(2);
    const t0 = 1_000_000;
    cache.set("a", "A", 10_000, t0);
    cache.set("b", "B", 10_000, t0);
    expect(cache.getFresh("a", t0 + 1)).toBe("A");
    cache.set("c", "C", 10_000, t0 + 2);
    expect(cache.getFresh("b", t0 + 2)).toBeUndefined();
    expect(cache.getFresh("a", t0 + 11_000)).toBeUndefined();
  });

  it("izolē atslēgas", () => {
    const cache = createModuleLruCache<number>(10);
    cache.set("tenant-a", 1, 60_000);
    cache.set("tenant-b", 2, 60_000);
    expect(cache.getFresh("tenant-a")).toBe(1);
    expect(cache.getFresh("tenant-b")).toBe(2);
  });
});