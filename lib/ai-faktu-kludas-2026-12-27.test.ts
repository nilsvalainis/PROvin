import { beforeEach, describe, expect, it, vi } from "vitest";

/** 27.12.2026: faktu kļūdas, ko kods pats ielika klienta tekstā. Visi dati izdomāti. */

vi.mock("server-only", () => ({}));

const m = vi.hoisted(() => ({ gen: vi.fn() }));
vi.mock("@/lib/admin-ai", () => ({
  aiGenerateExpertText: m.gen,
  aiGenerateJsonText: vi.fn(),
  aiGenerateTextWithVocabulary: vi.fn(),
  aiGenerateTextWithWebSearch: vi.fn(),
  getAnthropicApiKeyFromEnv: () => "k",
  resolveAiAdminModel: () => "claude-test",
}));
vi.mock("@/lib/admin-ai-polish", () => ({ finalizeGeneratedComment: async (t: string) => t }));
vi.mock("@/lib/admin-ai-historical-context", () => ({ buildHistoricalReportsAiContext: async () => "" }));
vi.mock("@/lib/admin-ai-aggregate-knowledge", () => ({ buildAggregateKnowledgeAiContext: async () => "" }));

import { dealerWorkLooksLikeBodyOrGlassRepair, orderHasDealerBodyOrGlassWork } from "@/lib/admin-ai-dealer-incident-link";
import { adminGenerateExpertText } from "@/lib/admin-ai-dispatch";
import { buildAiCommentGenerationContext, type AiOrderContextInput } from "@/lib/admin-ai-order-context";
import { bgJobView, type BgJob } from "@/lib/admin-bg-jobs-core";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { evaluateExpertCommentQuality } from "@/lib/ai-eval/comment-quality";
import { AI_RAW_CAPTURE_MAX_CHARS, recordAiRawOutput, withAiRawCapture, type AiRawCall } from "@/lib/ai-raw-capture";
import { isCodeProtectedSentence } from "@/lib/code-protected-sentences";
import { buildMileageRateSegments, formatRateSummarySentenceLv } from "@/lib/mileage-rate-segments";
import { postprocessSummaryText } from "@/lib/summary-postprocess";
import { findMissingYearFragment, stripDamageMoneyAmounts } from "@/lib/tech-risk-text-postprocess";
import { mentionsVehicleWrap, mentionsVehicleWrapInOrderFacts } from "@/lib/vehicle-wrap-facts";

