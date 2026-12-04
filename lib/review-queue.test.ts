import { describe, expect, it } from "vitest";

import {
  adminNoteMentionsComplaint,
  compareReviewQueueItems,
  REVIEW_QUEUE_MAX_AGE_MS,
  reviewQueueCandidateRows,
  reviewQueueProduct,
  reviewQueueState,
  scoreReviewLikelihood,
  type ReviewLikelihoodInput,
} from "@/lib/review-queue";
import { buildReviewRepeatEmail, buildReviewRepeatWhatsappText } from "@/lib/review-ask";
import { parseOrderClientMarks, withClientReaction, withReviewRepeat } from "@/lib/order-client-marks";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-12-02T12:00:00Z");
const ago = (d: number) => new Date(NOW - d * DAY).toISOString();

describe("reviewQueueState", () => {
  it("nelūgts, izpildīts pirms 3 d. - pirmais lūgums", () => {
    expect(reviewQueueState({ completedAt: ago(3) }, NOW)).toEqual({ kind: "first" });
  });

  it("lūgts kopā ar atskaiti pirms 5 d. - «Lūgt vēlreiz»", () => {
    expect(reviewQueueState({ completedAt: ago(6), reviewRequestedAt: ago(5) }, NOW)).toEqual({
      kind: "repeat",
      askedAt: ago(5),
    });
  });

  it("lūgts vakar - vēl nerāda (nav uzbāzīgi)", () => {
    expect(reviewQueueState({ completedAt: ago(3), reviewRequestedAt: ago(1) }, NOW)).toEqual({
      kind: "hidden",
      reason: "asked_recently",
    });
  });

  it("atkārtots lūgums pēdējās 14 d. - nerāda; vecāks - drīkst atkal", () => {
    expect(reviewQueueState({ completedAt: ago(20), reviewRequestedAt: ago(19), reviewRepeatAt: ago(10) }, NOW).kind).toBe(
      "hidden",
    );
    expect(reviewQueueState({ completedAt: ago(29), reviewRequestedAt: ago(28), reviewRepeatAt: ago(15) }, NOW).kind).toBe(
      "repeat",
    );
  });

  it("izslēdz: saņemta atsauksme, sūdzība, «Nelūgt», atcelts, par jaunu / vecu", () => {
    const base = { completedAt: ago(5) };
    expect(reviewQueueState({ ...base, reviewReceivedAt: ago(1) }, NOW)).toEqual({ kind: "hidden", reason: "review_received" });
    expect(reviewQueueState({ ...base, clientComplaintAt: ago(1) }, NOW)).toEqual({ kind: "hidden", reason: "complaint" });
    expect(reviewQueueState({ ...base, reviewOptOutAt: ago(1) }, NOW)).toEqual({ kind: "hidden", reason: "opt_out" });
    expect(reviewQueueState({ ...base, cancelled: true }, NOW)).toEqual({ kind: "hidden", reason: "cancelled" });
    expect(reviewQueueState({ completedAt: ago(1) }, NOW)).toEqual({ kind: "hidden", reason: "too_new" });
    expect(reviewQueueState({ completedAt: ago(31) }, NOW)).toEqual({ kind: "hidden", reason: "too_old" });
    expect(reviewQueueState({ completedAt: null }, NOW)).toEqual({ kind: "hidden", reason: "not_complete" });
  });
});

const input = (p: Partial<ReviewLikelihoodInput>): ReviewLikelihoodInput => ({
  product: "dealer",
  dealerScore: null,
  dealerRecords: 0,
  mileageRows: 0,
  sourceCount: 0,
  redAlerts: 0,
  yellowAlerts: 0,
  photoCount: 0,
  resultColor: null,
  positive: false,
  complaint: false,
  refunded: false,
  ...p,
});

describe("scoreReviewLikelihood", () => {
  it("dīlera dati: «Atsauksmes iespēja» punkti + zaļš rezultāts + pozitīva atbilde", () => {
    expect(scoreReviewLikelihood(input({ dealerScore: 62, dealerRecords: 14 }))).toEqual({ score: 62, records: 14 });
    expect(scoreReviewLikelihood(input({ dealerScore: 62, dealerRecords: 14, resultColor: "green" })).score).toBe(72);
    expect(scoreReviewLikelihood(input({ dealerScore: 95, dealerRecords: 20, positive: true })).score).toBe(100);
  });

  it("dīlera datu nav - 0", () => {
    expect(scoreReviewLikelihood(input({ dealerScore: null })).score).toBe(0);
  });

  it("sūdzība vai atmaksa - vienmēr 0", () => {
    expect(scoreReviewLikelihood(input({ dealerScore: 90, complaint: true })).score).toBe(0);
    expect(scoreReviewLikelihood(input({ dealerScore: 90, refunded: true, positive: true })).score).toBe(0);
  });

  it("AUDITS: ieraksti + avoti + atradumi + bildes + produkts", () => {
    // 15 ieraksti 25 + 6 avoti 20 + 1 sarkans 10 + 1 dzeltens 4 + 12 bildes 10 + AUDITS 15 = 84
    const r = scoreReviewLikelihood(
      input({ product: "audit", mileageRows: 15, dealerRecords: 3, sourceCount: 6, redAlerts: 1, yellowAlerts: 1, photoCount: 12 }),
    );
    expect(r).toEqual({ score: 84, records: 15 });
  });

  it("AUDITS ar dīlera datiem - labākais no abiem", () => {
    const r = scoreReviewLikelihood(input({ product: "audit", dealerScore: 70, dealerRecords: 9, sourceCount: 1 }));
    expect(r.score).toBe(70);
    expect(r.records).toBe(9);
  });
});

