/**
 * «Steidzami» (Nils 05.12): termiņi Rīgas laikā (ziema/vasara, pārejas), limits, slēdzis, metadata, atmaksas lēmums.
 */
import { describe, expect, it } from "vitest";
import {
  URGENT_AUDIT_LATE_NOON_FROM_ISO,
  URGENT_DEFAULT_SETTINGS,
  compareUrgentFirst,
  decideUrgentRefund,
  formatUrgentCountdown,
  parseUrgentMetadata,
  parseUrgentSettings,
  rigaDayStartMs,
  urgentAvailability,
  urgentDeadlineMs,
  urgentPhaseAt,
  urgentProductForPlanId,
  urgentQuote,
  urgentStripeMetadata,
  validateUrgentSettingsInput,
} from "@/lib/urgent-order";
import { ctaLabelWithUrgent, formatUrgentEur, urgentReadyLabel, urgentStripeLineName } from "@/lib/urgent-order-copy";

const t = (iso: string) => Date.parse(iso);
const iso = (ms: number) => new Date(ms).toISOString();
const S = URGENT_DEFAULT_SETTINGS;

describe("robežlaiks 18:00 (Rīgas laiks)", () => {
  it("ziemā (UTC+2): 17:59 - pirms, 18:00 - pēc", () => {
    expect(urgentPhaseAt(t("2026-12-05T15:59:00Z"), "18:00")).toBe("early");
    expect(urgentPhaseAt(t("2026-12-05T16:00:00Z"), "18:00")).toBe("late");
  });
  it("vasarā (UTC+3): 17:59 - pirms, 18:00 - pēc", () => {
    expect(urgentPhaseAt(t("2026-07-15T14:59:00Z"), "18:00")).toBe("early");
    expect(urgentPhaseAt(t("2026-07-15T15:00:00Z"), "18:00")).toBe("late");
  });
  it("pēc pusnakts atkal «pirms», pielāgots robežlaiks 16:30", () => {
    expect(urgentPhaseAt(t("2026-12-05T22:30:00Z"), "18:00")).toBe("early"); // 00:30 Rīgā
    expect(urgentPhaseAt(t("2026-12-05T14:29:00Z"), "16:30")).toBe("early");
    expect(urgentPhaseAt(t("2026-12-05T14:30:00Z"), "16:30")).toBe("late");
  });
});

