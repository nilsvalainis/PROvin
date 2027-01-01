import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminQuickEvalMileageChart } from "@/components/admin/AdminQuickEvalMileageChart";
import { LISTING_PEEK_COMMENT_CLOSER, listingPeekPhraseById } from "@/lib/listing-peek-comment-presets";
import {
  QUICK_EVAL_MILEAGE_DROP_KM,
  applyQuickEvalOffer,
  buildAutoSignals,
  buildQuickEvalLtabView,
  buildQuickEvalMileagePoints,
  classifyProblemNode,
  detectMileageDrops,
  draftCommentFromSignals,
  engineCodeFromTexts,
  mergeProblemLines,
  mergeSignals,
  parseProblemsAiPayload,
  parseQuickEvalSummaryState,
  parseSignalsState,
  problemsFromKnowledge,
  problemsMissing,
  problemsNeedAi,
  quickEvalCommentIssues,
  quickEvalForbiddenWords,
  sanitizeQuickEvalClientComment,
  shortenProblemText,
  parseProblemsState,
  problemsTitle,
  listingSpecsFromOptions,
  toDdMmYyyy,
} from "@/lib/quick-eval-summary";

describe("modeļa galvenās problēmas - zināšanu bāze", () => {
  const claims = [
    { aggregate: "CGLC", claim: "CGLC: sadales ķēdes izstiepšanās un augsts eļļas patēriņš pēc 180 000 km.", seenCount: 5 },
    { aggregate: "CGLC", claim: "S-tronic DL501 mehatronikas kļūdas un raustīšanās zemā ātrumā; remonts ~2500 EUR.", seenCount: 3 },
    { aggregate: "CGLC", claim: "Stāvbremzes bloka un ECU savienojumu kļūmes (avots: īpašnieks).", seenCount: 2 },
    { aggregate: "CGLC", claim: "Priekšējās piekares sviru bukses nodilst ātri.", seenCount: 1 },
    { aggregate: "CGLC", claim: "Sadales ķēdes izstiepšanās un augsts eļļas patēriņš pēc 180 000 km.", seenCount: 1 },
  ];

  it("katram apgalvojumam mezgls, īsa rinda, bez EUR un avota piezīmēm, dublikāti izmesti", () => {
    const lines = problemsFromKnowledge(claims);
    expect(lines.map((l) => l.node)).toEqual(["engine", "gearbox", "electronics", "suspension"]);
    expect(lines.every((l) => l.source === "kb")).toBe(true);
    expect(lines.find((l) => l.node === "gearbox")!.text).not.toMatch(/EUR|2500/);
    expect(lines.find((l) => l.node === "electronics")!.text).not.toMatch(/avots/i);
    expect(lines[0]!.text.startsWith("CGLC")).toBe(false);
    expect(lines.every((l) => l.text.length <= 150)).toBe(true);
  });

  it("mezglu klasifikācija", () => {
    expect(classifyProblemNode("DSG sajūga nodilums")).toBe("gearbox");
    expect(classifyProblemNode("Turbīnas gultņi")).toBe("engine");
    expect(classifyProblemNode("Rūsa uz aizmugures arkām")).toBe("body");
    expect(classifyProblemNode("Multimediju bloka kļūmes")).toBe("electronics");
  });

  it("garš teksts tiek saīsināts līdz vienai rindai", () => {
    const t = shortenProblemText(`${"Ļoti gara tehniska frāze par dzinēja kaitēm ".repeat(8)}`);
    expect(t.length).toBeLessThanOrEqual(150);
    expect(t.endsWith("…")).toBe(true);
  });

  it("AI vajag, ja par maz rindu vai nav dzinēja / kārbas; zināšanu bāze uzvar AI", () => {
    const kb = problemsFromKnowledge(claims.slice(0, 1));
    expect(problemsNeedAi(kb)).toBe(true);
    expect(problemsNeedAi(problemsFromKnowledge(claims))).toBe(false);
    const ai = parseProblemsAiPayload(
      JSON.stringify({
        engineCodeGuess: "cglc",
        lines: [
          { node: "engine", text: "AI dzinēja teksts, kuru nevajag, jo zināšanu bāzē jau ir." },
          { node: "gearbox", text: "Kārbas eļļu bieži nemaina, mehatronika jutīga." },
          { node: "body", text: "CARFAX rāda bojājumus aizmugurē." },
        ],
      }),
    )!;
    expect(ai.engineCodeGuess).toBe("CGLC");
    // Avota nosaukums AI rindā -> izmests.
    expect(ai.lines.some((l) => /carfax/i.test(l.text))).toBe(false);
    const merged = mergeProblemLines(kb, ai.lines);
    expect(merged.filter((l) => l.node === "engine")).toHaveLength(1);
    expect(merged.find((l) => l.node === "engine")!.source).toBe("kb");
    expect(merged.find((l) => l.node === "gearbox")!.source).toBe("ai");
  });

  it("trūkst datu: dzinēja kods / modelis", () => {
    expect(problemsMissing({ engineCode: "", makeModel: "Audi A4" })).toEqual(["engine_code"]);
    expect(problemsMissing({ engineCode: "CGLC", makeModel: "" })).toEqual(["model"]);
    expect(problemsMissing({ engineCode: "CGLC", makeModel: "Audi A4" })).toEqual([]);
    expect(engineCodeFromTexts(["Marka Audi", "Dzinēja kods: CGLC, 130 kW"])).toBe("CGLC");
    expect(engineCodeFromTexts(["nekā"])).toBe("");
  });

  it("«Ģenerēt vēlreiz»: saglabātais stāvoklis parsējas atpakaļ (rindas, trūkstošais, kods)", () => {
    const st = parseQuickEvalSummaryState({
      problems: { at: "2026-12-04T09:42:00Z", lines: [{ node: "engine", text: "Ķēde.", source: "ai" }, { node: "x", text: "nē" }], missing: ["engine_code", "zz"], engineCodeGuess: "CGLC" },
      engineCodeManual: "cglc",
      offer: "dealer",
    })!;
    expect(st.problems!.lines).toHaveLength(1);
    expect(st.problems!.missing).toEqual(["engine_code"]);
    expect(st.engineCodeManual).toBe("CGLC");
    expect(st.offer).toBe("dealer");
  });
});