describe("saraksts", () => {
  it("kārto pēc reitinga dilstoši, tad jaunākie", () => {
    const list = [
      { id: "a", score: 40, completedAt: ago(3) },
      { id: "b", score: null, completedAt: ago(2) },
      { id: "c", score: 70, completedAt: ago(9) },
      { id: "d", score: 40, completedAt: ago(2) },
    ].sort(compareReviewQueueItems);
    expect(list.map((x) => x.id)).toEqual(["c", "d", "a", "b"]);
  });

  it("priekšfiltrs: tikai izpildīti B2C, bez atmaksas/strīda/sūdzības/demo", () => {
    const created = NOW / 1000 - 5 * 86400;
    const rows = [
      { id: "ok", created, auditComplete: true, checkoutLine: "dealer" },
      { id: "open", created, auditComplete: false },
      { id: "refund", created, auditComplete: true, paymentAdjustmentTone: "refund" as const },
      { id: "dispute", created, auditComplete: true, paymentAdjustmentTone: "dispute" as const },
      { id: "note", created, auditComplete: true, adminNote: { text: "Klients sūdzas par cenu" } },
      { id: "arch", created, auditComplete: true, archiveStatus: { tone: "alert" } },
      { id: "demo", created, auditComplete: true, isDemo: true },
      { id: "b2b", created, auditComplete: true, partnerId: "p1" },
      { id: "old", created: NOW / 1000 - (REVIEW_QUEUE_MAX_AGE_MS / 1000) * 3, auditComplete: true },
    ];
    const out = reviewQueueCandidateRows(rows, NOW, (r) => Boolean(r.partnerId));
    expect(out.map((r) => r.id)).toEqual(["ok"]);
  });

  it("produkts un sūdzības piezīme", () => {
    expect(reviewQueueProduct("dealer")).toBe("dealer");
    expect(reviewQueueProduct("provin_select")).toBe("other");
    expect(adminNoteMentionsComplaint("Sūdzība - nepatika")).toBe(true);
    expect(adminNoteMentionsComplaint("Zvanīt rīt")).toBe(false);
  });
});

describe("atkārtotā lūguma teksts", () => {
  it("LV e-pasts: īss, bez spiediena, paraksts PROVIN.LV", () => {
    const e = buildReviewRepeatEmail({ lang: "lv", car: "BMW X3", vin: "WBAPE11070WJ77711" });
    expect(e.subject).toBe("Vai atskaite par BMW X3 noderēja?");
    expect(e.body).toContain("Ja vērtējumu jau esat atstājuši");
    expect(e.text.trim().endsWith("PROVIN.LV")).toBe(true);
    expect(e.text).not.toMatch(/Nils|Valain/);
    expect(e.body).not.toContain("—");
  });

  it("klienta valodā (EN / RU / DE) un WhatsApp", () => {
    expect(buildReviewRepeatEmail({ lang: "en", car: "BMW X3" }).subject).toBe("Did the report on the BMW X3 help?");
    expect(buildReviewRepeatEmail({ lang: "ru", car: "BMW X3" }).body).toContain("отчёт PROVIN по BMW X3");
    expect(buildReviewRepeatEmail({ lang: "de", car: "BMW X3" }).body).toContain("PROVIN-Bericht zum BMW X3");
    const wa = buildReviewRepeatWhatsappText({ lang: "lv", car: null, vin: "TMBJR9NE2K0142727" });
    expect(wa).toContain("Jūsu auto (VIN …2727)");
    expect(wa.trim().endsWith("PROVIN.LV")).toBe(true);
  });
});

describe("atzīmes", () => {
  it("klienta reakcija un atkārtots lūgums saglabājas", () => {
    const at = ago(0);
    let m = withClientReaction({}, "positive", true, at);
    expect(m.clientPositiveAt).toBe(at);
    m = withClientReaction(m, "complaint", true, at);
    expect(m.clientComplaintAt).toBe(at);
    expect(m.clientPositiveAt).toBeUndefined();
    m = withReviewRepeat(m, "email", at);
    const parsed = parseOrderClientMarks(JSON.parse(JSON.stringify(m)));
    expect(parsed).toMatchObject({ clientComplaintAt: at, reviewRepeatAt: at, reviewRepeatChannel: "email" });
    expect(withClientReaction(parsed, "complaint", false, at).clientComplaintAt).toBeUndefined();
  });
});
