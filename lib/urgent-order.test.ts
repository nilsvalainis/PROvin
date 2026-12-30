/**
 * «Steidzami» (Nils 05.12): termiņi Rīgas laikā (ziema/vasara, pārejas), limits, slēdzis, metadata, atmaksas lēmums.
 */
import { describe, expect, it } from "vitest";
import {
  URGENT_DEFAULT_SETTINGS,
  acceptShownUrgentQuote,
  compareUrgentFirst,
  decideUrgentRefund,
  formatUrgentCountdown,
  parseUrgentMetadata,
  parseUrgentSettings,
  rigaDayStartMs,
  urgentAvailability,
  urgentProductForPlanId,
  urgentQuote,
  urgentStripeMetadata,
  validateUrgentSettingsInput,
} from "@/lib/urgent-order";
import { ctaLabelWithUrgent, formatUrgentEur, getUrgentCopy, urgentStripeLineName, urgentWhen } from "@/lib/urgent-order-copy";

const t = (iso: string) => Date.parse(iso);
const S = URGENT_DEFAULT_SETTINGS;

const q = (product: "audits" | "dealer", at: string) => urgentQuote(product, t(at), S);
const lv = (deadlineIso: string, at: string) => urgentWhen(deadlineIso, t(at), "lv");

describe("audits: līdz 18:00 - šodien 24:00, vēlāk - 24 h no pasūtījuma", () => {
  it.each([
    ["ziemā 17:59", "2026-12-05T15:59:59Z", "2026-12-05T22:00:00.000Z", "šodien līdz 24:00"],
    ["ziemā 18:00", "2026-12-05T16:00:00Z", "2026-12-06T16:00:00.000Z", "līdz rītdienas 18:00"],
    ["vasarā 17:59", "2026-07-15T14:59:00Z", "2026-07-15T21:00:00.000Z", "šodien līdz 24:00"],
    ["vasarā 18:00", "2026-07-15T15:00:00Z", "2026-07-16T15:00:00.000Z", "līdz rītdienas 18:00"],
    ["19:30", "2026-12-05T17:30:00Z", "2026-12-06T17:30:00.000Z", "līdz rītdienas 19:30"],
    ["23:59:30", "2026-12-05T21:59:30Z", "2026-12-06T22:00:00.000Z", "līdz rītdienas 24:00"],
    ["naktī 00:30 - tās pašas dienas 24:00", "2026-12-05T22:30:00Z", "2026-12-06T22:00:00.000Z", "šodien līdz 24:00"],
    ["Vecgadā 14:10", "2026-12-31T12:10:00Z", "2026-12-31T22:00:00.000Z", "šodien līdz 24:00"],
    ["Vecgadā 20:00", "2026-12-31T18:00:00Z", "2027-01-01T18:00:00.000Z", "līdz rītdienas 20:00"],
  ])("%s", (_n, at, deadline, text) => {
    const quote = q("audits", at)!;
    expect(quote).toMatchObject({ priceCents: 1999, deadlineIso: deadline });
    expect(lv(quote.deadlineIso, at)).toBe(text);
  });
  it("robežlaiks no iestatījumiem", () => {
    expect(urgentQuote("audits", t("2026-12-05T14:30:00Z"), { cutoff: "16:30" })?.phase).toBe("late");
    expect(urgentQuote("audits", t("2026-12-05T14:29:00Z"), { cutoff: "16:30" })?.phase).toBe("early");
  });
  it("pulksteņa maiņa: 24:00 ir Rīgas pusnakts, 24 h ir īstas 24 stundas", () => {
    // 25.10.2026 04:00 -> 03:00; 28.03.2027 03:00 -> 04:00.
    expect(q("audits", "2026-10-25T08:00:00Z")?.deadlineIso).toBe("2026-10-25T22:00:00.000Z");
    expect(q("audits", "2027-03-28T08:00:00Z")?.deadlineIso).toBe("2027-03-28T21:00:00.000Z");
    const eve = q("audits", "2026-10-24T17:00:00Z")!; // 20:00 vasaras laiks
    expect(eve.deadlineIso).toBe("2026-10-25T17:00:00.000Z");
    expect(lv(eve.deadlineIso, "2026-10-24T17:00:00Z")).toBe("līdz rītdienas 19:00");
  });
});

