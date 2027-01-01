/**
 * 04.12 (Nils: «kāpēc FLASH MAX komentāru autors neredz jaunos principus pirmajā solī?»):
 * eļļas komentāra autors, kanoniskā faktu lapa (FLASH MAX gala pārbaude, «Pārbaude» / «Fakti», AI labojums)
 * un PDF tabula lieto VIENU eļļas faktu lapu. Viltoti VIN (repo publisks).
 */
import { describe, expect, it, vi } from "vitest";

const searched: string[] = [];
const captured: { system: string; user: string }[] = [];
vi.mock("@/lib/admin-ai-dispatch", async (orig) => ({
  ...(await orig<object>()),
  adminGenerateRawTextWithWebSearch: async (o: { userPrompt: string }) => {
    searched.push(o.userPrompt);
    return "{}";
  },
  adminGenerateExpertText: async (o: { systemInstruction: string; userPrompt: string }) => {
    captured.push({ system: o.systemInstruction, user: o.userPrompt });
    return "Ražotāja intervāls: 15 000 km / 12 mēn.";
  },
}));
vi.mock("@/lib/admin-ai-historical-context", async (orig) => ({
  ...(await orig<object>()),
  buildHistoricalReportsAiContext: async () => "",
}));
vi.mock("@/lib/admin-ai-aggregate-knowledge", async (orig) => ({
  ...(await orig<object>()),
  buildAggregateKnowledgeAiContext: async () => "",
}));