describe("1. dīlera virsbūves / stikla remonts - tikai, ja darbs to nosauc", () => {
  it.each([
    "Virsbūves mazgāšana",
    "Virsbūves mazgāšana un eļļas filtra nomaiņa",
    "Virsbūves mazgāšana. Motoreļļas un filtra maiņa",
    "Virsbūves pārbaude",
    "Virsbūves pulēšana un vaskošana",
    "Durvju eņģu un slēdzeņu eļļošana",
    "Durvju eņģu nomaiņa",
    "Durvju apdares paneļa nomaiņa",
    "Stikla pacēlāja remonts",
    "Stikla tīrītāju slotiņu nomaiņa",
    "Vējstikla mazgāšanas šķidruma papildināšana",
    "Virsbūves eļļošana",
    "Karosserie gewaschen",
    "Karosserie abschmieren",
    "Karosserie und Lack prüfen",
    "Lackierung prüfen",
    "Türschloss ersetzt",
    "Scheibenwischerblätter ersetzt",
    "Bremsscheiben ersetzt",
    "Felgen lackiert",
    "Body and paint check",
    "Bodywork inspection",
    "Lubricate door hinges and hood latch",
    "Windscreen washer fluid topped up",
    "Throttle body replaced",
    "Accident check",
    "Bilvask karosseri",
    "Lavage carrosserie",
    "Carrosserie wassen",
    "Мойка кузова",
  ])("nav remonts: %s", (works) => expect(dealerWorkLooksLikeBodyOrGlassRepair(works)).toBe(false));

  it.each([
    "Vējstikla nomaiņa",
    "Vējstikla un blīves nomaiņa",
    "Vējstikls: nomaiņa",
    "Nomainīts: eļļas filtrs, vējstikls",
    "Virsbūves mazgāšana, priekšējā bampera krāsošana",
    "Bampera pārbaude un remonts",
    "Durvju iztaisnošana",
    "Sliekšņa remonts",
    "Avārijas remonts, priekšējais bamperis",
    "Windschutzscheibe ersetzt",
    "Windschutzscheibe Steinschlagreparatur",
    "Stoßstange ersetzt",
    "Kotflügel lackiert",
    "Karosseriearbeiten",
    "Unfallinstandsetzung vorne rechts",
    "Windscreen replaced",
    "Stone chip repair windscreen",
    "Quarter panel replaced",
    "WINDSCREEN (12345678901)",
    "Forrude udskiftet",
    "Voorruit vervangen",
    "Vindruta byte",
    "Remplacement pare-brise",
    "Замена лобового стекла",
  ])("ir remonts: %s", (works) => expect(dealerWorkLooksLikeBodyOrGlassRepair(works)).toBe(true));

  it("mazgāšana dīlera vēsturē nav bojājumu signāls kopsavilkumam", () => {
    const b = createDefaultSourceBlocks();
    b.auto_records.serviceWorks = [{ date: "02.02.2019", odometer: "61000", location: "", works: "Virsbūves mazgāšana" }];
    expect(orderHasDealerBodyOrGlassWork(b)).toBe(false);
  });
});

const input = (over: Partial<AiOrderContextInput> = {}): AiOrderContextInput => ({
  sessionId: "cs_test_x",
  vin: null,
  listingUrl: null,
  customerName: null,
  notes: null,
  sourceBlocks: createDefaultSourceBlocks(),
  ...over,
});
const AI_INSPECTION = "Jāpārbauda dzinēja apakša: tai jābūt sausai, bez eļļas plēves.";
const AI_INVENTED = "Virsbūve ir aplīmēta, tāpēc krāsojumu zem plēves nevar novērtēt.";
const CLEAN = "Automašīnas vēsture ir saskanīga.\n\nAuto reģistrēts 2016. gadā, un nobraukums pieaug bez kritumiem.";

