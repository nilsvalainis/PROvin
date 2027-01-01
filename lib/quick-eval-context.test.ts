import { describe, expect, it } from "vitest";
import { quickEvalContextFacts } from "@/lib/quick-eval-context";
import {
  QUICK_EVAL_COMMENT_VERSION,
  ensureRequiredSignals,
  buildAutoSignals,
  buildQuickEvalLtabView,
  buildQuickEvalMileagePoints,
  detectMileageDrops,
  distinctMileagePoints,
  applyQuickEvalOffer,
  draftCommentBody,
  mergeSignals,
  quickEvalRawCommentIssues,
  signalsForAiPrompt,
  strictAutoComment,
  type QuickEvalProblemLine,
} from "@/lib/quick-eval-summary";
import { buildListingPeekLibrary } from "@/lib/listing-peek-library";
import { quickEvalCommentTask } from "@/lib/quick-eval-view";
import { prettyVehicleTitle, type QuickEvalV4Row } from "@/lib/quick-eval-v4";
import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";

const tirgus = (o: Record<string, unknown>) => o as unknown as WorkspaceSourceBlocks["tirgus"];
const problems: QuickEvalProblemLine[] = [{ node: "gearbox", text: "Mehatronika.", source: "kb" }];
const BAD = /\d|igaunij|latvij|vācij|km\b|%|eksport|krāp|korekcij|autodna|carfax|csdd/i;

function signalsOf(facts: ReturnType<typeof quickEvalContextFacts>) {
  return mergeSignals(
    buildAutoSignals({ drops: [], ltab: buildQuickEvalLtabView({ mark: null }), flags: [], problems, context: facts, noReadings: facts.readings === 0 }),
    null,
  );
}

// A: Audi S8 (izdomāts VIN WAUZZZ4H0ED000000)
const rowsA: QuickEvalV4Row[] = [
  { id: "mnt_ee", label: "Igaunija · MNT", country: "EE", status: "found", summary: "", openUrl: "", mileage: [] },
  { id: "checkcar_vin", label: "Izsoļu portālu arhīvs", country: "", status: "found", summary: "", openUrl: "", media: { photoCount: 24 } },
];
const pointsA = buildQuickEvalMileagePoints([
  { date: "2020-05-01", odometer: "80000", source: "Apskate" },
  { date: "2026-05-01", odometer: "190000", source: "Apskate" },
]);
const factsA = quickEvalContextFacts({
  rows: rowsA,
  points: distinctMileagePoints(pointsA),
  tirgus: tirgus({ listedForSale: "87", priceHistory: [{ date: "2026-11-01", price: 17000, mileage: null, year: null, delta: -3000 }, { date: "2026-08-01", price: 20000, mileage: null, year: null, delta: 0 }] }),
  ccVinCount: 24,
  hasCsdd: false,
});

// B: Octavia (izdomāts VIN TMBZZZ5E0EB000000), tikai sludinājuma nobraukums
const rowsB: QuickEvalV4Row[] = [{ id: "checkcar_vin", label: "Arhīvs", country: "", status: "found", summary: "", openUrl: "", mileage: [{ date: "2019-01-01", odometer: "100000" }], media: { photoCount: 10 } }];
const factsB = quickEvalContextFacts({
  rows: rowsB,
  points: buildQuickEvalMileagePoints([{ date: "2026-08-01", odometer: "210000", source: "Sludinājums" }]),
  tirgus: tirgus({ listedForSale: "108", priceHistory: [{ date: "2026-11-01", price: 5500, mileage: null, year: null, delta: -300 }, { date: "2026-08-01", price: 5800, mileage: null, year: null, delta: 0 }] }),
  ccVinCount: null,
  hasCsdd: false,
});