describe("termiņi", () => {
  it("AUDITS pirms - «Šodien līdz 24:00» = Rīgas pusnakts (ziema un vasara)", () => {
    expect(iso(urgentDeadlineMs("audits", "early", t("2026-12-05T08:00:00Z")))).toBe("2026-12-05T22:00:00.000Z");
    expect(iso(urgentDeadlineMs("audits", "early", t("2026-07-15T08:00:00Z")))).toBe("2026-07-15T21:00:00.000Z");
    // 00:30 Rīgā 6. decembrī - šodien = 6. decembris
    expect(iso(urgentDeadlineMs("audits", "early", t("2026-12-05T22:30:00Z")))).toBe("2026-12-06T22:00:00.000Z");
  });
  it("AUDITS pēc - «24 h laikā»", () => {
    expect(iso(urgentDeadlineMs("audits", "late", t("2026-12-05T16:30:00Z")))).toBe("2026-12-06T16:30:00.000Z");
  });
  it("AUDITS pēc robežlaika: līdz 13.12 00:00 Rīgā «24 h laikā», no tā «Rīt līdz 12:00»", () => {
    expect(URGENT_AUDIT_LATE_NOON_FROM_ISO).toBe("2026-12-12T22:00:00Z");
    // 12.12 23:59 Rīgā (21:59Z) - vēl «24 h laikā»
    const before = t("2026-12-12T21:59:00Z");
    expect(urgentPhaseAt(before, "18:00", "audits")).toBe("late");
    expect(iso(urgentDeadlineMs("audits", "late", before))).toBe("2026-12-13T21:59:00.000Z");
    // 13.12 00:00 Rīgā (22:00Z) ir pirms robežlaika - «early»; 13.12 18:00 Rīgā (16:00Z) - «lateNoon» līdz 14.12 12:00 Rīgā
    expect(urgentPhaseAt(t("2026-12-12T22:00:00Z"), "18:00", "audits")).toBe("early");
    const after = t("2026-12-13T16:00:00Z");
    expect(urgentPhaseAt(after, "18:00", "audits")).toBe("lateNoon");
    expect(iso(urgentDeadlineMs("audits", "lateNoon", after))).toBe("2026-12-14T10:00:00.000Z");
    expect(urgentQuote("audits", after, S)).toMatchObject({ phase: "lateNoon", deadlineIso: "2026-12-14T10:00:00.000Z" });
    // pēdējā 12.12 pēcpusdiena vēl «24 h laikā»
    expect(urgentQuote("audits", t("2026-12-12T16:00:00Z"), S).phase).toBe("late");
    // dīleram nemainās
    expect(urgentPhaseAt(after, "18:00", "dealer")).toBe("late");
    expect(urgentQuote("dealer", after, S).deadlineIso).toBe("2026-12-14T10:00:00.000Z");
  });
  it("lateNoon iet cauri Stripe metadata un atpakaļ", () => {
    const q = urgentQuote("audits", t("2026-12-13T16:00:00Z"), S);
    const meta = urgentStripeMetadata(q);
    expect(meta.urgentPhase).toBe("lateNoon");
    expect(parseUrgentMetadata(meta)).toMatchObject({ phase: "lateNoon", deadlineIso: "2026-12-14T10:00:00.000Z" });
  });
  it("Dīlera dati pirms - «1-6 h laikā» (līdz 6 h), pēc - «Rīt līdz 12:00»", () => {
    expect(iso(urgentDeadlineMs("dealer", "early", t("2026-12-05T08:00:00Z")))).toBe("2026-12-05T14:00:00.000Z");
    expect(iso(urgentDeadlineMs("dealer", "late", t("2026-12-05T18:00:00Z")))).toBe("2026-12-06T10:00:00.000Z");
    expect(iso(urgentDeadlineMs("dealer", "late", t("2026-07-15T16:00:00Z")))).toBe("2026-07-16T09:00:00.000Z");
  });
  it("vasaras/ziemas laika pārejas naktis", () => {
    // 25.10.2026 03:00 -> 02:00 (UTC+3 -> UTC+2)
    expect(iso(urgentDeadlineMs("dealer", "late", t("2026-10-24T17:00:00Z")))).toBe("2026-10-25T10:00:00.000Z");
    expect(iso(urgentDeadlineMs("audits", "early", t("2026-10-25T08:00:00Z")))).toBe("2026-10-25T22:00:00.000Z");
    // 29.03.2026 03:00 -> 04:00 (UTC+2 -> UTC+3)
    expect(iso(urgentDeadlineMs("audits", "early", t("2026-03-28T08:00:00Z")))).toBe("2026-03-28T22:00:00.000Z");
    expect(iso(urgentDeadlineMs("dealer", "late", t("2026-03-28T18:00:00Z")))).toBe("2026-03-29T09:00:00.000Z");
  });
  it("Rīgas dienas sākums", () => {
    expect(iso(rigaDayStartMs(t("2026-12-05T21:59:00Z")))).toBe("2026-12-04T22:00:00.000Z");
    expect(iso(rigaDayStartMs(t("2026-12-05T22:01:00Z")))).toBe("2026-12-05T22:00:00.000Z");
    expect(iso(rigaDayStartMs(t("2026-07-15T12:00:00Z")))).toBe("2026-07-14T21:00:00.000Z");
  });
  it("cena: audits +19,99 €, dīlera dati +4,99 €", () => {
    expect(urgentQuote("audits", t("2026-12-05T08:00:00Z"), S)).toMatchObject({ priceCents: 1999, phase: "early" });
    expect(urgentQuote("dealer", t("2026-12-05T17:00:00Z"), S)).toMatchObject({ priceCents: 499, phase: "late" });
  });
});

