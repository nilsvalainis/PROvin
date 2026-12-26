/**
 * Nakts darbs 2 (Nils 25.12: «kaite, tunelis … ir saknē jāizskauž»): AI norādījumos pašos nav vārdnīcas «slikto» vārdu.
 * Pārbauda GALĪGO salikto tekstu, ko saņem modelis (sistēmas + lietotāja prompts ar kontekstu), ne tikai failus.
 * Vienīgā vieta, kur vārdi drīkst būt - aizlieguma saraksts (`buildClientWordingPromptRules`).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Call = { systemInstruction?: string; userPrompt: string };
const calls: Call[] = [];

vi.mock("@/lib/admin-ai-dispatch", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/admin-ai-dispatch")>();
  const capture = vi.fn(async (o: Call) => {
    calls.push(o);
    return "Nobraukums\nNobraukums pieaug vienmērīgi.";
  });
  return {
    ...real,
    adminGenerateExpertText: capture,
    adminGenerateTextWithVocabulary: capture,
    adminGenerateTextWithWebSearch: capture,
    adminGenerateRawTextWithWebSearch: capture,
    adminGenerateJsonText: capture,
  };
});

import { golfBlocks, golfFixture } from "@/lib/ai-eval/golf-gte-fixture";
import { AI_CRITIC_SYSTEM } from "@/lib/ai-critic";
import * as prompts from "@/lib/admin-ai-prompts";
import * as techRiskV2 from "@/lib/admin-ai-tech-risk-v2-prompts";
import { PROVIN_STYLE_CORPUS_SAMPLES } from "@/lib/admin-ai-style-corpus-data";
import { SOURCE_BLOCK_LABELS } from "@/lib/admin-source-blocks";
import { FACT_CHECK_AI_FIX_SYSTEM } from "@/lib/fact-check-ai-fix";
import { FLASH_MAX_FINAL_REVIEW_SYSTEM } from "@/lib/flash-max-final-review";
import { PHOTO_VISION_SYSTEM } from "@/lib/listing-photo-vision";
import { NEW_CAR_MAP_LINE } from "@/lib/new-car-formula";
import { formatAggregateCasePacksForAi, PROVIN_AGGREGATE_CASE_PACKS } from "@/lib/provin-aggregate-case-rules";
import { buildClientWordingPromptRules, findClientWordingHits } from "@/lib/provin-client-wording";
import {
  AI_TECHNICAL_RISKS_FEW_SHOTS,
  PROVIN_FINISHED_REPORT_FEW_SHOT_EXAMPLES,
} from "@/lib/source-summary-comment-format";
import { formatMissingKnownIssuesLintError } from "@/lib/tech-risk-verify";
import { UNIT_FACT_AI_SYSTEM } from "@/lib/unit-facts/ai-check";

const BAN_LIST = buildClientWordingPromptRules();

/** Vārdnīcas trāpījumi ārpus aizlieguma saraksta (ar kontekstu kļūdas ziņojumam). */
function badWords(text: string): string[] {
  return text
    .split(BAN_LIST)
    .join("\n")
    .split("\n")
    .flatMap((line) => findClientWordingHits(line).map((h) => `${h.match} | ${line.trim().slice(0, 160)}`));
}

describe("AI norādījumos nav vārdnīcas slikto vārdu", () => {
  it("pati pārbaude strādā: vārds ārpus saraksta tiek atrasts, sarakstā - nē", () => {
    expect(badWords(`${BAN_LIST}\nTipiska kaite šim dzinējam.`)).toHaveLength(1);
    expect(badWords(BAN_LIST)).toEqual([]);
  });

  const systems: Array<[string, string]> = [
    ...Object.entries({ ...prompts, ...techRiskV2 }).filter((e): e is [string, string] => typeof e[1] === "string"),
    ...Object.values(SOURCE_BLOCK_LABELS).map((l): [string, string] => [`avots ${l}`, prompts.aiSourceCommentSystemPrompt(l)]),
    ["eļļa", prompts.aiAutoRecordsOilIntervalSystemPrompt()],
    ["servisa vēsture", prompts.aiAutoRecordsServiceHistorySystemPrompt()],
    ["noslēguma pārbaude", FLASH_MAX_FINAL_REVIEW_SYSTEM],
    ["loģikas pārbaudītājs", AI_CRITIC_SYSTEM],
    ["teikuma labojums", FACT_CHECK_AI_FIX_SYSTEM],
    ["faktu pārbaudītājs", UNIT_FACT_AI_SYSTEM],
    ["foto", PHOTO_VISION_SYSTEM],
    ["jauns auto", NEW_CAR_MAP_LINE],
    ["stila paraugi", PROVIN_STYLE_CORPUS_SAMPLES.map((s) => s.text).join("\n")],
    ...PROVIN_AGGREGATE_CASE_PACKS.map((p): [string, string] => [`paka ${p.id}`, formatAggregateCasePacksForAi([p])]),
    ["risku pārģenerēšana", formatMissingKnownIssuesLintError([{ component_lv: "turbokompresors", issue: "nodilums" } as never])],
  ];
  it.each(systems)("%s", (_name, text) => {
    expect(badWords(text)).toEqual([]);
  });
});