describe("dīlera dati: 6 h, 22:00-09:00 opcijas nav", () => {
  it.each([
    ["14:10", "2026-12-05T12:10:00Z", "2026-12-05T18:10:00.000Z", "šodien līdz 20:10"],
    ["09:00 (tieši)", "2026-12-05T07:00:00Z", "2026-12-05T13:00:00.000Z", "šodien līdz 15:00"],
    ["18:00 - tieši pusnaktī", "2026-12-05T16:00:00Z", "2026-12-05T22:00:00.000Z", "šodien līdz 24:00"],
    ["21:59 - pāri pusnaktij", "2026-12-05T19:59:00Z", "2026-12-06T01:59:00.000Z", "līdz rītdienas 03:59"],
    ["vasarā 21:59", "2026-07-15T18:59:00Z", "2026-07-16T00:59:00.000Z", "līdz rītdienas 03:59"],
    ["naktī, kad pulksteni pagriež atpakaļ", "2026-10-24T18:30:00Z", "2026-10-25T00:30:00.000Z", "līdz rītdienas 03:30"],
    ["naktī, kad pulksteni pagriež uz priekšu", "2027-03-27T19:30:00Z", "2027-03-28T01:30:00.000Z", "līdz rītdienas 04:30"],
  ])("%s", (_n, at, deadline, text) => {
    const quote = q("dealer", at)!;
    expect(quote).toMatchObject({ priceCents: 349, deadlineIso: deadline });
    expect(lv(quote.deadlineIso, at)).toBe(text);
  });
  it.each([
    ["22:00", "2026-12-05T20:00:00Z"],
    ["02:00", "2026-12-05T00:00:00Z"],
    ["08:59", "2026-12-05T06:59:59Z"],
    ["vasarā 22:00", "2026-07-15T19:00:00Z"],
    ["vasarā 08:59", "2026-07-15T05:59:00Z"],
  ])("%s - nav", (_n, at) => {
    expect(q("dealer", at)).toBeNull();
    // Auditam naktī opcija paliek.
    expect(q("audits", at)).not.toBeNull();
  });
});

describe("klienta redzētais termiņš", () => {
  const seen = q("audits", "2026-12-05T15:59:00Z")!.deadlineIso;
  it("lapa atvērta pirms 18:00, pasūta pēc - nepieņem (jārāda jaunais)", () => {
    expect(acceptShownUrgentQuote(q("audits", "2026-12-05T16:01:00Z")!, seen)).toBeNull();
  });
  it("pēc pusnakts «šodien līdz 24:00» jau ir cita diena - nepieņem", () => {
    const yesterday = q("audits", "2026-12-05T10:00:00Z")!.deadlineIso;
    expect(acceptShownUrgentQuote(q("audits", "2026-12-05T22:05:00Z")!, yesterday)).toBeNull();
  });
  it("dažas minūtes formā - paliek redzētais (agrākais) laiks", () => {
    const shown = q("dealer", "2026-12-05T12:10:00Z")!.deadlineIso;
    expect(acceptShownUrgentQuote(q("dealer", "2026-12-05T12:18:00Z")!, shown)?.deadlineIso).toBe(shown);
    expect(acceptShownUrgentQuote(q("dealer", "2026-12-05T12:21:00Z")!, shown)).toBeNull();
  });
  it("nav, nederīgs vai vēlāks par servera - nepieņem", () => {
    const now = q("dealer", "2026-12-05T12:10:00Z")!;
    for (const bad of [undefined, "", "rīt", 5, "2026-12-05T18:11:00.000Z"]) expect(acceptShownUrgentQuote(now, bad)).toBeNull();
  });
});

