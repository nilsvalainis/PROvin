import { describe, expect, it } from "vitest";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { emptyOneautoBlock } from "@/lib/oneauto-block";
import { applyExpertFieldGuards, findExpertFieldIssues } from "@/lib/ai-expert-field-guards";
import { buildCanonicalFacts } from "@/lib/canonical-facts-sheet";
import { checkCommentContradictions } from "@/lib/comment-contradiction-check";
import { AI_STYLE_CANON_SHARED } from "@/lib/provin-style-canon";
import {
  DEALER_RECORDS_MISSING_SHEET_LINE,
  dealerServiceRecordsMissing,
  findDealerDataMentions,
  sentenceMentionsDealerData,
  stripDealerDataMentions,
} from "@/lib/dealer-data-absent-guard";

function blocksWithDealer() {
  const b = createDefaultSourceBlocks();
  const o = emptyOneautoBlock();
  o.display = {
    equipment: [],
    powertrain: [],
    serviceTimeline: [
      { date: "2021-05-02", odometer: "60 120", place: "Volvo Partner", works: "Engine oil service; filter" },
    ],
  };
  b.oneauto = o;
  return b;
}

/** Nila ekrānuzņēmums 02.12 (Volvo XC40 PHEV, dīlera dati nav ielasīti). */
const VOLVO_TEXT = [
  "<strong>Bremžu sistēma</strong><br>Volvo XC40 PHEV modeļiem bija atsaukums bremžu modulim. Oficiālā dīlera datos programmatūras atjauninājums bremžu modulim nav fiksēts. Pirms pirkuma ieteicams noskaidrot pie autorizētā pārstāvja pēc VIN, vai atjauninājums veikts.",
  "<strong>Atsaukumi</strong><br>Oficiālā dīlera datos kampaņu izpilde nav fiksēta.",
].join("\n\n");

describe("dealerServiceRecordsMissing", () => {
  it("nav OneAuto / Auto Records ierakstu -> trūkst", () => {
    expect(dealerServiceRecordsMissing(createDefaultSourceBlocks())).toBe(true);
    expect(dealerServiceRecordsMissing(null)).toBe(true);
  });
  it("ir dīlera servisa ieraksts -> netrūkst", () => {
    expect(dealerServiceRecordsMissing(blocksWithDealer())).toBe(false);
  });
});

describe("sentenceMentionsDealerData", () => {
  it.each([
    "Oficiālā dīlera datos programmatūras atjauninājums bremžu modulim nav fiksēts.",
    "Oficiālā dīlera datos kampaņu izpilde nav fiksēta.",
    "Dīlera ierakstos zobsiksnas maiņa nav redzama.",
    "Dīlera servisa vēsturē apkopes nav.",
    "Oficiālajā dīlerī šis darbs nav fiksēts.",
    "Ieraksti no oficiālā dīlera neuzrāda kampaņas.",
  ])("atpazīst: %s", (s) => {
    expect(sentenceMentionsDealerData(s)).toBe(true);
  });
  it.each([
    "Pirms pirkuma ieteicams noskaidrot pie autorizētā pārstāvja pēc VIN, vai atjauninājums veikts.",
    "Kampaņu izpildi var pārbaudīt pie oficiālā dīlera pēc VIN.",
    "CarVertical datos negadījumi nav fiksēti.",
  ])("neaiztiek: %s", (s) => {
    expect(sentenceMentionsDealerData(s)).toBe(false);
  });
});