describe("nobraukuma grafiks: kritums un LTAB atzīmes", () => {
  const readings = [
    { date: "2015-03-01", odometer: "62 000", source: "CSDD apskate" },
    { date: "12.04.2018", odometer: "150 400 km", source: "carinfo Zviedrija · car.info" },
    { date: "2021-10", odometer: "236800", source: "autobid izsole" },
    { date: "2022-09-14", odometer: "184 200", source: "listing_history Sludinājums" },
    { date: "2022-09-14", odometer: "184 200", source: "Sludinājums" },
    { date: "2023-05-02", odometer: "195 000", source: "oneauto servisa ieraksts" },
    { date: "", odometer: "1000", source: "bez datuma" },
  ];

  it("punkti: dublikāti apvienoti, tipi pēc avota, hronoloģiski", () => {
    const pts = buildQuickEvalMileagePoints(readings);
    expect(pts).toHaveLength(5);
    expect(pts.map((p) => p.kind)).toEqual(["inspection", "inspection", "auction", "listing", "service"]);
  });

  it(`kritums ≥ ${QUICK_EVAL_MILEAGE_DROP_KM} km tiek atzīmēts, mazāks - nē`, () => {
    const pts = buildQuickEvalMileagePoints(readings);
    const drops = detectMileageDrops(pts);
    expect(drops).toHaveLength(1);
    expect(drops[0]!.from.km).toBe(236800);
    expect(drops[0]!.to.km).toBe(184200);
    // Pēc krituma 195 000 aug no jaunās sērijas - otrs kritums netiek atzīmēts.
    const small = buildQuickEvalMileagePoints([
      { date: "2020-01-01", odometer: "100000", source: "a" },
      { date: "2021-01-01", odometer: "95000", source: "b" },
    ]);
    expect(detectMileageDrops(small)).toHaveLength(0);
    expect(detectMileageDrops(small, 5_000)).toHaveLength(1);
    // 221 359 pret 221 000 nav pretruna, lai kāds slieksnis padots.
    const tiny = buildQuickEvalMileagePoints([
      { date: "2020-01-01", odometer: "221359", source: "a" },
      { date: "2021-01-01", odometer: "221000", source: "b" },
    ]);
    expect(detectMileageDrops(tiny)).toHaveLength(0);
    expect(detectMileageDrops(tiny, 100)).toHaveLength(0);
  });

  it("LTAB: datumi no izziņas un bloka, atzīme bez datumiem", () => {
    const v = buildQuickEvalLtabView({
      mark: "claims",
      rows: [{ csngDate: "30.05.2022" }],
      certificateClaims: [{ date: "14.02.2019", status: "Izmaksāts" }, { date: "30.05.2022", status: "Izmaksāts" }],
    });
    expect(v.claims).toBe(true);
    expect(v.events.map((e) => e.date)).toEqual(["14.02.2019", "30.05.2022"]);
    expect(buildQuickEvalLtabView({ mark: "clean" }).claims).toBe(false);
    expect(buildQuickEvalLtabView({ mark: null }).claims).toBe(null);
    expect(buildQuickEvalLtabView({ mark: "claims" }).claims).toBe(true);
  });

  it("grafiks: kritums ar abiem rādījumiem, negadījums, krāsa tikai zīmēm", () => {
    const pts = buildQuickEvalMileagePoints(readings);
    const drops = detectMileageDrops(pts);
    const ltab = buildQuickEvalLtabView({ mark: "claims", certificateClaims: [{ date: "14.02.2019", status: "Izmaksāts" }] });
    const html = renderToStaticMarkup(createElement(AdminQuickEvalMileageChart, { points: pts, drops, ltab: ltab.events, width: 326 }));
    expect(html.match(/data-testid="mileage-drop"/g)).toHaveLength(1);
    expect(html.match(/data-testid="ltab-marker"/g)).toHaveLength(1);
    const km = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, " ");
    expect(html).toContain(`>${km(drops[0]!.from.km)}</text>`);
    expect(html).toContain(`>${km(drops[0]!.to.km)}</text>`);
    expect(html).not.toMatch(/<text[^>]*(?:fill|style)=/);
  });

  it("grafiks: viens rādījums nav kļūda, bez rādījumiem neko nezīmē", () => {
    const one = buildQuickEvalMileagePoints([{ date: "2024-05-05", odometer: "120000", source: "sludinājums" }]);
    const html = renderToStaticMarkup(createElement(AdminQuickEvalMileageChart, { points: one, drops: [], ltab: [], width: 326 }));
    expect(html.match(/<circle/g)).toHaveLength(1);
    expect(html).not.toContain("NaN");
    expect(renderToStaticMarkup(createElement(AdminQuickEvalMileageChart, { points: [], drops: [], ltab: [] }))).toBe("");
  });
});