describe("termiņa teksts vēlāk (e-pasts, admins)", () => {
  it("diena mainās kopā ar brīdi, kad lasa", () => {
    expect(lv("2026-12-05T22:00:00.000Z", "2026-12-05T21:59:00Z")).toBe("šodien līdz 24:00");
    expect(lv("2026-12-06T17:30:00.000Z", "2026-12-05T22:10:00Z")).toBe("šodien līdz 19:30");
    expect(lv("2026-12-08T17:30:00.000Z", "2026-12-05T22:10:00Z")).toBe("līdz 08.12. plkst. 19:30");
    expect(lv("nav", "2026-12-05T22:10:00Z")).toBe("");
  });
  it("Rīgas dienas sākums", () => {
    expect(new Date(rigaDayStartMs(t("2026-12-05T21:59:00Z"))).toISOString()).toBe("2026-12-04T22:00:00.000Z");
    expect(new Date(rigaDayStartMs(t("2026-07-15T12:00:00Z"))).toISOString()).toBe("2026-07-14T21:00:00.000Z");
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
    expect(a.dealer?.priceCents).toBe(349);
    expect(urgentAvailability({ settings: S, auditsToday: 4, nowMs: now }).audits?.priceCents).toBe(1999);
    expect(urgentAvailability({ settings: { ...S, auditDailyLimit: 0 }, auditsToday: 0, nowMs: now }).audits).toBeNull();
  });
  it("naktī dīlera datu nav, auditi paliek", () => {
    const a = urgentAvailability({ settings: S, auditsToday: 0, nowMs: t("2026-12-05T21:00:00Z") });
    expect(a.dealer).toBeNull();
    expect(a.audits).not.toBeNull();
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
  it("noklusējums: ieslēgts, 18:00, 5, atmaksa ieslēgta; saglabātais «izslēgts» paliek spēkā", () => {
    expect(parseUrgentSettings(null)).toEqual({ enabled: true, cutoff: "18:00", auditDailyLimit: 5, autoRefund: true });
    expect(parseUrgentSettings({ autoRefund: false }).autoRefund).toBe(false);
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
    const m = urgentStripeMetadata(q("audits", "2026-12-05T08:00:00Z")!);
    expect(m).toEqual({ urgent: "1", urgentDeadlineIso: "2026-12-05T22:00:00.000Z", urgentPriceCents: "1999", urgentPhase: "early", urgentTerms: "2" });
    expect(parseUrgentMetadata(m)).toEqual({ deadlineIso: "2026-12-05T22:00:00.000Z", priceCents: 1999, phase: "early", autoRefund: true });
    // Pasūtījums no laika pirms 30.12.2026: steidzams paliek, bet automātiski neatmaksā.
    expect(parseUrgentMetadata({ ...m, urgentTerms: undefined })).toMatchObject({ autoRefund: false });
    expect(parseUrgentMetadata({ ...m, urgent: "0" })).toBeNull();
    expect(parseUrgentMetadata({ ...m, urgentPriceCents: "abc" })).toBeNull();
    expect(parseUrgentMetadata(null)).toBeNull();
  });
  it("Stripe rinda un kartītes teksts visās valodās", () => {
    const at = "2026-12-05T12:10:00Z";
    const today = "2026-12-05T22:00:00.000Z";
    const tomorrow = "2026-12-06T17:30:00.000Z";
    const line = (d: string, l: string) => urgentStripeLineName(d, t(at), l);
    expect(line(today, "lv")).toBe("Steidzami - šodien līdz 24:00");
    expect(line(tomorrow, "lv")).toBe("Steidzami - līdz rītdienas 19:30");
    expect(line(today, "en")).toBe("Urgent - today by midnight");
    expect(line(tomorrow, "en")).toBe("Urgent - by 19:30 tomorrow");
    expect(line(today, "ru")).toBe("Срочно - сегодня до 24:00");
    expect(line(tomorrow, "de")).toBe("Express - bis morgen, 19:30 Uhr");
    expect(getUrgentCopy("lv").receive(urgentWhen(today, t(at), "lv"))).toBe("Saņemsi šodien līdz 24:00");
  });
  it("tonis: nekur «garantēti», «citādi», «paātrināt»; tikai īsā defise", () => {
    for (const l of ["lv", "en", "ru", "de"]) {
      const all = JSON.stringify(getUrgentCopy(l), (k, v) => (typeof v === "function" ? v(k === "when" ? { day: "date", time: "19:30", date: "08.12." } : "X") : v));
      expect(all).not.toMatch(/garant|citādi|paātrin|expedite|beschleunig|гарант|ускор|[–—]/i);
    }
  });
});

describe("pogas summa un cenas formāts", () => {
  it("99,99 -> 119,98 €; 19,99 -> 23,48 €; EN €", () => {
    expect(ctaLabelWithUrgent("PASŪTĪT PROVIN AUDITU 99,99 €", 1999)).toBe("PASŪTĪT PROVIN AUDITU 119,98 €");
    expect(ctaLabelWithUrgent("PASŪTĪT DĪLERA DATUS 19,99 €", 349)).toBe("PASŪTĪT DĪLERA DATUS 23,48 €");
    expect(ctaLabelWithUrgent("ORDER PROVIN AUDITS €99.99", 1999)).toBe("ORDER PROVIN AUDITS €119.98");
    expect(ctaLabelWithUrgent("BEZ CENAS", 1999)).toBe("BEZ CENAS");
    expect(formatUrgentEur(1999, "lv")).toBe("19,99 €");
    expect(formatUrgentEur(349, "en")).toBe("€3.49");
  });
});

describe("atmaksas lēmums", () => {
  const urgent = { deadlineIso: "2026-12-05T22:00:00.000Z", priceCents: 1999 };
  const after = t("2026-12-05T22:15:00Z");
  it("pirms termiņa - gaida", () => {
    expect(decideUrgentRefund({ urgent, nowMs: t("2026-12-05T21:00:00Z"), deliveredAtIsos: [], alreadyRecorded: false }).kind).toBe("wait");
    // Pirmās 10 minūtes pēc termiņa: pēdējā brīdī sūtīta atskaite vēl var ierakstīties.
    expect(decideUrgentRefund({ urgent, nowMs: t("2026-12-05T22:09:00Z"), deliveredAtIsos: [], alreadyRecorded: false }).kind).toBe("wait");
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