describe("galīgais prompts ar pasūtījuma kontekstu", () => {
  const input = {
    sessionId: "tests",
    vin: golfFixture.vin,
    listingUrl: null,
    customerName: null,
    notes: null,
    sourceBlocks: golfBlocks(),
  } as never;

  beforeEach(() => {
    calls.length = 0;
  });

  const fields: Array<[string, () => Promise<unknown>]> = [
    ["nobraukums", async () => (await import("@/lib/admin-ai-mileage-comment")).generateMileageCommentWithAi(input)],
    ["apskate", async () => (await import("@/lib/admin-ai-inspection")).generateInspectionRecommendationsWithAi(input)],
    ["cena", async () => (await import("@/lib/admin-ai-price")).generatePriceAnalysisWithAi(input)],
    ["kopsavilkums", async () => (await import("@/lib/admin-ai-summary")).generateSummaryAnalysisWithAi(input)],
    ["bojājumi", async () => (await import("@/lib/admin-ai-incidents-summary")).generateIncidentsSummaryWithAi(input)],
    ["riski", async () => (await import("@/lib/admin-ai-technical-risks")).generateTechnicalRiskAnalysisWithAi(input)],
    [
      "dīleris",
      async () =>
        (await import("@/lib/admin-ai-source-comment")).generateSourceCommentWithAi({ ...(input as object), blockKey: "auto_records" } as never),
    ],
    [
      "eļļa",
      async () =>
        (await import("@/lib/admin-ai-source-comment")).generateSourceCommentWithAi({
          ...(input as object),
          blockKey: "auto_records",
          targetField: "oilIntervalNotes",
        } as never),
    ],
  ];
  it.each(fields)("%s", async (_name, run) => {
    // Svarīgs ir prompts; viltus atbildes pēcapstrāde drīkst arī neizdoties.
    const err = await run().then(() => null, (e: unknown) => e);
    expect(calls.length, String(err)).toBeGreaterThan(0);
    for (const c of calls) {
      expect(badWords(`${c.systemInstruction ?? ""}\n${c.userPrompt}`)).toEqual([]);
    }
  });
});

describe("paraugi māca īsus teikumus", () => {
  it("stila paraugos neviens teikums nav garāks par 20 vārdiem", () => {
    const quoted = [PROVIN_FINISHED_REPORT_FEW_SHOT_EXAMPLES, AI_TECHNICAL_RISKS_FEW_SHOTS].flatMap((t) =>
      [...t.matchAll(/^"([\s\S]*?)"[;`]?$/gm)].map((m) => m[1]!),
    );
    expect(quoted.length).toBeGreaterThanOrEqual(10);
    const long = [...quoted, ...PROVIN_STYLE_CORPUS_SAMPLES.map((s) => s.text)]
      .join("\n")
      .split(/\n+|(?<=[.!?])\s+(?=\p{Lu})/u)
      .filter((s) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length > 20);
    expect(long).toEqual([]);
  });

  it("Nila likumi, kuru dublikāti izņemti, katrā promptā paliek", () => {
    for (const p of [prompts.AI_MILEAGE_COMMENT_SYSTEM, prompts.AI_INCIDENTS_SUMMARY_SYSTEM, prompts.AI_TECHNICAL_RISKS_ANALYSIS_SYSTEM]) {
      for (const marker of [
        BAN_LIST,
        "BANNED VOCABULARY (never",
        "FORBIDDEN PERSONA NOUNS",
        "SLUDINĀJUMA VALSTS NAV FIZISKA PĀRVIETOŠANĀS (mandatory",
        "DAMAGE & CLAIM AMOUNT CONTEXT (mandatory",
        "CROSS-FIELD PORTFOLIO (mandatory",
        "RESTRAINED EXPERT VOICE (mandatory",
        "TEST DRIVE: GEARBOX, DMF, COOLING LEAKS (mandatory",
        "HISTORICAL AUDIT REPORTS (cross-client",
      ]) {
        expect(p.split(marker).length - 1, marker.slice(0, 60)).toBe(1);
      }
    }
    expect(prompts.aiAutoRecordsOilIntervalSystemPrompt().split("SERVICE RECORD LITERAL READING (mandatory").length - 1).toBe(1);
  });
});