describe("2. aplīmējums - tikai no avotiem vai operatora", () => {
  beforeEach(() => m.gen.mockReset());

  it("eļļas, ūdens un logu plēve nav auto aplīmējums", () => {
    for (const t of ["bez eļļas plēves", "eļļas emulsija vai plēve zem vāciņa", "Uz stikliem ir tonējuma plēve."]) expect(mentionsVehicleWrap(t), t).toBe(false);
    for (const t of ["Auto ir aplīmēts.", "Virsbūve ar tumšu plēvi.", "Motorhaube foliert"]) expect(mentionsVehicleWrap(t), t).toBe(true);
  });

  const run = async (over: Partial<AiOrderContextInput>, operator = "") => {
    const userPrompt = `${operator}${await buildAiCommentGenerationContext(input(over), "summary")}\n\n---\n\nSagatavo gala kopsavilkumu.\nOBLIGĀTI:\n- WRAP_FILM: tikai ja datos jau ir fiksēta aplīmēšana.`;
    m.gen.mockClear();
    m.gen.mockResolvedValue(CLEAN);
    await adminGenerateExpertText({ modelTier: "pro" as never, systemInstruction: "s", userPrompt, qualityField: "summary" });
    return m.gen.mock.calls.map((c) => String(c[0].userPrompt)).filter((p) => p.includes("IR KĻŪDA(-AS)"));
  };

  it("paša AI apskates teksts (eļļas plēve vai izdomāts aplīmējums) nepieprasa plēvi pieminēt", async () => {
    expect(await run({ inspectionPlan: AI_INSPECTION })).toEqual([]);
    expect(await run({ inspectionPlan: AI_INVENTED })).toEqual([]);
  });

  it("sludinājumā fiksēts aplīmējums nonāk kontekstā ar avota teikumu un ir jāpiemin", async () => {
    const sourceBlocks = createDefaultSourceBlocks();
    sourceBlocks.listing_analysis.listingPasteRaw = "Labs auto. Virsbūve aplīmēta ar melnu plēvi. Jaunas riepas.";
    const retry = await run({ sourceBlocks });
    expect(retry).toHaveLength(1);
    expect(retry[0]).toContain("kopsavilkumā tas jāpiemin");
    expect(retry[0]).toContain("Virsbūve aplīmēta ar melnu plēvi.");
  });

  it("operatora piezīme prasa pieminēt; «nav aplīmēts» - ne", async () => {
    expect(await run({}, "=== OPERATORA KOMANDAS ===\nAuto ir aplīmēts.\n=== BEIGAS OPERATORA KOMANDĀM ===\n\n")).toHaveLength(1);
    expect(await run({}, "=== OPERATORA KOMANDAS ===\nAuto nav aplīmēts.\n=== BEIGAS OPERATORA KOMANDĀM ===\n\n")).toEqual([]);
  });

  it("vecais AI melnraksts un riska karte nav pierādījums", () => {
    expect(mentionsVehicleWrapInOrderFacts(`=== Esošais melnraksts (x) ===\n${AI_INVENTED}\n=== BEIGAS ESOŠAJAM MELNRAKSTAM ===\n\n### CSDD\nAuto.`)).toBe(false);
    expect(mentionsVehicleWrapInOrderFacts(`RISKA KARTE (JSON, raksti TIKAI no šīs kartes):\n{"x":"auto ir aplīmēts"}\n\n### CSDD\nAuto.`)).toBe(false);
  });
});

const readings = (...rows: [string, number][]) => rows.map(([date, km]) => ({ date, km }));
const FIRST = { firstRegDate: "01.03.2016" };

describe("3. tempa teikums neslēpj lēcienu", () => {
  it("29 000 / 52 000 / 21 000 km gadā - visi trīs periodi, ne «līdzīga»", () => {
    const s = formatRateSummarySentenceLv(
      buildMileageRateSegments(readings(["01.03.2018", 58_000], ["01.03.2020", 162_000], ["01.03.2021", 183_000], ["01.03.2022", 204_000]), FIRST),
    );
    expect(s).toBe(
      "Līdz 2018. gadam ap 29 000 km gadā, no 2018. līdz 2020. gadam ap 52 000 km gadā, pēc tam ap 21 000 km gadā - intensitāte mainījusies.",
    );
    expect(isCodeProtectedSentence(s)).toBe(true);
    // Atkārtots skaitlis citā teikumā nedrīkst izgriezt kādu no periodiem.
    const out = postprocessSummaryText(`Secinājums.\n\nAuto reģistrēts 2016. gadā, vēlāk nobraukti 52 000 km. ${s}`, { variant: "B2B", rateSentence: s });
    expect(out).toContain(s);
  });

  it("lēciens ikgadējos rādījumos viena posma iekšpusē", () => {
    const r = buildMileageRateSegments(readings(["01.03.2018", 58_000], ["01.03.2019", 110_000], ["01.03.2020", 131_000], ["01.03.2021", 152_000]), FIRST);
    expect(formatRateSummarySentenceLv(r)).toContain("no 2018. līdz 2019. gadam ap 52 000 km gadā");
  });

  it("vairāk nekā trīs periodi - teikuma nav", () => {
    const r = buildMileageRateSegments(
      readings(["01.03.2018", 20_000], ["01.03.2019", 60_000], ["01.03.2020", 70_000], ["01.03.2021", 120_000], ["01.03.2022", 130_000]),
      FIRST,
    );
    expect(formatRateSummarySentenceLv(r)).toBe("");
  });

  it("4 mēnešu posmu gada tempā nepārrēķina, tā km nepazūd un «līdzīga» neraksta", () => {
    const r = buildMileageRateSegments(readings(["01.03.2018", 40_000], ["01.07.2018", 60_000], ["01.03.2020", 92_000], ["01.03.2021", 112_000]), FIRST);
    const s = formatRateSummarySentenceLv(r);
    expect(s).not.toMatch(/60 000|līdzīga/);
    expect(s).toBe("Līdz 2018. gadam ap 26 000 km gadā, pēc tam ap 19 000 km gadā vidēji.");
  });

  it("vienmērīgs un mazs nobraukums paliek «līdzīga»", () => {
    const even = buildMileageRateSegments(readings(["01.03.2018", 40_000], ["01.03.2019", 59_000], ["01.03.2020", 80_000]), FIRST);
    expect(formatRateSummarySentenceLv(even)).toMatch(/intensitāte visā periodā līdzīga\.$/);
  });
});