import { emptyAutoRecordsBlock, mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { generateSourceCommentWithAi } from "@/lib/admin-ai-source-comment";
import { buildCanonicalFacts } from "@/lib/canonical-facts-sheet";
import { checkCommentContradictions, isSingleRecordScopedSentence } from "@/lib/comment-contradiction-check";
import { buildEngineOilFactsLines, OIL_FACTS_SHEET_TITLE } from "@/lib/engine-oil-prompt-list";
import { checkAiCommentFacts, derivableKmDifferences } from "@/lib/unit-facts/check";

const OLD_WRONG_OIL_TEXT =
  "Ražotāja intervāls: nav droši zināms. Oficiālā dīlera pieejamajos datos nav fiksēta neviena konkrēta dzinēja eļļas maiņa, jo servisa vēsturē ieraksti reģistrēti tikai ar vispārīgu apzīmējumu „Mazā apkope”.";

/** Nila 04.12 gadījums: Toyota dīzelis, 4× «Mazā apkope» + 1 «Remonts». */
function toyotaBlocks(oilNotes = "", proven = false): WorkspaceSourceBlocks {
  const b = emptyAutoRecordsBlock();
  b.outvinReport = {
    ...(b.outvinReport as object),
    vehicleInfo: { vinCode: "SB1TEST0000000001", model: "Toyota Avensis", fuel: "Diesel", engineCode: "2AD-FTV" },
  } as never;
  b.serviceWorks = [
    { date: "04.09.2025", odometer: "103435", location: "Toyota", works: "Mazā apkope" },
    { date: "07.08.2019", odometer: "62570", location: "Toyota", works: "Remonts" },
    { date: "04.04.2018", odometer: "51199", location: "Toyota", works: "Mazā apkope" },
    { date: "10.03.2017", odometer: "38217", location: "Toyota", works: "Mazā apkope" },
    { date: "23.02.2016", odometer: "24136", location: "Toyota", works: "Mazā apkope" },
  ];
  b.oilChangeIntervalNotes = oilNotes;
  if (proven) b.oilIntervalChart = { rows: [], oemKm: 15_000, oemMonths: 12, highlightOverOem: true, useSavedRows: false };
  return mergeSourceBlocksWithDefaults({ auto_records: b } as never);
}

/** Eļļas faktu bloks no teksta (bez «līdz šodienai», kas atkarīgs no pulksteņa). */
function oilBlock(text: string): string {
  const i = text.indexOf(OIL_FACTS_SHEET_TITLE);
  if (i < 0) return "";
  const rest = text.slice(i);
  const end = rest.search(/\n(?:===|\n)/);
  return (end > 0 ? rest.slice(0, end) : rest).replace(/; līdz šodienai pagājuši \d+ mēn\./, "");
}

/** 29.12: eļļas komentāru raksta koda šablons; AI ceļš paliek operatora norādēm (un ar roku labotam tekstam). */
async function authorPrompt(sb: WorkspaceSourceBlocks, isolate: boolean): Promise<string> {
  captured.length = 0;
  await generateSourceCommentWithAi({
    sessionId: "test",
    blockKey: "auto_records",
    targetField: "oilChangeIntervalNotes",
    sourceBlocks: sb,
    isolateDealerComments: isolate,
    operatorNotes: "Uzsver pēdējo maiņu.",
  });
  return captured[0]!.user;
}

describe("eļļas faktu lapa - viens avots autoram un faktu pārbaudei", { timeout: 60_000 }, () => {
  it("Toyota «Mazā apkope»: 4 maiņas «pēc ražotāja apkopes programmas», intervāli", () => {
    const lines = buildEngineOilFactsLines(toyotaBlocks())!.join("\n");
    expect(lines).toContain("Skaits: 4");
    expect(lines.match(/pēc ražotāja apkopes programmas \(ražotāja plānotā/g)).toHaveLength(4);
    expect(lines).toContain("intervāls kopš E1: 14 081 km");
    expect(lines).toContain("visi intervāli: 14 081 km, 12 982 km, 52 236 km");
    expect(lines).not.toContain("07.08.2019, 62 570 km - eļļas");
  });

  it.each([false, true])("autora prompts (izolēts=%s) satur TO PAŠU eļļas bloku kā faktu lapa", async (isolate) => {
    const sb = toyotaBlocks("Ražotāja intervāls: 15 000 km / 12 mēn. (2AD-FTV).", true);
    const author = oilBlock(await authorPrompt(sb, isolate));
    const reviewer = oilBlock(buildCanonicalFacts({ sourceBlocks: sb }).sheet);
    expect(author).not.toBe("");
    expect(author).toBe(reviewer);
    expect(author).toContain("Skaits: 4");
    expect(author).toContain("Ražotāja intervāls: 15 000 km / 12 mēn.");
    expect((author.match(/^E\d+:/gm) ?? []).length).toBe(4);
  });

  it("autors neredz savu veco kļūdaino eļļas tekstu; Toyota bez pierādījuma - ražotāja skaitļa nav", async () => {
    const sb = toyotaBlocks(OLD_WRONG_OIL_TEXT);
    const user = await authorPrompt(sb, false);
    expect(user).not.toContain("nav fiksēta neviena konkrēta dzinēja eļļas maiņa");
    expect(oilBlock(user)).not.toMatch(/15\s?000 km/);
    expect(user).toContain("NEMIN VISPĀR");
    expect(oilBlock(user)).toBe(oilBlock(buildCanonicalFacts({ sourceBlocks: sb }).sheet));
  });

  it("29.12: bez operatora norādēm tekstu veido kods - AI netiek saukts; ar roku labotu tekstu šablons nepārraksta", async () => {
    captured.length = 0;
    const base = { sessionId: "test", blockKey: "auto_records", targetField: "oilChangeIntervalNotes", sourceBlocks: toyotaBlocks("", true) } as const;
    const text = await generateSourceCommentWithAi(base);
    expect(captured).toHaveLength(0);
    expect(text).toContain("Ražotāja intervāls: 15 000 km / 12 mēn. (2AD-FTV)");
    expect(text).toContain("Mums pieejamajos dīlera datos skaidri norādītas četras dzinēja eļļas maiņas");
    expect(text.match(/Tas nenozīmē, ka eļļas maiņa nav veikta/g)).toHaveLength(1);
    // FLASH MAX pār koda tekstu: tas pats teksts, bez AI; pār Nila labotu - slīpē AI ar viņa tekstu kā bāzi.
    expect(await generateSourceCommentWithAi({ ...base, manualBasePlain: text, operatorNotes: "auto" })).toBe(text);
    expect(captured).toHaveLength(0);
    await generateSourceCommentWithAi({ ...base, manualBasePlain: "Nila teksts par eļļu.", operatorNotes: "auto" });
    expect(captured).toHaveLength(1);
  });

  it("LAW 01.01.2027: bez pierādījuma skaitli nemeklē; šablons un AI slīpējums ražotāja intervālu nenosauc", async () => {
    captured.length = 0;
    searched.length = 0;
    const base = { sessionId: "test", blockKey: "auto_records", targetField: "oilChangeIntervalNotes", sourceBlocks: toyotaBlocks() } as const;
    const text = await generateSourceCommentWithAi(base);
    expect(text).toContain("norādītas četras dzinēja eļļas maiņas");
    expect(text).not.toMatch(/ražotāja (?:noteikt|interv)|pārsniedz|iekļaujas/iu);
    // AI (viltots) atbild ar izdomātu skaitli - kods to izņem.
    const polished = await generateSourceCommentWithAi({ ...base, manualBasePlain: "Nila teksts par eļļu.", operatorNotes: "auto" });
    expect(captured).toHaveLength(1);
    expect(polished).not.toContain("15 000 km");
    expect(searched).toHaveLength(0);
  });

  it("sistēmas prompts: plānotā apkope ir izņēmums no «kategorijas nosaukums nav darbs»", async () => {
    captured.length = 0;
    await authorPrompt(toyotaBlocks(), true);
    expect(captured[0]!.system).toContain("IS an engine oil + filter change");
  });
});

describe("faktu pārbaude - konteksts, aprēķini, īstas kļūdas", () => {
  const sb = toyotaBlocks("Ražotāja intervāls: 15 000 km / 12 mēn.", true);
  const facts = buildCanonicalFacts({ sourceBlocks: sb });

  it("teikums par vienu ierakstu nav visu maiņu noliegums", () => {
    const s =
      "Šajā laika posmā 07.08.2019 ar nobraukumu 62 570 km fiksēts remonta ieraksts bez norādes par eļļas maiņu, kam seko 73 mēnešu periods bez ierakstiem.";
    expect(isSingleRecordScopedSentence(s, ["04.09.2025", "04.04.2018"])).toBe(true);
    const flags = checkCommentContradictions({ text: s, field: "auto_records", facts, sourceBlocks: sb });
    expect(flags.filter((f) => f.kind === "negated_fact")).toEqual([]);
  });

  it("īsta kļūda: «nav nevienas eļļas maiņas», kad ir 4 -> Kļūda", () => {
    const s = "Oficiālā dīlera datos nav fiksēta neviena dzinēja eļļas maiņa.";
    const flags = checkCommentContradictions({ text: s, field: "auto_records", facts, sourceBlocks: sb });
    const bad = flags.find((f) => f.kind === "negated_fact");
    expect(bad?.level).toBe("E");
    expect(bad?.message).toContain("4");
  });

  it("ražotāja intervāls un aprēķinātie intervāli no faktu lapas nav «vajag avotu»", () => {
    const text =
      "Ražotāja intervāls: 15 000 km / 12 mēn. Intervāli starp tām ir no 12 982 km līdz 52 236 km. Pirmie divi intervāli (14 081 km un 12 982 km) iekļaujas ražotāja intervālā.";
    const res = checkAiCommentFacts({ text, contextText: facts.sheet, field: "auto_records" });
    expect(res.flags.filter((f) => f.id === "unsourced_interval")).toEqual([]);
  });

  it("nepareizs intervāla km joprojām tiek atzīmēts, ziņa bez garās defises", () => {
    const text = "Intervāli starp tām ir no 12 982 km līdz 61 777 km.";
    const res = checkAiCommentFacts({ text, contextText: facts.sheet, field: "auto_records" });
    const flag = res.flags.find((f) => f.id === "unsourced_interval");
    expect(flag?.message).toContain("61");
    expect(flag?.message).not.toMatch(/[—–]/);
  });

  it("aprēķināmas starpības", () => {
    const d = derivableKmDifferences(new Set([24_136, 38_217, 51_199]));
    expect(d.has(14_081)).toBe(true);
    expect(d.has(12_982)).toBe(true);
    expect(d.has(27_063)).toBe(true);
  });
});