describe("pieejamība: slēdzis un limits", () => {
  const now = t("2026-12-05T08:00:00Z");
  it("izslēgts - nerāda nevienam", () => {
    expect(urgentAvailability({ settings: { ...S, enabled: false }, auditsToday: 0, nowMs: now })).toEqual({ audits: null, dealer: null });
  });
  it("limits pilns - audits nav, dīlera datiem limita nav", () => {
    const a = urgentAvailability({ settings: S, auditsToday: 5, nowMs: now });
    expect(a.audits).toBeNull();
    expect(a.dealer?.priceCents).toBe(499);
    expect(urgentAvailability({ settings: S, auditsToday: 4, nowMs: now }).audits?.priceCents).toBe(1999);
    expect(urgentAvailability({ settings: { ...S, auditDailyLimit: 0 }, auditsToday: 0, nowMs: now }).audits).toBeNull();
  });
  it("skaitīšanas kļūda (Infinity) - audits nav", () => {
    expect(urgentAvailability({ settings: S, auditsToday: Number.POSITIVE_INFINITY, nowMs: now }).audits).toBeNull();
  });
  it("tikai AUDITS un dīlera dati", () => {
    expect(urgentProductForPlanId("premium")).toBe("audits");
    expect(urgentProductForPlanId("dealer")).toBe("dealer");
    expect(urgentProductForPlanId("plus")).toBeNull();
    expect(urgentProductForPlanId("koreaUsa")).toBeNull();
  });
});

describe("iestatījumi", () => {
  it("noklusējums: ieslēgts, 18:00, 5, atmaksa IZSLĒGTA", () => {
    expect(parseUrgentSettings(null)).toEqual({ enabled: true, cutoff: "18:00", auditDailyLimit: 5, autoRefund: false });
    expect(parseUrgentSettings({ cutoff: "25:00", auditDailyLimit: -1 })).toMatchObject({ cutoff: "18:00", auditDailyLimit: 5 });
  });
  it("validācija", () => {
    expect(validateUrgentSettingsInput({ enabled: false, cutoff: "17:30", auditDailyLimit: 3, autoRefund: true })).toEqual({
      ok: true,
      settings: { enabled: false, cutoff: "17:30", auditDailyLimit: 3, autoRefund: true },
    });
    expect(validateUrgentSettingsInput({ enabled: true, cutoff: "18", auditDailyLimit: 3 }).ok).toBe(false);
    expect(validateUrgentSettingsInput({ enabled: true, cutoff: "18:00", auditDailyLimit: 2.5 }).ok).toBe(false);
    expect(validateUrgentSettingsInput({ enabled: true, cutoff: "18:00", auditDailyLimit: 51 }).ok).toBe(false);
  });
});

describe("Stripe metadata", () => {
  it("urgent=1, urgentDeadlineIso, urgentPriceCents - un atpakaļ", () => {
    const q = urgentQuote("audits", t("2026-12-05T08:00:00Z"), S);
    const m = urgentStripeMetadata(q);
    expect(m).toEqual({ urgent: "1", urgentDeadlineIso: "2026-12-05T22:00:00.000Z", urgentPriceCents: "1999", urgentPhase: "early" });
    expect(parseUrgentMetadata(m)).toEqual({ deadlineIso: "2026-12-05T22:00:00.000Z", priceCents: 1999, phase: "early" });
    expect(parseUrgentMetadata({ ...m, urgent: "0" })).toBeNull();
    expect(parseUrgentMetadata({ ...m, urgentPriceCents: "abc" })).toBeNull();
    expect(parseUrgentMetadata(null)).toBeNull();
  });
  it("Stripe rindas nosaukums visās valodās", () => {
    expect(urgentStripeLineName("audits", "early", "lv")).toBe("Steidzami - Šodien līdz 24:00");
    expect(urgentStripeLineName("dealer", "late", "lv")).toBe("Steidzami - Rīt līdz 12:00");
    expect(urgentStripeLineName("audits", "late", "en")).toBe("Urgent - Within 24 h");
    expect(urgentStripeLineName("dealer", "early", "ru")).toBe("Срочно - В течение 1-6 ч");
    expect(urgentStripeLineName("audits", "early", "de")).toBe("Express - Heute bis 24:00");
    expect(urgentReadyLabel("audits", "early", "lv")).toBe("šodien līdz 24:00");
  });
});