describe("signāli: automātiskie + ar roku", () => {
  const pts = buildQuickEvalMileagePoints([
    { date: "2021-10-01", odometer: "236800", source: "izsole" },
    { date: "2022-09-01", odometer: "184200", source: "sludinājums" },
  ]);
  const auto = buildAutoSignals({
    drops: detectMileageDrops(pts),
    ltab: buildQuickEvalLtabView({ mark: "claims", certificateClaims: [{ date: "14.02.2019" }, { date: "30.05.2022" }] }),
    flags: [
      { severity: "yellow", text: "Nobraukums samazinājies starp avotiem" },
      { severity: "info", text: "Vēsture vairākās valstīs: DE, LV" },
      { severity: "info", text: "Kaut kas cits" },
    ],
    problems: [{ node: "gearbox", text: "Mehatronika.", source: "kb" }],
  });

  it("kritums, LTAB, valstis, modeļa problēmas; nobraukuma karogs nedublējas", () => {
    expect(auto.map((a) => a.id)).toEqual(expect.arrayContaining(["mileage_drop", "ltab_claims", "model_problems"]));
    expect(auto.some((a) => a.title.includes("Nobraukums samazinājies"))).toBe(false);
    expect(auto.some((a) => a.title.includes("Kaut kas cits"))).toBe(false);
    expect(auto.find((a) => a.id === "ltab_claims")!.title).toContain("2 negadījumi");
  });

  it("manuālie signāli, labojumi un ķeksīši saglabājas", () => {
    const st = parseSignalsState({
      manual: [{ id: "man_abc_1", title: "Pārdevējs nervozs", text: "zvans", checked: true }, { id: "bad id", title: "x" }],
      overrides: { mileage_drop: { checked: false, title: "Odometrs griezts?" }, "../x": { checked: true } },
    });
    expect(st.manual).toHaveLength(1);
    expect(Object.keys(st.overrides)).toEqual(["mileage_drop"]);
    const merged = mergeSignals(auto, st);
    const drop = merged.find((s) => s.id === "mileage_drop")!;
    expect(drop.checked).toBe(false);
    expect(drop.title).toBe("Odometrs griezts?");
    expect(drop.edited).toBe(true);
    expect(merged.find((s) => s.id === "man_abc_1")).toMatchObject({ source: "manual", checked: true });
    // Info karogs pēc noklusējuma neatzīmēts.
    expect(merged.find((s) => s.tag === "Info")!.checked).toBe(false);
  });
});

