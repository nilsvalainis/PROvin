import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const calls: Array<{ fn: string; tier: unknown; prompt: string }> = [];
const MAP_JSON = JSON.stringify({
  identification: {
    platform: { value: "F11", confidence: "A", evidence: "VIN", candidates: [] },
    engine: { value: "N57D30", confidence: "A", evidence: "VIN", candidates: [] },
    gearbox: { value: "ZF 8HP", confidence: "B", evidence: "gads", candidates: [] },
  },
  risks: [
    {
      component: "klaņu gultņi",
      failure_mode: "noberze",
      typical_km_range: [200000, 300000],
      this_car_position: "iekšā",
      already_done_evidence: null,
      probability: "medium",
      impact: "high",
      priority: 1,
      applies_to_this_car: true,
      confidence: "high",
      sources: [{ type: "kb", ref: "KB:N57D30", accessed: "2026-10-17" }],
      cost_band_eur: null,
      inspection_hint: "eļļas spiediens",
    },
  ],
  damage_interpretation: [],
  recalls: [{ id_or_title: "nav atrasts", source: "KBA", status_known: false }],
  strengths: [],
  unknowns: [],
});

const state: { engine: string; timing: unknown; knownIssues: boolean; textOut: string } = {
  engine: "",
  timing: null,
  knownIssues: false,
  textOut: "",
};
const DEFAULT_TEXT =
  "Tehnisko risku analīze\nKlaņu gultņi\nN57D30 šajā nobraukumā ieteicams pārbaudīt eļļas spiedienu un klausīties dzinēju.";

vi.mock("@/lib/admin-ai-engine-identification", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/admin-ai-engine-identification")>();
  return {
    ...real,
    identifyEngineGearboxPlatform: (input: Parameters<typeof real.identifyEngineGearboxPlatform>[0]) => {
      const id = real.identifyEngineGearboxPlatform(input);
      return state.engine ? { ...id, engine: { value: state.engine, confidence: "A" as const, evidence: "VIN", candidates: [] } } : id;
    },
  };
});

vi.mock("@/lib/timing-drive-cache-store", () => ({
  resolveTimingDriveForOrder: vi.fn(async () => state.timing),
}));

vi.mock("@/lib/admin-ai-dispatch", () => ({
  adminGenerateRawTextWithWebSearch: vi.fn(async (o: { modelTier: unknown; userPrompt: string; systemInstruction: string }) => {
    if (o.systemInstruction.includes("second, independent reviewer")) {
      calls.push({ fn: "verify", tier: o.modelTier, prompt: o.userPrompt });
      return JSON.stringify({
        items: [
          { index: 0, confirmed: true, source: "https://a.example" },
          { index: 1, confirmed: false, source: "" },
        ],
      });
    }
    calls.push({ fn: "map", tier: o.modelTier, prompt: o.userPrompt });
    if (!state.knownIssues) return MAP_JSON;
    return JSON.stringify({
      ...JSON.parse(MAP_JSON),
      code_known_issues: [
        { code: "N57D30", component_lv: "kloķvārpstas skriemelis", issue: "vibrāciju slāpētāja atdalīšanās", confidence: "high", sources: [] },
        { code: "N57D30", component_lv: "turbokompresors", issue: "citas paaudzes kaite", confidence: "low", sources: [] },
      ],
    });
  }),
  adminGenerateTextWithWebSearch: vi.fn(async (o: { modelTier: unknown; userPrompt: string }) => {
    calls.push({ fn: "v1", tier: o.modelTier, prompt: o.userPrompt });
    return "V1";
  }),
  adminGenerateExpertText: vi.fn(async (o: { modelTier: unknown; userPrompt: string; systemInstruction: string }) => {
    const qa = o.userPrompt.startsWith("RISKA KARTE:");
    calls.push({ fn: qa ? "qa" : "text", tier: o.modelTier, prompt: o.userPrompt });
    return qa
      ? JSON.stringify({ flagged: [], rewritten_text: "" })
      : state.textOut || DEFAULT_TEXT;
  }),
}));

