import { describe, expect, it } from "vitest";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { buildCompactCards, mileageTableRows, quickEvalCsddFailed, withoutRecallFlags, withoutRecalls } from "@/lib/quick-eval-compact";
import { buildQuickEvalLtabView, detectMileageDrops, distinctMileagePoints, type QuickEvalMileagePoint } from "@/lib/quick-eval-summary";
import { quickEvalBasics, quickEvalSources } from "@/lib/quick-eval-view";

const NOW = Date.parse("2027-01-01T12:00:00Z");
const VIN = "WVWZZZ3CZJE123456";
const row = (id: string, label: string, country: string, x: Record<string, unknown> = {}) => ({ id, label, country, status: "found", summary: "", detail: "", openUrl: "https://example.test", ...x });
const ROWS = [
  row("tjekbil", "Dānija · tjekbil", "DK", { mileage: [{ date: "2020-03-14", odometer: "61200", source: "apskate" }, { date: "2022-03-22", odometer: "118900", source: "apskate" }], inspections: [{ date: "2022-03-22", result: "Sekmīga" }] }),
  row("plc_auction", "Izsoļu arhīvs", "DE", { media: { photoCount: 17 }, auctions: [{ date: "2022-10-06", odometer: "138400 km", price: "11 250 €", damage: "Priekša", venue: "Izsole", photoUrls: [1, 2, 3, 4, 5].map((n) => `https://example.test/${n}`) }] }),
  row("carfax_eu", "CARFAX.eu", "EU", { summary: "Atrasts · 6 ieraksti" }),
  row("recall_vw", "VW Group atsaukumi", "OEM", { summary: "2 atsaukumi" }),
  row("vegvesen", "Norvēģija", "NO", { status: "timeout" }),
  row("rdw", "Nīderlande, RDW", "NL", { status: "none" }),
];
const CSDD = { makeModel: "VW Passat Variant", registrationNumber: "AB1234", vin: VIN, modelYear: "2018", firstRegistration: "2018-03-14", engineDisplacementCm3: "1968", enginePowerKw: "110", fuelType: "Dīzelis", nextInspectionDate: "2027-02-11" };

function setup(o: { csdd?: Record<string, unknown> | null; part?: string; loading?: boolean; claims?: boolean } = {}) {
  const csdd = o.csdd === undefined ? CSDD : o.csdd;
  const blocks = mergeSourceBlocksWithDefaults({
    ...(csdd ? { csdd } : {}),
    tirgus: { listedForSale: "87", listingCreated: "2026-10-05", priceHistory: [{ date: "2026-12-20", price: 13490 }, { date: "2026-10-05", price: 15990 }] },
  } as never);
  const at = "2026-12-31T10:00:00Z";
  const doc = { version: 1, peekId: "p", vin: VIN, sourceBlocks: blocks, createdAt: at, updatedAt: at, seed: { at, parts: { csdd: o.part ?? "ok", listing: "ok" } }, vinScan: { at, indicators: ROWS } } as never;
  const peek = { id: "p", email: "a@example.test", phone: "", listingUrl: "", vin: VIN, createdAt: at, status: "in_progress" } as never;
  const b = quickEvalBasics({ peek, doc, listingUrl: "", now: NOW });
  const sources = quickEvalSources(b.cards, withoutRecalls(b.v4.rows));
  const ltab = buildQuickEvalLtabView({ mark: o.claims ? "claims" : null, rows: o.claims ? [{ csngDate: "12.05.2023" } as never] : [] });
  return { sources, cards: buildCompactCards({ sources, csdd: blocks.csdd, tirgus: blocks.tirgus, ltab, loading: o.loading ?? false }) };
}
const line = (c: { lines: { k?: string; v: string }[] } | undefined, k: string) => c?.lines.find((l) => l.k === k);