describe("klienta komentāra aizsargi", () => {
  it("atrod km, datumus, summas, avotus, verdiktu un aizliegtos vārdus", () => {
    expect(quickEvalCommentIssues("Nobraukums 184 200 km neatbilst.")).toContain("km");
    expect(quickEvalCommentIssues("Negadījums 2019. gadā.")).toContain("date");
    expect(quickEvalCommentIssues("Negadījums 14.02.2019.")).toContain("date");
    expect(quickEvalCommentIssues("Zaudējumi 1200 €.")).toContain("amount");
    expect(quickEvalCommentIssues("Pēc LTAB un AutoDNA datiem.")).toContain("source");
    expect(quickEvalCommentIssues("Iesakām nepirkt šo auto.")).toContain("verdict");
    expect(quickEvalCommentIssues("Mūsu eksperts iesaka padomāt.")).toContain("forbidden_word");
    expect(quickEvalCommentIssues("Nobraukuma vēsturē ir neatbilstības, kuras vērts noskaidrot.")).toEqual([]);
  });

  it("kopīgā vārdnīca: saime, injektori un kaite ir aizliegti arī šeit, ar pašu vārdu", () => {
    const t = "Šai dzinēju saimei var būt sagaidāmas eļļas noplūdes.";
    expect(quickEvalCommentIssues(t)).toEqual(["forbidden_word"]);
    expect(quickEvalForbiddenWords(t)).toEqual(["saime"]);
    expect(quickEvalCommentIssues("Injektori jāpārbauda.")).toContain("forbidden_word");
    expect(sanitizeQuickEvalClientComment(`Vēsturē ir ieraksti. ${t}`)).toBe("Vēsturē ir ieraksti.");
  });

  it("esošās (apstiprinātās) sagataves aizsargs neaizskar", () => {
    const t = `${listingPeekPhraseById("odometer-ncsdd")} ${listingPeekPhraseById("incidents-octa")}\n\n${LISTING_PEEK_COMMENT_CLOSER}`;
    expect(quickEvalCommentIssues(t)).toEqual([]);
    expect(quickEvalCommentIssues(`${t} AutoDNA rāda 12 ierakstus.`)).toContain("source");
  });

  it("AI izejā teikumi ar detaļām tiek izmesti, piedāvājums paliek", () => {
    const raw = `**Nobraukuma vēsturē ir neatbilstības.** 2022. gadā odometrs rādīja 184 200 km. Apdrošināšanas vēsturē ir ieraksti, kas prasa uzmanību. LTAB rāda 2 negadījumus. Mūsu eksperts iesaka nepirkt.\n\n${LISTING_PEEK_COMMENT_CLOSER}`;
    const out = sanitizeQuickEvalClientComment(raw);
    expect(out).toContain("Nobraukuma vēsturē ir neatbilstības.");
    expect(out).toContain("Apdrošināšanas vēsturē ir ieraksti");
    expect(out).toContain(LISTING_PEEK_COMMENT_CLOSER);
    expect(out).not.toMatch(/184|2022|LTAB|eksperts|nepirkt|\*\*/);
    expect(quickEvalCommentIssues(out)).toEqual([]);
  });

  it("piedāvājums: AUDITS pēc noklusējuma, pārslēgšana bez dublikātiem, «bez piedāvājuma»", () => {
    const base = "Nobraukuma vēsturē ir neatbilstības.";
    const a = applyQuickEvalOffer(base, "audits");
    expect(a.endsWith(LISTING_PEEK_COMMENT_CLOSER)).toBe(true);
    const d = applyQuickEvalOffer(a, "dealer");
    expect(d).not.toContain(LISTING_PEEK_COMMENT_CLOSER);
    expect(d).toContain(listingPeekPhraseById("recommendation-dilera-dati"));
    expect(applyQuickEvalOffer(d, "none")).toBe(base);
  });

  it("melnraksts no signāliem lieto esošos šablonus un nesatur detaļas", () => {
    const pts = buildQuickEvalMileagePoints([
      { date: "2021-10-01", odometer: "236800", source: "izsole" },
      { date: "2022-09-01", odometer: "184200", source: "sludinājums" },
    ]);
    const signals = mergeSignals(
      buildAutoSignals({ drops: detectMileageDrops(pts), ltab: buildQuickEvalLtabView({ mark: "claims" }), flags: [], problems: [] }),
      null,
    );
    const draft = draftCommentFromSignals(signals, "audits");
    expect(draft).toContain(listingPeekPhraseById("odometer-kritisks"));
    expect(draft).toContain(listingPeekPhraseById("incidents-pazimes"));
    expect(draft.endsWith(LISTING_PEEK_COMMENT_CLOSER)).toBe(true);
    expect(quickEvalCommentIssues(draft)).toEqual([]);
    expect(draft).not.toMatch(/236|184|2021|2022/);
  });
});