describe("konteksta signāli no ielasītajiem datiem", () => {
  it("avota mītnes valsts nav reģistrācijas valsts; priekšskata arhīvs skaitās", () => {
    const row = (id: string, country: string, summary = ""): QuickEvalV4Row => ({ id, label: id, country, status: "found", summary, openUrl: "", mileage: [] });
    const f = (rows: QuickEvalV4Row[]) => quickEvalContextFacts({ rows, points: [], tirgus: null, ccVinCount: null, hasCsdd: true });
    const a = f([row("nhtsa_vpic", "US"), row("autoistorija_lt", "LT", "12+ ieraksti · nobraukums 7"), row("carfax_eu", "EU")]);
    expect(a.foreignCountries).toEqual([]);
    expect(a.archiveEntries).toBe(7);
    const b = f([row("autodna_precheck", "", "70 ieraksti · vēsture 19 · arhīva foto 13")]);
    expect([b.archivePhotos, b.archiveEntries]).toEqual([13, 19]);
    expect(f([row("autodna_precheck", "", "27 ieraksti · vēsture 0 · arhīva foto 0")]).archivePhotos).toBe(0);
  });
  it("vārds «pārdevējam» bez pārdošanas ilguma neaizstāj obligāto mājienu", () => {
    const t = ensureRequiredSignals("Pārdevējam vērts palūgt servisa dokumentus. Nobraukuma informācija ir nepilnīga.", signalsOf(factsA));
    expect(t).toContain("pārdošanā");
  });

  it("A: ievests, maz rādījumu ar pārtraukumu, arhīvs, ilgi pārdošanā", () => {
    expect(factsA.foreignCountries).toEqual(["EE"]);
    expect(factsA.readings).toBe(2);
    expect(factsA.gapMonths).toBeGreaterThanOrEqual(30);
    expect(factsA.listedDays).toBe(87);
    expect(factsA.priceDropPct).toBe(15);
    expect(factsA.archivePhotos).toBe(24);
    expect(signalsOf(factsA).map((s) => s.id)).toEqual(expect.arrayContaining(["foreign_history", "mileage_sparse", "archive_material", "long_on_sale", "no_lv_registry"]));
  });

  it("B: tikai sludinājuma nobraukums, cenas kritums, arhīvs", () => {
    expect(factsB.listingOnly).toBe(true);
    expect(signalsOf(factsB).map((s) => s.id)).toEqual(expect.arrayContaining(["mileage_sparse", "long_on_sale", "archive_material", "no_lv_registry"]));
    expect(signalsOf(factsB).find((s) => s.id === "mileage_sparse")!.title).toMatch(/sludinājuma/);
  });

  it.each([["A", factsA], ["B", factsB]] as const)("%s: rezerves teksts konkrēts, bez skaitļiem/valstīm/avotiem, cauri aizsargiem", (_n, facts) => {
    const draft = applyQuickEvalOffer(draftCommentBody(signalsOf(facts), undefined, { inspections: _n === "A" }), "audits");
    console.log(`REZERVES ${_n}:\n${draft}\n`);
    expect(draft).not.toContain("zināmi tehniskie riski");
    expect(quickEvalRawCommentIssues(draft.split("\n\n")[0]!)).toEqual([]);
    const body = draft.split("\n\n")[0]!;
    expect(body).not.toMatch(BAD);
    // modeļa nianses - pēdējais teikums
    expect(body.split(/(?<=\.)\s/).length).toBeLessThanOrEqual(4);
    expect(body).toContain("Šim modelim ir zināmas nianses");
    expect(body.indexOf("nianses")).toBeGreaterThan(body.indexOf("Ir agrākas bildes"));
  });

  it("ja nobraukums nesakrīt, «maz rādījumu» to nedublē; iekšējais teksts var saturēt skaitļus, hint nē", () => {
    const pts = buildQuickEvalMileagePoints([{ date: "2021-10-01", odometer: "236800", source: "izsole" }, { date: "2022-09-01", odometer: "184200", source: "sludinājums" }]);
    const s = buildAutoSignals({ drops: detectMileageDrops(pts), ltab: buildQuickEvalLtabView({ mark: null }), flags: [], problems: [], context: factsA });
    expect(s.some((x) => x.id === "mileage_sparse")).toBe(false);
    const hints = signalsForAiPrompt(signalsOf(factsA));
    expect(hints.specific).toHaveLength(3);
    expect(hints.specific.join(" ")).not.toMatch(BAD);
    expect(hints.technical).toBe(true);
  });

  it("strictAutoComment izmet valstis, skaitļus, procentus, krāpšanu, eksportu; labo atstāj", () => {
    const ok = "Publiski pieejamā informācija par nobraukumu ir nepilnīga, tāpēc vērts to salīdzināt dziļākā pārbaudē.";
    for (const bad of [
      "Auto ievests no Igaunijas.",
      "Cena krituši par 15 procentiem.",
      "Auto pārdošanā jau 87 dienas.",
      "Nobraukums pēc korekcijas nesakrīt.",
      "Auto ir eksportēts un izslēgts no reģistra.",
      "Iespējama krāpšana ar odometru.",
      "Auto Vācijā bijis reģistrēts.",
    ]) expect(strictAutoComment(`${ok} ${bad}`)).toBe(ok);
  });

  it("nosaukuma rādīšana: Škoda, Audi S8", () => {
    expect(prettyVehicleTitle("AUDI S8")).toBe("Audi S8");
    expect(prettyVehicleTitle("Skoda Octavia")).toBe("Škoda Octavia");
    expect(prettyVehicleTitle("BMW X5 XDRIVE")).toBe("BMW X5 Xdrive");
    expect(prettyVehicleTitle("VW GOLF GTI")).toBe("VW Golf GTI");
  });
});

