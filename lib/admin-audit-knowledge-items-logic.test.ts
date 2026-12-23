import { describe, expect, it } from "vitest";
import {
  applyKnowledgeReview,
  conflictWarningFor,
  emptyKnowledgeItemsDoc,
  fitKnowledgeForAi,
  itemsForAiContext,
  KNOWLEDGE_AI_MAX_CHARS,
  knowledgeClaimProblem,
  knowledgeRejectProblem,
  normalizeKnowledgeItemsDoc,
  summarizeKnowledgeByAggregate,
  upsertCandidateItem,
} from "@/lib/admin-audit-knowledge-items-logic";
import { distillLesson, dropEurSentences } from "@/lib/admin-audit-learning-extract";
import { knowledgeCandidate as cand } from "@/lib/training-test-fixtures";
import { trainingAggregateMatches } from "@/lib/training-guards";

const TURBO = "Turbīnas aktuators mēdz iesprūst, ja auto brauc tikai īsus gabalus.";

function docWith(...items: ReturnType<typeof cand>[]) {
  const doc = emptyKnowledgeItemsDoc();
  for (const i of items) doc.items[i.id] = i;
  return doc;
}

describe("zināšanu loģika", () => {
  it("dropEurSentences un distillLesson nemāca EUR", () => {
    expect(dropEurSentences("Ķēde aizmugurē. Tāme 400 €. Turbo var svilpt.")).not.toMatch(/€/);
    const prev = process.env.TRAINING_V2;
    process.env.TRAINING_V2 = "1";
    try {
      const lesson = distillLesson(
        "Hidrotransformators paliek uzturēšanas punkts šajā posmā, un slodzes maiņa to padara jūtamāku.\n\nRemonts 1200 EUR pie neatkarīgā servisa.\n\nEGR dzesētājs šim dzinējam ir tipiska kaite pēc 180 000 km, ja serviss to nav fiksējis.",
        "Tehnika",
      );
      expect(lesson).toBeTruthy();
      expect(lesson).not.toMatch(/EUR|€/i);
    } finally {
      if (prev === undefined) delete process.env.TRAINING_V2;
      else process.env.TRAINING_V2 = prev;
    }
  });

  it("tas pats teikums no citas atskaites palielina skaitu, nevis rada dublikātu", () => {
    const doc = docWith();
    upsertCandidateItem(doc, cand("B47D20", TURBO, "cs_1"));
    const r = upsertCandidateItem(doc, cand("B47D20", `${TURBO.toUpperCase()}`, "cs_2"));
    expect(Object.keys(doc.items)).toHaveLength(1);
    expect(r.item.seenCount).toBe(2);
    expect(r.item.fromOrders).toEqual(["cs_1", "cs_2"]);
  });

  it("AI saņem tikai apstiprināto un noraidīto - gaidošo un izmesto nekad", () => {
    const doc = docWith(
      applyKnowledgeReview(cand("B47D20", TURBO, "a"), "approve", { by: "admin" }),
      applyKnowledgeReview(cand("B47D20", "Balansvārpstas ir vājais mezgls.", "b"), "reject", { reason: "nav tipiski" }),
      cand("B47D20", "Gaidošs teikums par kārbu.", "c"),
      applyKnowledgeReview(cand("B47D20", "Izmests teikums par kārbu.", "d"), "delete", {}),
    );
    const { text, approved, rejected } = fitKnowledgeForAi(itemsForAiContext(doc, ["B47D20"]));
    expect(approved).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(text).toContain(TURBO);
    expect(text).toContain("NEDRĪKST atkārtot");
    expect(text).toContain("nav tipiski");
    expect(text).not.toMatch(/Gaidošs|Izmests/);
    expect(text).toMatch(/uzvar tie/);
  });

  it("«Atsaukt» un pauze uzreiz izņem ierakstu no AI", () => {
    const ok = applyKnowledgeReview(cand("B47D20", TURBO, "a"), "approve", { by: "admin" });
    expect(itemsForAiContext(docWith(ok), ["B47D20"]).approved).toHaveLength(1);
    expect(itemsForAiContext(docWith(applyKnowledgeReview(ok, "restore", {})), ["B47D20"]).approved).toHaveLength(0);
    expect(itemsForAiContext({ ...docWith(ok), paused: true }, ["B47D20"]).approved).toHaveLength(0);
    expect(normalizeKnowledgeItemsDoc({ ...docWith(ok), paused: true }).paused).toBe(true);
  });

  it("ģimenes zināšana der variantam, bet līdzīgs kods neder", () => {
    expect(trainingAggregateMatches("N57", ["N57D30"])).toBe(true);
    expect(trainingAggregateMatches("OM651", ["OM651913", "ENGINE|OM651"])).toBe(true);
    expect(trainingAggregateMatches("D5244T1", ["D5244T11"])).toBe(false);
    expect(trainingAggregateMatches("N57D30B", ["N57D30"])).toBe(false);
    expect(trainingAggregateMatches("BMW|X5", ["BMW|X5|DIESEL"])).toBe(false);
  });

  it("kods uzvar: pretēju teikumu nevar apstiprināt un AI to nesaņem, arī ja tas jau ir apstiprināts", () => {
    const belt = "Sadales zobsiksna šim dzinējam jāmaina savlaicīgi, citādi cieš vārsti.";
    expect(knowledgeClaimProblem(belt, "N47D20")).toMatch(/likums kodā/);
    const doc = docWith(applyKnowledgeReview(cand("N47D20", belt, "a"), "approve", { by: "admin" }));
    expect(itemsForAiContext(doc, ["N47D20"]).approved).toEqual([]);
  });

  it("kods uzvar: pārbaudītu faktu nevar aizliegt", () => {
    const chain = "Sadales ķēde dzinēja aizmugurē mēdz izstiepties un klabēt.";
    expect(knowledgeRejectProblem(chain, "N47D20", "")).toMatch(/pārbaudīts fakts/);
    const doc = docWith(applyKnowledgeReview(cand("N47D20", chain, "a"), "reject", { by: "admin" }));
    expect(itemsForAiContext(doc, ["N47D20"]).rejected).toEqual([]);
    expect(knowledgeRejectProblem("Klaņu šāles nodilums ir tipiska kaite.", "N57D30", "")).toMatch(/pārbaudīts fakts/);
  });

  it("Nila teksta likumi un klienta dati apstiprināšanu aptur ar saprotamu iemeslu", () => {
    for (const [claim, why] of [
      ["Turbīnas remonts maksā 900 €.", /EUR/],
      ["Turbīna sāk dilst pēc 180 000 km.", /km robežu/],
      ["Eksperti iesaka pārbaudīt turbīnu.", /eksperts/],
      ["Turbīna mainīta auto ar VIN WVWZZZ1JZYW123456.", /VIN/],
      ["Par turbīnu zvanīt 26123456.", /tālrunis/],
      ["Turbīna mainīta auto AB-1234.", /numurzīme/],
    ] as const) {
      expect(knowledgeClaimProblem(claim, "B47D20"), claim).toMatch(why);
    }
    expect(knowledgeClaimProblem(TURBO, "B47D20")).toBeNull();
    expect(knowledgeRejectProblem(TURBO, "B47D20", "raksti janis@example.com")).toMatch(/e-pasts/);
  });

  it("pretruna ar jau apstiprinātu tiek parādīta", () => {
    const doc = docWith(applyKnowledgeReview(cand("B47D20", TURBO, "a"), "approve", {}));
    expect(conflictWarningFor(doc, cand("B47D20", "Turbīnas aktuators nekad neiesprūst, arī ja brauc īsus gabalus.", "b"))).toMatch(/pretrunā/);
  });

  it("garumu ievēro veseliem teikumiem", () => {
    const many = Array.from({ length: 12 }, (_, i) =>
      applyKnowledgeReview(cand("B47D20", `Teikums ${"abcdefghijkl"[i]} ${"par turbīnu ".repeat(35)}beigas.`, `s${i}`), "approve", {}),
    );
    const { text, approved } = fitKnowledgeForAi(itemsForAiContext(docWith(...many), ["B47D20"]));
    expect(text.length).toBeLessThanOrEqual(KNOWLEDGE_AI_MAX_CHARS);
    expect(approved.length).toBeGreaterThan(0);
    expect(text.endsWith("beigas.")).toBe(true);
  });

  it("dzēšana ir mīksta un ar vēsturi", () => {
    const d = applyKnowledgeReview(cand("B47D20", TURBO, "a"), "delete", { by: "admin" });
    expect(d.history.some((h) => h.action === "delete")).toBe(true);
    expect(summarizeKnowledgeByAggregate(docWith(d))[0]?.deleted).toBe(1);
  });
});
