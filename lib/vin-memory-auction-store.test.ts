import { describe, expect, it } from "vitest";
import { parseStoredArchiveCounts } from "@/lib/vin-memory-auction-store";
import { emptyArchiveCounts } from "@/lib/vin-memory-auction";

describe("Izsoļu arhīva skaitītāju kešs", () => {
  it("no keša saglabā kopsummas, ne tikai avotus (VIN / Novērojumi nav 0)", () => {
    const base = emptyArchiveCounts();
    base.bySource.openline = { vins: 150, observations: 191 };
    const stored = {
      ...base,
      vins: 4321,
      observations: 9876,
      countedAt: "2026-12-02T20:00:00.000Z",
      shards: 12,
      partial: false,
      recent: [],
    };
    const parsed = parseStoredArchiveCounts(JSON.parse(JSON.stringify(stored)));
    expect(parsed?.vins).toBe(4321);
    expect(parsed?.observations).toBe(9876);
    expect(parsed?.bySource.openline).toEqual({ vins: 150, observations: 191 });
    expect(parsed?.shards).toBe(12);
  });

  it("bojāts kešs - null (pārrēķina)", () => {
    expect(parseStoredArchiveCounts({ countedAt: "x" })).toBeNull();
  });
});
