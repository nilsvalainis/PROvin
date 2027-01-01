import { describe, expect, it } from "vitest";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { buildCompactCards, layoutCompactCards, mileageTableRows, type CardArea, type CompactCard, quickEvalCsddFailed, withoutSourceName } from "@/lib/quick-eval-compact";
import { dropRecallFlags } from "@/lib/quick-eval-auto-core";
import { firstFilledLine } from "@/lib/quick-eval-cards";
import { buildQuickEvalLtabView, detectMileageDrops, distinctMileagePoints, parseProblemsAiPayload, sanitizeQuickEvalClientComment, type QuickEvalMileagePoint } from "@/lib/quick-eval-summary";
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
  const sources = quickEvalSources(b.cards, b.v4.rows);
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
  expect(dropRecallFlags([{ text: "Atsaukumi: 2" }, { text: "Vēsture vairākās valstīs" }])).toEqual([{ text: "Vēsture vairākās valstīs" }]);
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

describe("kartīšu izkārtojums", () => {
  const mk = (o: Partial<Record<CompactCard["kind"], number>>) => (["csdd", "auction", "listing", "country", "small"] as const).flatMap((kind) => Array.from({ length: o[kind] ?? 0 }, (_, i) => ({ key: `${kind}${i}`, kind })));
  /** Katra režģa šūna aizņemta tieši vienreiz - nav ne caurumu, ne pārklāšanās. */
  function full(areas: CardArea[], width: number) {
    const used = new Map<string, number>();
    for (const a of areas) for (let r = a.row; r < a.row + a.rows; r++) for (let c = a.col; c < a.col + a.cols; c++) used.set(`${r}:${c}`, (used.get(`${r}:${c}`) ?? 0) + 1);
    const rows = Math.max(...areas.map((a) => a.row + a.rows - 1));
    return used.size === rows * width && [...used.values()].every((n) => n === 1);
  }

  it("nav tukšumu un pārklāšanās nevienā avotu skaitā", () => {
    for (let auction = 0; auction <= 4; auction++)
      for (let listing = 0; listing <= 1; listing++)
        for (let country = 0; country <= 6; country++)
          for (let small = 1; small <= 9; small++) {
            const cards = mk({ csdd: 1, auction, listing, country, small });
            const at = layoutCompactCards(cards);
            const name = JSON.stringify({ auction, listing, country, small });
            expect(Object.keys(at), name).toHaveLength(cards.length + 1);
            expect(full(Object.values(at).map((x) => x.desk), 12), `dators ${name}`).toBe(true);
            expect(full(Object.values(at).map((x) => x.phone), 6), `telefons ${name}`).toBe(true);
          }
  });

  it("maketa secība: CSDD, nobraukums, izsole, sludinājums; mazās vienā rindā zem tām", () => {
    const at = layoutCompactCards(mk({ csdd: 1, auction: 1, listing: 1, country: 2, small: 4 }));
    expect(["csdd0", "nobraukums", "auction0", "listing0"].map((k) => at[k]!.desk.col)).toEqual([1, 4, 7, 10]);
    expect([0, 1, 2, 3].map((i) => at[`small${i}`]!.desk)).toEqual([1, 4, 7, 10].map((col) => ({ row: 3, col, rows: 1, cols: 3 })));
  });

  it("viena lieka mazā kartīte ietilpst otrajā rindā, telefonā nepāra pēdējā - pilnā platumā", () => {
    const at = layoutCompactCards(mk({ csdd: 1, auction: 1, listing: 1, small: 3 }));
    expect(Math.max(...Object.values(at).map((x) => x.desk.row))).toBe(2);
    expect(at.small2!.phone.cols).toBe(6);
  });
});

it("ātrā vērtējuma AI izeja: atsaukumu teikumi un modeļa kaišu rindas par atsaukumiem krīt ārā", () => {
  expect(sanitizeQuickEvalClientComment("Vēsturē ir ieraksti, kas prasa uzmanību. Šim modelim ir ražotāja atsaukumi.")).toBe("Vēsturē ir ieraksti, kas prasa uzmanību.");
  const parsed = parseProblemsAiPayload({ lines: [{ node: "engine", text: "Ražotāja atsaukums degvielas sūknim" }, { node: "engine", text: "Zobsiksna un ūdens sūknis nolietojas" }] });
  expect(parsed?.lines.map((l) => l.text).join()).toMatch(/^Zobsiksna[^,]*$/);
});

describe("kartītes bez trokšņa", () => {
  it.each([
    ["AutoDNA priekšskatījums: 70 ieraksti · vēsture 19", "AutoDNA (priekšskatījums)", "70 ieraksti · vēsture 19"],
    ["autoistorija.lt priekšskatījums: 9+ ieraksti · bildes", "autoistorija.lt", "9+ ieraksti · bildes"],
    ["1 ieraksts CARFAX priekšskatījumā (EU 1)", "CARFAX.eu", "1 ieraksts (EU 1)"],
    ["Atrasts · 6 ieraksti", "CARFAX.eu", "Atrasts · 6 ieraksti"],
    ["Volvo V60, 2018", "Volvo serviss", "Volvo V60, 2018"],
  ])("%s", (text, title, want) => expect(withoutSourceName(text, title)).toBe(want));
  it("tukšu reģistra lauku nerāda", () => {
    expect(firstFilledLine("ātruma ierobežojums: -")).toBe("");
    expect(firstFilledLine("ātruma ierobežojums: -\nTaksometrs: jā · Līzings: -")).toBe("Taksometrs: jā");
  });
});