describe("obligātie mājieni un versija", () => {
  const ai = "Auto vēsturē ir vietas, kuras vērts pārbaudīt dziļāk, lai pirkums būtu pārdomāts.";
  it("AI teksts bez «ilgi pārdošanā» un «maz rādījumu» mājiena tiek papildināts", () => {
    const out = ensureRequiredSignals(ai, signalsOf(factsB));
    expect(out).toContain("kāpēc auto tik ilgi ir pārdošanā");
    expect(out).toMatch(/nobraukum/);
    expect(out).not.toMatch(BAD);
    // otrā reize neko nepievieno
    expect(ensureRequiredSignals(out, signalsOf(factsB))).toBe(out);
  });
  it("rezerves tekstā abi obligātie ir arī tad, ja citi signāli ir pirmie", () => {
    const sigs = signalsOf(factsA).concat([{ id: "mileage_drop", title: "", text: "", source: "mileage", tag: "", checked: true }, { id: "ltab_claims", title: "", text: "", source: "ltab", tag: "", checked: true }]);
    const body = draftCommentBody(sigs, undefined, { inspections: false });
    expect(body).toContain("nobraukuma attīstību");
    expect(body).toContain("tik ilgi ir pārdošanā");
  });
  it("vecāka automātikas versija nesūtītam, neaiztiktam tekstam -> due; jaunā -> no", () => {
    const lib = buildListingPeekLibrary(null);
    const mk = (v?: number) => quickEvalCommentTask({
      peek: { status: "new", commentSentAt: undefined, commentDraft: undefined, commentDraftAt: undefined } as never,
      doc: { summary: { comment: { text: "Kāds automātisks teksts par auto, kas nav bibliotēkas frāze.", at: "2027-01-01T10:00:00.000Z", source: "ai" }, commentAuto: { at: "2027-01-01T10:00:00.000Z", csdd: true, tries: 1, ...(v ? { v } : {}) } } } as never,
      basics: { state: "ready", hasBasis: true, cards: [{ id: "csdd", facts: [{}] }] } as never,
      library: lib,
      hasAi: false,
      now: Date.parse("2027-01-02T10:00:00Z"),
    });
    expect(mk()).toBe("due");
    expect(mk(QUICK_EVAL_COMMENT_VERSION)).toBe("no");
  });
});