describe("avotu kartītes", () => {
  it("CSDD pirmais, tad izsole, sludinājums, valstis, pārējie; atsaukumu nav", () => {
    const { cards } = setup({ claims: true });
    expect(cards.map((c) => c.key)).toEqual(["csdd", "plc_auction", "listing", "tjekbil", "carfax_eu", "ltab", "tuksie"]);
    expect(JSON.stringify(cards)).not.toMatch(/atsauk/i);
    const by = (k: string) => cards.find((c) => c.key === k);
    expect(line(by("csdd"), "Apskate līdz")?.v).toBe("11.02.2027");
    expect(by("plc_auction")).toMatchObject({ title: "Izsole · Vācija", right: "06.10.2022", tone: "bad", photosMore: 14 });
    expect(by("plc_auction")!.photos).toHaveLength(3);
    expect(line(by("plc_auction"), "Nobraukums")?.v).toBe("138 400 km");
    expect(line(by("listing"), "Kritums")?.v).toBe("-2 500 € (16 %)");
    expect(line(by("tjekbil"), "Nobraukums")).toMatchObject({ v: "118 900 km", tail: "22.03.2022" });
    expect(by("ltab")).toMatchObject({ tone: "bad", lines: [{ v: "1 zaudējums · 12.05.2023" }] });
    expect(by("tuksie")).toMatchObject({ tone: "bad", lines: [{ v: "Neatbild: Norvēģija" }] });
  });

  it("pēdējā apskate ar vērtējumu 1 - sarkana rinda", () => {
    const { cards } = setup({ csdd: { ...CSDD, technicalInspectionHistory: [{ date: "11.02.2026", inspectionType: "", ratingLabel: "", ratingLevel: 1, maxDefectLevel: 1, smokeCoefficient: "", notes: "", defects: [{ code: "", rating: "1", description: "Bremzes" }] }] } });
    expect(line(cards[0], "Pēdējā apskate")).toMatchObject({ v: "Vērtējums 1 · Bremzes", bad: true });
  });

  it("CSDD kļūda ir kļūda, «nav reģistrā» - nav", () => {
    const err = setup({ csdd: null, part: "error" });
    expect(quickEvalCsddFailed(err.sources.data, err.sources.empty)).toBe(true);
    expect(err.cards[0]!.lines).toEqual([{ v: "Dati nav saņemti", bad: true }]);
    const none = setup({ csdd: null, part: "not_found" });
    expect(quickEvalCsddFailed(none.sources.data, none.sources.empty)).toBe(false);
    expect(quickEvalCsddFailed(setup().sources.data, setup().sources.empty)).toBe(false);
  });

  it("ielases laikā nesauc avotus par neatbildējušiem", () => {
    const { cards } = setup({ csdd: null, part: "error", loading: true });
    expect(cards[0]!.lines).toEqual([{ v: "Ielasa…" }]);
    expect(cards.some((c) => c.key === "tuksie")).toBe(false);
  });
});

it("atsaukumu karogus izmet, pārējos atstāj", () => {
  expect(withoutRecallFlags([{ text: "Atsaukumi: 2" }, { text: "Vēsture vairākās valstīs" }])).toEqual([{ text: "Vēsture vairākās valstīs" }]);
});

describe("nobraukuma tabula", () => {
  const p = (date: string, km: number, kind: QuickEvalMileagePoint["kind"] = "inspection"): QuickEvalMileagePoint => ({ t: Date.parse(date), km, kind, source: "x", date });
  it("sludinājuma atkārtojumus izmet, apskates nē", () => {
    const pts = distinctMileagePoints([p("2025-01-01", 1000), p("2026-01-01", 2000, "listing"), p("2026-02-01", 2000, "listing"), p("2026-03-01", 2000)]);
    expect(pts.map((x) => x.kind)).toEqual(["inspection", "listing", "inspection"]);
  });
  it("jaunākie augšā; krituma rinda paliek, arī ja rindu par daudz", () => {
    const pts = [p("2018-01-01", 100_000), p("2019-01-01", 50_000), ...Array.from({ length: 12 }, (_, i) => p(`${2020 + Math.floor(i / 2)}-0${(i % 2) * 5 + 1}-01`, 60_000 + i * 1000))];
    const rows = mileageTableRows(pts, detectMileageDrops(pts), 5);
    expect(rows).toHaveLength(5);
    expect(rows[0]!.point.km).toBe(71_000);
    expect(rows[4]).toMatchObject({ point: { km: 50_000 }, drop: 50_000 });
  });
});
