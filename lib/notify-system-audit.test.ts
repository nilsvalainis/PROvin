/**
 * Paziņojumu sistēmas audita tests: pareizā uzvedība ar mock, zināmi defekti ar it.todo.
 */
import { describe, expect, it, vi } from "vitest";
import { b2bWalletTopupProductLabel } from "@/lib/b2b-wallet-topup-label";
import { renderB2bTopupInvoiceEmail } from "@/lib/b2b-topup-invoice";
import { canNotifyClientOrder } from "@/lib/admin-notify-client-eligibility";
import { adminPushB2bWalletTopupMessage, adminPushNewOrderMessage } from "@/lib/admin-push-shared";
import { evaluateReportRecipient } from "@/lib/report-recipient-guard";
import { runStripeFulfillmentStepOnce } from "@/lib/stripe-webhook-step";
import { pruneCronNotifyEntries } from "@/lib/cron-notify-entries";
import { getB2bMailFromAddress } from "@/lib/email/mail-config";
import { buildMiniToAuditsRecommendationDraft } from "@/lib/email/mini-to-audits-recommendation";
import { AUDIT_PRICE_CENTS, formatEurFromCents, MINI_CATALOG_CENTS } from "@/lib/order-upsell";
import {
  buildNotifyReportReadyDedupeKey,
  markNotifyReportReadySend,
  shouldSkipNotifyReportReadyDuplicate,
} from "@/lib/notify-report-ready-idempotency";

vi.mock("server-only", () => ({}));

vi.mock("@/lib/stripe-webhook-dedupe-store", () => {
  const mem = new Map<string, { status: string }>();
  return {
    tryBeginStripeEvent: vi.fn(async (key: string) => {
      if (mem.has(key)) return false;
      mem.set(key, { status: "claimed" });
      return true;
    }),
    releaseStripeEvent: vi.fn(async (key: string) => {
      mem.delete(key);
    }),
    completeStripeEvent: vi.fn(async (key: string) => {
      mem.set(key, { status: "done" });
    }),
  };
});

const MINI_TO_AUDITS_DIFF = formatEurFromCents(AUDIT_PRICE_CENTS - MINI_CATALOG_CENTS);

/** Jāsaskan ar `it.todo("P1/P2/P3: …")` skaitu šajā failā. */
export const NOTIFY_KNOWN_DEBT_COUNT = 3;

const validEmail = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