vi.mock("@/lib/admin-ai-order-context", () => ({
  buildFullAiOrderContextText: vi.fn(async () => "PILNS KONTEKSTS ".repeat(50)),
  buildAiCommentGenerationContext: vi.fn(async () => "PILNS KONTEKSTS ".repeat(50)),
}));

async function run(modelTier: string, operatorNotes = "") {
  const { generateTechnicalRiskAnalysisWithAi } = await import("@/lib/admin-ai-technical-risks");
  return generateTechnicalRiskAnalysisWithAi({
    sessionId: "t",
    vin: "WBAMX31010C590024",
    listingUrl: null,
    customerName: null,
    notes: null,
    sourceBlocks: {} as never,
    modelTier: modelTier as never,
    operatorNotes,
  } as never);
}

describe("tech risk v2: Gemini-only pipeline", () => {
  beforeEach(() => {
    calls.length = 0;
    process.env.TECH_RISK_V2 = "1";
    state.engine = "";
    state.timing = null;
    state.knownIssues = false;
    state.textOut = "";
  });
  afterEach(() => {
    delete process.env.TECH_RISK_V2;
  });

  it("Smart (noklusējums): karte + QA Gemini 2.5 Pro, teksts Flash; bez Claude (Nils 17.12, A)", async () => {
    const r = await run("gemini-flash");
    expect(r.technicalRiskMap?.risks.length).toBe(1);
    expect(r.text).not.toMatch(/^Tehnisko risku analīze/m);
    expect(r.text).toMatch(/^Klaņu gultņi/m);
    expect(calls.map((c) => c.fn)).toEqual(["map", "text", "qa"]);
    expect(calls.map((c) => c.tier)).toEqual(["gemini", "gemini-flash", "gemini"]);
  });

  it("text step gets map + source facts, not the full order context", async () => {
    await run("gemini");
    const text = calls.find((c) => c.fn === "text");
    expect(text?.prompt).toContain("RISKA KARTE");
    expect(text?.prompt).not.toContain("PILNS KONTEKSTS");
    expect(calls.find((c) => c.fn === "map")?.prompt).toContain("PILNS KONTEKSTS");
  });

  it("PRO / Claude izvēle: karte ar Claude, teksts un QA Gemini (poga reāli strādā)", async () => {
    await run("pro");
    expect(calls.map((c) => c.fn)).toEqual(["map", "text", "qa"]);
    expect(calls.map((c) => c.tier)).toEqual(["pro", "gemini-flash", "gemini"]);
  });

  it("PRO + `Claude: …` - tas pats viens Claude kartes izsaukums ar fokusu", async () => {
    await run("flash", "Claude: klaņu gultņi");
    const claude = calls.filter((c) => c.tier === "flash");
    expect(claude).toHaveLength(1);
    expect(claude[0]?.fn).toBe("map");
    expect(claude[0]?.prompt).toContain("padziļināti šie agregāti: klaņu gultņi");
  });

  it("sadales piedziņa no tabulas: bloks kartē, tekstā un QA; pretrunīgais teikums izmests", async () => {
    state.engine = "CGGA";
    const { lookupTimingDrive } = await import("@/lib/unit-facts/timing-drive");
    state.timing = lookupTimingDrive("CGGA");
    state.textOut = "Sadales ķēde\nCGGA sadales ķēdes izstiepšanās ir šim dzinējam raksturīga.\n\nKlaņu gultņi\nGultņu nodilums šajā nobraukumā ir iespējams.";
    const r = await run("gemini-flash");
    for (const fn of ["map", "text", "qa"]) {
      expect(calls.find((c) => c.fn === fn)?.prompt, fn).toContain("SADALES PIEDZIŅA (CGGA, pārbaudīta tabula");
    }
    // lint -> pārģenerēšana ar sargu kļūdu; gala sargs izmet ķēdes teikumu
    expect(calls.filter((c) => c.fn === "text").length).toBe(2);
    expect(calls.filter((c) => c.fn === "text")[1]?.prompt).toContain("bija «ķēde»");
    expect(r.text).not.toMatch(/ķēd/);
    expect(r.text).toContain("Gultņu nodilums");
    expect(r.technicalRiskMap?.timing_drive).toMatchObject({ code: "CGGA", drive: "belt", status: "verified" });
  });

  it("kods nav tabulā un modeļi nesakrīt: tekstā ķēdi/siksnu nenosauc, operatoram ETKA karogs", async () => {
    state.engine = "ABCD";
    state.timing = { code: "ABCD", drive: null, status: "mismatch", origin: "cache", sources: [] };
    state.textOut = "Zobsiksna\nZobsiksnas maiņa šim dzinējam ir paredzēta.\n\nKlaņu gultņi\nGultņu nodilums ir iespējams.";
    const r = await run("gemini-flash");
    expect(calls.find((c) => c.fn === "text")?.prompt).toContain("NAV PĀRBAUDĪTA");
    expect(r.text).not.toMatch(/siksn/);
    expect(r.operatorFlags?.some((f) => f.includes("Pārbaudīt ETKA"))).toBe(true);
  });

  it("code_known_issues: otrs modelis (Claude Sonnet) verificē; trūkstošā apstiprinātā -> pārģenerēšana; noraidītā -> karogs", async () => {
    state.knownIssues = true;
    const r = await run("gemini-flash");
    const verify = calls.find((c) => c.fn === "verify");
    expect(verify?.tier).toBe("flash");
    expect(r.technicalRiskMap?.code_known_issues?.map((i) => i.verification)).toEqual(["confirmed", "rejected"]);
    const texts = calls.filter((c) => c.fn === "text");
    expect(texts).toHaveLength(2);
    expect(texts[1]?.prompt).toContain("TRŪKST ŠĪ KODA TIPISKĀS PROBLĒMAS");
    expect(r.operatorFlags?.some((f) => f.includes("NEapstiprināja"))).toBe(true);
    expect(r.operatorFlags?.some((f) => f.includes("trūkst šī koda tipiskās problēmas «kloķvārpstas skriemelis»"))).toBe(true);
  });

  it("B2B: trūkstošā koda kaite pārģenerēšanu neizraisa", async () => {
    state.knownIssues = true;
    const { generateTechnicalRiskAnalysisWithAi } = await import("@/lib/admin-ai-technical-risks");
    await generateTechnicalRiskAnalysisWithAi({
      sessionId: "t",
      vin: "WBAMX31010C590024",
      listingUrl: null,
      customerName: null,
      notes: "B2B dealer partner_id=x",
      sourceBlocks: {} as never,
      modelTier: "gemini-flash" as never,
    } as never);
    expect(calls.filter((c) => c.fn === "text")).toHaveLength(1);
  });

  it("AVOTU FAKTI un dīlera brīfs tekstā ir latviski, EN darbus nekopē", async () => {
    const { createDefaultSourceBlocks, emptyAutoRecordsBlock } = await import("@/lib/admin-source-blocks");
    const { emptyOneautoIngest } = await import("@/lib/oneauto-to-auto-records");
    const { generateTechnicalRiskAnalysisWithAi } = await import("@/lib/admin-ai-technical-risks");
    const blocks = createDefaultSourceBlocks();
    blocks.auto_records = emptyAutoRecordsBlock();
    blocks.auto_records.serviceWorks = [
      { date: "01.06.2023", odometer: "88000", location: "Volvo", works: "Pneimatiskā atspere aizmugurē" },
    ];
    blocks.auto_records.oneautoIngest = {
      ...emptyOneautoIngest(),
      serviceTimelineOriginal: [
        { date: "01.06.2023", odometer: "88000", place: "Volvo", works: "Pneumatic spring, rear" },
      ],
    };
    blocks.auto_records.comments = "Serviss: Pneumatic spring, rear";
    await generateTechnicalRiskAnalysisWithAi({
      sessionId: "t",
      vin: "YV1TEST",
      listingUrl: null,
      customerName: null,
      notes: null,
      sourceBlocks: blocks,
      modelTier: "gemini" as never,
    } as never);
    const text = calls.find((c) => c.fn === "text")?.prompt ?? "";
    expect(text).toContain("AVOTU FAKTI");
    expect(text).toContain("Pneimatiskā atspere aizmugurē");
    expect(text).not.toMatch(/Pneumatic spring, rear/i);
    expect(calls.find((c) => c.fn === "map")?.prompt ?? "").not.toMatch(/Pneumatic spring, rear/i);
  });
});