describe("pogas summa un cenas formāts", () => {
  it("99,99 -> 119,98 €; 19,99 -> 24,98 €; EN €", () => {
    expect(ctaLabelWithUrgent("PASŪTĪT PROVIN AUDITU 99,99 €", 1999)).toBe("PASŪTĪT PROVIN AUDITU 119,98 €");
    expect(ctaLabelWithUrgent("PASŪTĪT DĪLERA DATUS 19,99 €", 499)).toBe("PASŪTĪT DĪLERA DATUS 24,98 €");
    expect(ctaLabelWithUrgent("ORDER PROVIN AUDITS €99.99", 1999)).toBe("ORDER PROVIN AUDITS €119.98");
    expect(ctaLabelWithUrgent("BEZ CENAS", 1999)).toBe("BEZ CENAS");
    expect(formatUrgentEur(1999, "lv")).toBe("19,99 €");
    expect(formatUrgentEur(499, "en")).toBe("€4.99");
  });
});

describe("atmaksas lēmums", () => {
  const urgent = { deadlineIso: "2026-12-05T22:00:00.000Z", priceCents: 1999, phase: "early" as const };
  const after = t("2026-12-05T22:15:00Z");
  it("pirms termiņa - gaida", () => {
    expect(decideUrgentRefund({ urgent, nowMs: t("2026-12-05T21:00:00Z"), deliveredAtIsos: [], alreadyRecorded: false }).kind).toBe("wait");
  });
  it("nosūtīts līdz termiņam - nav atmaksas", () => {
    expect(
      decideUrgentRefund({ urgent, nowMs: after, deliveredAtIsos: ["2026-12-05T21:30:00Z"], alreadyRecorded: false }).kind,
    ).toBe("on_time");
  });
  it("nosūtīts pēc termiņa vai nav nosūtīts - atmaksā tikai piemaksu", () => {
    expect(decideUrgentRefund({ urgent, nowMs: after, deliveredAtIsos: ["2026-12-05T22:05:00Z"], alreadyRecorded: false })).toEqual({
      kind: "refund",
      amountCents: 1999,
    });
    expect(decideUrgentRefund({ urgent, nowMs: after, deliveredAtIsos: [null, "nav"], alreadyRecorded: false }).kind).toBe("refund");
  });
  it("jau atmaksāts / pilnībā atmaksāts / par vecu - neaiztiek", () => {
    expect(decideUrgentRefund({ urgent, nowMs: after, deliveredAtIsos: [], alreadyRecorded: true }).kind).toBe("skip");
    expect(decideUrgentRefund({ urgent, nowMs: after, deliveredAtIsos: [], alreadyRecorded: false, fullyReversed: true }).kind).toBe("skip");
    expect(decideUrgentRefund({ urgent, nowMs: t("2026-12-20T00:00:00Z"), deliveredAtIsos: [], alreadyRecorded: false }).kind).toBe("skip");
  });
});

describe("admin žetons un kārtošana", () => {
  it("atpakaļskaitīšana", () => {
    expect(formatUrgentCountdown("2026-12-05T22:00:00.000Z", t("2026-12-05T18:47:20Z"))).toBe("03:12:40");
    expect(formatUrgentCountdown("2026-12-05T22:00:00.000Z", t("2026-12-05T22:00:01Z"))).toBeNull();
  });
  it("steidzamie augšā, tuvākais termiņš pirmais", () => {
    const rows = [
      { id: "a" },
      { id: "b", urgentDeadlineIso: "2026-12-06T10:00:00Z" },
      { id: "c", urgentDeadlineIso: "2026-12-05T22:00:00Z" },
    ];
    expect([...rows].sort(compareUrgentFirst).map((r) => r.id)).toEqual(["c", "b", "a"]);
  });
});