describe("4. gadskaitlis nav summa", () => {
  it("«ar zaudējumu summu 2017. gada decembrī» nepazaudē gadu", () => {
    const t = "Datos ir divi bojājumu ieraksti ar zaudējumu summu 2017. gada decembrī.";
    expect(stripDamageMoneyAmounts(t)).toBe(t);
    for (const s of ["Zaudējumi 2016. un 2017. gadā.", "Izmaksas 2016.-2018. gadā nav zināmas.", "Viens no tām 2019. gadā."]) expect(stripDamageMoneyAmounts(s)).toBe(s);
  });

  it("īstas summas joprojām ārā", () => {
    expect(stripDamageMoneyAmounts("Ieraksts ar zaudējumu summu 2500 fiksēts 2014. gadā.")).toBe("Ieraksts fiksēts 2014. gadā.");
    expect(stripDamageMoneyAmounts("Ieraksts ar zaudējumu summu 2000 € fiksēts 2014. gadā.")).toBe("Ieraksts fiksēts 2014. gadā.");
  });

  it("sargs: pazudis gads tiek atzīmēts kvalitātes pārbaudē un pirms PDF", () => {
    const bad = "Datos ir divi bojājumu ieraksti. gada decembrī fiksēts otrais.";
    expect(findMissingYearFragment(bad)).toBe("gada decembrī fiksēts otrais");
    expect(evaluateExpertCommentQuality(bad, { field: "generic" }).map((i) => i.code)).toContain("missing_year");
    for (const ok of ["Ieraksti ir divi. 2017. gada decembrī fiksēts viens.", "Reģistrēts 2017 . gada maijā.", "Kopš 2016. gada viss kārtībā. Gada nobraukums ir mazs."])
      expect(findMissingYearFragment(ok), ok).toBeNull();
  });
});

describe("5. neapstrādātais modeļa teksts darba datos", () => {
  it("saglabā ar apjoma griestiem, bez dublikātiem; ārpus darba neko nedara", async () => {
    recordAiRawOutput("m0", "ārpus darba");
    const calls: AiRawCall[] = [];
    await withAiRawCapture(calls, async () => {
      recordAiRawOutput("m1", "Pirmais teksts");
      recordAiRawOutput("m2", "Pirmais teksts");
      recordAiRawOutput("m2", "x".repeat(AI_RAW_CAPTURE_MAX_CHARS));
      recordAiRawOutput("m3", "vairs neietilpst");
    });
    expect(calls.map((c) => c.model)).toEqual(["m1", "m2"]);
    expect(calls[1]!.truncated).toBe(true);
    expect(calls.reduce((n, c) => n + c.text.length, 0)).toBe(AI_RAW_CAPTURE_MAX_CHARS);
  });

  it("darbu saraksta skatā (aptauja) neapstrādātā teksta nav", () => {
    const job = { id: "jabcdef", result: { title: "Gatavs", text: "Teksts", aiTrace: { promptVersion: "x", raw: [{ model: "m", text: "raw" }] } } };
    expect(bgJobView(job as unknown as BgJob).result).toEqual({ title: "Gatavs", text: "Teksts" });
  });
});

