import { describe, expect, it, vi } from "vitest";
import {
  readVinScanSnapshotCache,
  VIN_SCAN_SNAPSHOT_MAX_KEYS,
  writeVinScanSnapshotCache,
} from "@/lib/vin-scan/local-snapshot-cache";

function mem(): Storage {
  const map = new Map<string, string>();
  return {
    length: 0,
    clear: () => map.clear(),
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

describe("vin-scan local snapshot cache", () => {
  it("saglabā un nolasa snapshot", () => {
    const ls = mem();
    vi.stubGlobal("localStorage", ls);
    vi.stubGlobal("window", { localStorage: ls });
    writeVinScanSnapshotCache("ZZ999999999ZZZZZ9", { scannedAt: "t", indicators: [] });
    expect(readVinScanSnapshotCache<{ indicators: unknown[] }>("ZZ999999999ZZZZZ9")?.indicators).toEqual([]);
    vi.unstubAllGlobals();
  });

  it("ierobežo atslēgu skaitu", () => {
    const ls = mem();
    vi.stubGlobal("localStorage", ls);
    vi.stubGlobal("window", { localStorage: ls });
    for (let i = 0; i < VIN_SCAN_SNAPSHOT_MAX_KEYS + 5; i++) {
      writeVinScanSnapshotCache(`VIN${String(i).padStart(13, "0")}`, { n: i });
    }
    let vinKeys = 0;
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (k?.startsWith("provin-vin-scan-v2:") && !k.includes("index")) vinKeys++;
    }
    expect(vinKeys).toBeLessThanOrEqual(VIN_SCAN_SNAPSHOT_MAX_KEYS);
    vi.unstubAllGlobals();
  });
});