describe("stripDealerDataMentions", () => {
  it("izņem «dīlera datos … nav fiksēts», ieteikums un virsraksts paliek", () => {
    const out = stripDealerDataMentions(VOLVO_TEXT);
    expect(out).not.toMatch(/dīlera datos/i);
    expect(out).toContain("<strong>Bremžu sistēma</strong><br>Volvo XC40 PHEV modeļiem bija atsaukums bremžu modulim.");
    expect(out).toContain("noskaidrot pie autorizētā pārstāvja pēc VIN");
    // Rindkopa, kurā bija tikai dīlera teikums, pazūd kopā ar virsrakstu.
    expect(out).not.toContain("<strong>Atsaukumi</strong>");
  });

  it("«…, tāpēc ieteicams noskaidrot …» -> paliek tikai ieteikums", () => {
    const out = stripDealerDataMentions(
      "Dīlera datos apkopes nav fiksētas, tāpēc ieteicams noskaidrot apkopju vēsturi pie autorizētā pārstāvja pēc VIN. Nākamais teikums.",
    );
    expect(out).toBe("Ieteicams noskaidrot apkopju vēsturi pie autorizētā pārstāvja pēc VIN. Nākamais teikums.");
  });

  it("teksts bez dīlera datu atsauces nemainās", () => {
    const t = "Pirmais teikums. Otrais teikums ar VIN pārbaudi pie dīlera.";
    expect(stripDealerDataMentions(t)).toBe(t);
  });
});

describe("ekspertlauku pēcfiltrs (summary / inspection / incidents)", () => {
  it("dealerDataMissing=true -> izņem; false -> atstāj", () => {
    expect(applyExpertFieldGuards(VOLVO_TEXT, { dealerDataMissing: true })).not.toMatch(/dīlera datos/i);
    // 16.12: dīlera ieraksti ir -> teikumi paliek, tikai mīkstināti («mums pieejamajos dīlera ierakstos … nav redzams»).
    expect(applyExpertFieldGuards(VOLVO_TEXT, { dealerDataMissing: false })).toMatch(/mums pieejamajos oficiālā dīlera ierakstos/i);
    expect(findExpertFieldIssues(VOLVO_TEXT, { dealerDataMissing: true }).filter((i) => i.id === "dealer_data_absent")).toHaveLength(2);
  });
});

describe("faktu lapa un pretrunu pārbaude", () => {
  it("bez dīlera ierakstiem lapā ir skaidra rinda (ne «Dīlera fakti: nav»)", () => {
    const facts = buildCanonicalFacts({ sourceBlocks: createDefaultSourceBlocks() });
    expect(facts.sheet).toContain(DEALER_RECORDS_MISSING_SHEET_LINE);
    expect(facts.sheet).not.toContain("Dīlera fakti: nav");
  });

  it("ar dīlera ierakstiem lapā ir dīlera rindas, nav trūkuma rindas", () => {
    const facts = buildCanonicalFacts({ sourceBlocks: blocksWithDealer() });
    expect(facts.sheet).toContain("Dīlera fakti (latviski): 1 rindas");
    expect(facts.sheet).not.toContain(DEALER_RECORDS_MISSING_SHEET_LINE);
  });

  it("kopīgais AI kanons satur noteikumu abiem gadījumiem", () => {
    expect(AI_STYLE_CANON_SHARED).toContain("dīlera datus nepiemini vispār");
    expect(AI_STYLE_CANON_SHARED).toContain("pieejamajos dīlera ierakstos nav redzams");
  });

  it("karodziņš dealer_data_absent tikai, ja dīlera ierakstu nav", () => {
    const missing = buildCanonicalFacts({ sourceBlocks: createDefaultSourceBlocks() });
    const flags = checkCommentContradictions({ text: VOLVO_TEXT, field: "technical_risks", facts: missing });
    expect(flags.filter((f) => f.kind === "dealer_data_absent")).toHaveLength(2);

    const present = buildCanonicalFacts({ sourceBlocks: blocksWithDealer() });
    const none = checkCommentContradictions({ text: VOLVO_TEXT, field: "technical_risks", facts: present });
    expect(none.filter((f) => f.kind === "dealer_data_absent")).toHaveLength(0);
  });

  it("findDealerDataMentions atgriež teikumus", () => {
    expect(findDealerDataMentions(VOLVO_TEXT).map((h) => h.sentence)).toEqual([
      "Oficiālā dīlera datos programmatūras atjauninājums bremžu modulim nav fiksēts.",
      "<strong>Atsaukumi</strong><br>Oficiālā dīlera datos kampaņu izpilde nav fiksēta.",
    ]);
  });
});
