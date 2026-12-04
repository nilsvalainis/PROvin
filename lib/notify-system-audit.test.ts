/**
 * Paziņojumu sistēmas audita tests (1. solis): pareizā uzvedība ar mock, zināmi defekti ar it.todo.
 * Nav tīkla, nav īsta SMTP.
 */
import { describe, expect, it, vi } from "vitest";
import { b2bWalletTopupProductLabel } from "@/lib/b2b-wallet-topup-label";
import { renderB2bTopupInvoiceEmail } from "@/lib/b2b-topup-invoice";
import { canNotifyClientOrder } from "@/lib/admin-notify-client-eligibility";
import { adminPushNewOrderMessage } from "@/lib/admin-push-shared";
import { evaluateReportRecipient } from "@/lib/report-recipient-guard";
import { runStripeFulfillmentStepOnce } from "@/lib/stripe-webhook-step";
import { pruneCronNotifyEntries } from "@/lib/cron-notify-entries";
import { getB2bMailFromAddress } from "@/lib/email/mail-config";
import { buildMiniToAuditsRecommendationDraft } from "@/lib/email/mini-to-audits-recommendation";
import { AUDIT_PRICE_CENTS, formatEurFromCents, MINI_CATALOG_CENTS } from "@/lib/order-upsell";

const MINI_TO_AUDITS_DIFF = formatEurFromCents(AUDIT_PRICE_CENTS - MINI_CATALOG_CENTS);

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

/** Jāsaskan ar `it.todo("P1/P2/P3: …")` skaitu šajā failā. */
export const NOTIFY_KNOWN_DEBT_COUNT = 9;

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

  it("B2B top-up e-pasta teksts un temats lieto PROVIN, ne IRISS", () => {
    const { subject, text } = renderB2bTopupInvoiceEmail(
      { summa: "100,00 €", atlikums: "250,00 €", rekins: "IRS-2026-0001", uznemums: "SIA Demo" },
      "lv",
    );
    expect(subject).toContain("PROVIN");
    expect(text).toContain("PROVIN");
    expect(subject).not.toMatch(/IRISS/i);
    expect(text).not.toMatch(/IRISS/i);
    expect(text).not.toMatch(/Dzintarzeme/i);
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
    expect(m.body).toContain("ZZZZ9");
    expect(m.body).not.toContain("klients@example.com");
    expect(m.body).not.toContain("+371");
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

  it("MINI → AUDITS melnraksts bez garās domuzīmes un ar PROVIN MINI", () => {
    const d = buildMiniToAuditsRecommendationDraft({
      customerName: "Jānis",
      car: "VW Passat",
      differencePrice: MINI_TO_AUDITS_DIFF,
      paymentUrl: "https://www.provin.lv/lv/papildinajums/zz999",
    });
    for (const s of [d.subject, d.emailText, d.whatsappText]) {
      expect(s).not.toMatch(/[\u2013\u2014]/);
    }
    expect(d.emailText).toContain("PROVIN MINI");
  });

  it("apmaksāts pasūtījums ar derīgu e-pastu ir sūtāms; isDemo šeit netiek pārbaudīts", () => {
    expect(
      canNotifyClientOrder({ id: "cs_zz999", paymentStatus: "paid", customerEmail: "klients@example.com" }, "klients@example.com"),
    ).toBe(true);
    expect(canNotifyClientOrder({ id: "demo_order_zz999", paymentStatus: "paid" }, "klients@example.com")).toBe(true);
  });
});

describe("paziņojumu audits: zināma parāda vienības (produkts vēl nav labots)", () => {
  it("NOTIFY_KNOWN_DEBT_COUNT atbilst it.todo skaitam", () => {
    expect(NOTIFY_KNOWN_DEBT_COUNT).toBe(9);
  });

  it.todo("P1: b2bWalletTopupProductLabel Stripe rindā rāda IRISS, ne PROVIN (lib/b2b-wallet-topup-label.ts)");

  it("P1 repro: top-up Stripe nosaukumā joprojām ir IRISS", () => {
    expect(b2bWalletTopupProductLabel("lv")).toMatch(/IRISS/);
    expect(b2bWalletTopupProductLabel("en")).toMatch(/IRISS/);
  });

  it.todo("P2: B2B maka papildināšana izsauc admin «jauns pasūtījums» kanālus (app/api/webhooks/stripe/route.ts ~172)");

  it.todo("P2: rīta kopsavilkumam nav cron idempotences atslēgas atkārtotam izsaukumam (app/api/cron/morning-summary/route.ts)");

  it.todo("P2: notify-report-ready nav servera idempotences pret dubultu POST (lib/notify-report-ready-handler.ts)");

  it.todo("P2: Stripe webhook dedupe bez BLOB_READ_WRITE_TOKEN nav noturīgs starp instancēm (lib/stripe-webhook-dedupe-store.ts)");

  it.todo("P2: staff revoke/delete noņem sesijas, bet ne admin push abonementus (lib/staff-store.ts + lib/admin-push-store.ts)");

  it.todo("P2: canNotifyClientOrder nebloķē isDemo apmaksātus paraugus (lib/admin-notify-client-eligibility.ts)");

  it.todo("P3 lēmums Claude/Nils: review-ask e-pastos nav List-Unsubscribe / marketing opt-out");

  it.todo("P3 lēmums Claude/Nils: vai Stripe testa režīms un demo pasūtījumi vienmēr bloķē reālus klienta e-pastus");
});