describe("valstis grafikā un identitātes josla", () => {
  it("valstu periodi: fona joslas ar kodu un sākuma gadu", () => {
    const pts = buildQuickEvalMileagePoints([
      { date: "2015-01-01", odometer: "50000", source: "carinfo" },
      { date: "2023-01-01", odometer: "190000", source: "CSDD apskate" },
    ]);
    const countries = [
      { country: "Zviedrija", code: "SE", startMs: Date.UTC(2015, 0, 1), endMs: Date.UTC(2019, 0, 1), yearLabel: "2015-19" },
      { country: "Latvija", code: "LV", startMs: Date.UTC(2020, 0, 1), endMs: Date.UTC(2023, 0, 1), yearLabel: "2020-23" },
    ];
    const html = renderToStaticMarkup(createElement(AdminQuickEvalMileageChart, { points: pts, drops: [], ltab: [], countries, width: 326 }));
    expect(html.match(/data-testid="country-band"/g)).toHaveLength(2);
    expect(html).toContain(">SE 2015<");
    expect(html).toContain(">LV 2020<");
    expect(html).toContain(">2023<");
  });

  it("ss.lv parametri -> kārba / piedziņa; datums -> DD.MM.YYYY", () => {
    expect(
      listingSpecsFromOptions([
        { label: "Ātr.kārba", value: "Automāts 7 ātrumi" },
        { label: "Piedziņa", value: "Priekšējā" },
        { label: "Motors", value: "2.0 dīzelis" },
        { label: "Krāsa", value: "Pelēka" },
      ]),
    ).toEqual({ gearbox: "Automāts 7 ātrumi", drive: "Priekšējā", engine: "2.0 dīzelis" });
    expect(toDdMmYyyy("2021-10-05")).toBe("05.10.2021");
    expect(toDdMmYyyy("")).toBe("");
  });
});

describe("«Nianses»: apskates teikums tikai ar apskašu datiem", () => {
  const sig = [{ id: "model_problems", title: "Modelim zināmas dzinēja problēmas", text: "", source: "problems" as const, tag: "", checked: true }];
  it("bez apskašu datiem teikums «Tehniskās apskates vēsturē ir pazīmes...» izmests", async () => {
    const { draftCommentBody, quickEvalHasInspectionData } = await import("@/lib/quick-eval-summary");
    expect(draftCommentBody(sig)).toContain("Tehniskās apskates vēsturē ir pazīmes");
    const without = draftCommentBody(sig, undefined, { inspections: false });
    expect(without).not.toContain("apskates vēsturē");
    expect(without).toContain("zināmas nianses");
    expect(quickEvalHasInspectionData([{ kind: "listing" }], { technicalInspectionHistory: [] })).toBe(false);
    expect(quickEvalHasInspectionData([{ kind: "inspection" }])).toBe(true);
  });
});

describe("vājo vietu rindas", () => {
  const state = (text: string, extra: object = {}) => parseProblemsState({ at: "2026-12-31T10:00:00Z", missing: [], lines: [{ node: "gearbox", text, source: "ai" }], ...extra })!;
  it.each([["Iespējams: zF 8HP automātam nodilst sajūgi.", "ZF 8HP automātam nodilst sajūgi."], ["Iespējams: mMS ekrāns iestrēgst.", "MMS ekrāns iestrēgst."], ["Iespējams: dSG (DQ250) raustās.", "DSG (DQ250) raustās."], ["iespējams: turbīnas sietiņš.", "Turbīnas sietiņš."], ["ZF kārba raustās.", "ZF kārba raustās."]])("saglabātu rindu salabo: %s", (raw, want) => {
    expect(state(raw).lines[0]!.text).toBe(want);
  });
  it("minējumu pasaka virsrakstā vienreiz", () => {
    expect(problemsTitle(state("ZF kārba raustās."))).toBe("Iespējamās vājās vietas");
    expect(problemsTitle(state("ZF kārba raustās.", { engineCode: "CGLC" }))).toBe("Modeļa vājās vietas");
    expect(problemsTitle(null)).toBe("Modeļa vājās vietas");
  });
});