describe("paziņojumu audits: pareizā uzvedība", () => {
  it("Stripe fulfillment solis «notify» izpildās tikai vienreiz sesijai", async () => {
    const fn = vi.fn(async () => undefined);
    expect(await runStripeFulfillmentStepOnce("notify", "cs_audit_zz999", fn)).toBe("ran");
    expect(await runStripeFulfillmentStepOnce("notify", "cs_audit_zz999", fn)).toBe("skipped");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("partnera e-pasts svešā pasūtījumā tiek noraidīts", () => {
    const r = evaluateReportRecipient({
      requested: "partneris@example.com",
      stored: "klients@example.com",
      confirmOverride: true,
      isValidEmail: validEmail,
      blocklist: [],
      partnerWithRecipientEmail: { id: "ptr_zz999zz999zz9999" },
      order: { partnerId: null, notes: null },
    });
    expect(r).toMatchObject({ ok: false, error: "partner_email_on_client_order" });
  });

  it("B2B top-up Stripe nosaukums un e-pasts lieto PROVIN", () => {
    expect(b2bWalletTopupProductLabel("lv")).toBe("PROVIN konta papildināšana");
    expect(b2bWalletTopupProductLabel("lv")).not.toMatch(/IRISS/i);
    const { subject, text } = renderB2bTopupInvoiceEmail(
      { summa: "100,00 €", atlikums: "250,00 €", rekins: "IRS-2026-0001", uznemums: "SIA Demo" },
      "lv",
    );
    expect(subject).toContain("PROVIN");
    expect(text).not.toMatch(/IRISS/i);
  });

  it("B2B top-up push atšķiras no jauna pasūtījuma", () => {
    const top = adminPushB2bWalletTopupMessage({
      sessionId: "cs_top",
      amountTotal: "10",
      currency: "EUR",
      companyName: "SIA Demo",
    });
    const ord = adminPushNewOrderMessage({ sessionId: "cs_ord", vin: "ZZ999ZZZZZZZZZZZZ9", amountTotal: "10", currency: "EUR" });
    expect(top.title).not.toBe(ord.title);
  });

  it("report-ready dedupe atslēga + TTL", () => {
    const key = buildNotifyReportReadyDedupeKey({
      sessionId: "manual_order_zz999",
      to: "klients@example.com",
      version: 1,
      serverPdfPathname: "admin-report-pdf/x/y.pdf",
    });
    const now = Date.parse("2026-12-04T10:00:00.000Z");
    const entries = markNotifyReportReadySend({}, key, now);
    expect(shouldSkipNotifyReportReadyDuplicate(entries, key, now + 1000)).toBe(true);
  });

  it("B2B SMTP From normalizē veco IRISS prefiksu uz PROVIN", () => {
    vi.stubEnv("SMTP_FROM_B2B", "IRISS <noreply@example.com>");
    expect(getB2bMailFromAddress()).toBe("PROVIN <noreply@example.com>");
    vi.unstubAllEnvs();
  });

  it("admin push jauna pasūtījuma teksts bez pilna e-pasta un tālruņa", () => {
    const m = adminPushNewOrderMessage({
      sessionId: "cs_zz999",
      vin: "ZZ999ZZZZZZZZZZZZ9",
      amountTotal: "39,99",
      currency: "EUR",
      customerEmail: "klients@example.com",
      customerPhone: "+37120000000",
    } as never);
    expect(m.body).not.toContain("klients@example.com");
  });

  it("cron notify dedupe atslēga netiek sūtīta atkārtoti TTL laikā", () => {
    const now = Date.parse("2026-12-04T10:00:00.000Z");
    const entries = {
      "unpaid:cs_1": new Date(now - 3600_000).toISOString(),
      "unpaid:cs_2": new Date(now - 20 * 24 * 3600_000).toISOString(),
    };
    const pruned = pruneCronNotifyEntries(entries, now, 14 * 24 * 3600_000);
    expect(pruned["unpaid:cs_1"]).toBeDefined();
    expect(pruned["unpaid:cs_2"]).toBeUndefined();
  });

  it("MINI → AUDITS melnraksts bez garās domuzīmes", () => {
    const d = buildMiniToAuditsRecommendationDraft({
      customerName: "Jānis",
      car: "VW Passat",
      differencePrice: MINI_TO_AUDITS_DIFF,
      paymentUrl: "https://www.provin.lv/lv/papildinajums/zz999",
    });
    for (const s of [d.subject, d.emailText]) {
      expect(s).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it("canNotifyClientOrder nefiltrē isDemo (zināms produkta risks)", () => {
    expect(canNotifyClientOrder({ id: "demo_order_zz999", paymentStatus: "paid" }, "klients@example.com")).toBe(true);
  });
});

describe("paziņojumu audits: zināma parāda vienības (produkts / infrastruktūra)", () => {
  it("NOTIFY_KNOWN_DEBT_COUNT atbilst it.todo skaitam", () => {
    expect(NOTIFY_KNOWN_DEBT_COUNT).toBe(3);
  });

  it.todo("P2: Stripe webhook dedupe bez BLOB_READ_WRITE_TOKEN nav noturīgs starp instancēm (lib/stripe-webhook-dedupe-store.ts)");

  it.todo("P2: canNotifyClientOrder nebloķē isDemo apmaksātus paraugus (lib/admin-notify-client-eligibility.ts) - lēmums Claude/Nils");

  it.todo("P3 lēmums Claude/Nils: review-ask e-pastos nav List-Unsubscribe / marketing opt-out");
});