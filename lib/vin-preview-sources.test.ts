import { describe, expect, it, vi } from "vitest";
import type { VinObservation } from "@/lib/vin-memory";
import { VIN_PREVIEW_SOURCES, archivePreviewItems, indicatorPreviewItems, runVinPreview, type VinPreviewSource } from "@/lib/vin-preview-sources";

const VIN = "WVWZZZ3CZJE123456";
const obs = (o: Partial<VinObservation>): VinObservation => ({ date: "2024-03-10", source: "autobid", km: null, ...o });
const src = (id: string, read: VinPreviewSource["read"], permission: VinPreviewSource["permission"] = "public"): VinPreviewSource => ({ id, permission, read });
const never = () => new Promise<never>(() => undefined);

describe("archivePreviewItems", () => {
  it("skaita tikai izsoļu novērojumus; viena lote vairākās naktīs ir viens ieraksts", () => {
    const items = archivePreviewItems([
      obs({ km: 150_000, date: "2023-05-01" }),
      obs({ km: 150_000, date: "2023-05-02" }),
      obs({ km: 184_000, source: "openline", auctionId: "L1" }),
    ]);
    expect(items).toEqual([
      { type: "mileage", count: 2, from: 2023, to: 2024 },
      { type: "auctions", count: 2, from: 2023, to: 2024 },
    ]);
  });

  it("neatklāj, ka auto kāds jau pasūtījis vai vērtējis, un nerāda maksas API datus", () => {
    const photos = [{ id: "ih_ph_000000000000000000000000" }];
    expect(
      archivePreviewItems([
        obs({ source: "order", km: 1000 }),
        obs({ source: "quick_eval", km: 2000 }),
        obs({ source: "logistics", km: 3000 }),
        obs({ source: "thecarapi", km: 4000, photos }),
      ]),
    ).toEqual([]);
  });
});

describe("indicatorPreviewItems", () => {
  const row = { id: "esyn" as const, summary: "", status: "found" as const };
  it("apskates un nobraukums ar gadiem; numurzīme no kopsavilkuma neiet līdzi", () => {
    const items = indicatorPreviewItems({
      ...row,
      summary: "VW Golf, AB12345",
      inspections: [{ date: "2020-01-01", result: "", odometer: "" }, { date: "2022-01-01", result: "", odometer: "" }],
      mileage: [{ date: "2022-01-01", odometer: "100 000 km", source: "esyn" }],
    });
    expect(items).toEqual([
      { type: "mileage", count: 1, from: 2022, to: 2022 },
      { type: "inspections", count: 2, from: 2020, to: 2022 },
    ]);
  });
  it("servisa skaits no kopsavilkuma", () => {
    expect(indicatorPreviewItems({ id: "dsb", status: "found", summary: "7 servisa ieraksti (VW Golf). Pilns pārskats ir maksas" })).toEqual([
      { type: "service", count: 7 },
    ]);
  });
  it("«nav» ir tukšs, bet noildze, bloķēts un nepilna atbilde ir kļūda, ne nulle", () => {
    expect(indicatorPreviewItems({ ...row, status: "none" })).toEqual([]);
    for (const status of ["timeout", "blocked", "unknown", "config_missing"] as const) {
      expect(() => indicatorPreviewItems({ ...row, status })).toThrow();
    }
    expect(() => indicatorPreviewItems(row)).toThrow();
    expect(() => indicatorPreviewItems({ id: "dsb", status: "found", summary: "VW Golf" })).toThrow();
  });
});

describe("runVinPreview", () => {
  it("avotus bez atļaujas neizsauc", async () => {
    const read = vi.fn(async () => [{ type: "photos" as const, count: 9 }]);
    expect(await runVinPreview(VIN, { sources: [src("a", async () => []), src("b", read, "ask")] })).toEqual({ items: [], state: "empty" });
    expect(read).not.toHaveBeenCalled();
    expect(VIN_PREVIEW_SOURCES.filter((s) => s.permission === "public").map((s) => s.id)).toEqual(["archive"]);
  });

  it("rezultāti ienāk pakāpeniski", async () => {
    const seen: number[] = [];
    const result = await runVinPreview(VIN, {
      sources: [
        src("lēns", async () => {
          await new Promise((r) => setTimeout(r, 20));
          return [{ type: "service", count: 3 }];
        }),
        src("ātrs", async () => [{ type: "mileage", count: 12 }]),
      ],
      onItems: (items) => seen.push(items.length),
    });
    expect(seen).toEqual([1, 2]);
    expect(result).toEqual({ state: "found", items: [{ type: "mileage", count: 12 }, { type: "service", count: 3 }] });
  });

  it("laika limits: atdod paspēto; iekāries avots bez citiem atradumiem nav «ierakstu nav»", async () => {
    const some = await runVinPreview(VIN, { budgetMs: 15, sources: [src("a", async () => [{ type: "mileage", count: 1 }]), src("b", never)] });
    expect(some).toEqual({ state: "found", items: [{ type: "mileage", count: 1 }] });
    expect(await runVinPreview(VIN, { budgetMs: 15, sources: [src("a", async () => []), src("b", never)] })).toEqual({ items: [], state: "unavailable" });
  });

  it("avota kļūda klusē, un žurnālā nav VIN", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const boom = src("a", async () => {
      throw new Error(`kļūda ${VIN}`);
    });
    expect(await runVinPreview(VIN, { sources: [boom, src("b", async () => [])] })).toEqual({ items: [], state: "unavailable" });
    expect(JSON.stringify(warn.mock.calls)).not.toContain(VIN);
    warn.mockRestore();
  });
});
