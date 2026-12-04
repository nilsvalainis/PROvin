/**
 * Ceļu mock: checkout, B2B login, kontaktforma (bez Stripe/SMTP prod; tikai žurnāla uzvedība).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { logOutputContainsSensitiveTestData } from "@/lib/log-hygiene-scan";
import { newClientLinkToken } from "@/lib/client-link-crypto";

const linkState = vi.hoisted(() => ({
  stripeThrows: null as null | (() => never),
  smtpThrows: null as null | (() => never),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ ok: true, retryAfterSec: 0 }),
}));

vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    checkout: {
      sessions: {
        create: async () => {
          if (linkState.stripeThrows) linkState.stripeThrows();
          return { id: "cs_test_1", url: "https://checkout.stripe.test/1", amount_total: 9999 };
        },
      },
    },
  }),
}));

vi.mock("@/lib/client-link-store", () => ({
  readClientLinkByToken: async () => ({
    tokenHash: "a".repeat(64),
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
    status: "open" as const,
    productName: "PROVIN tests",
    amountCents: 9999,
    recipientChannel: "email" as const,
    recipient: "admin@example.com",
    prefillVin: "",
    prefillListingUrl: "",
    require: { vin: true, email: true, phone: false, listingUrl: false },
    lang: "lv" as const,
  }),
  attachClientLinkCheckoutSession: async () => undefined,
}));

vi.mock("@/lib/meta-capi", () => ({
  checkoutMetaClientFields: () => ({}),
  notifyMetaInitiateCheckout: async () => undefined,
  resolveInitiateCheckoutValueEur: () => 99.99,
  stripeMetaCapiMetadataFromRequest: () => ({}),
}));

vi.mock("@/lib/turnstile", () => ({
  gatePartnerLoginTurnstile: async () => ({ ok: true as const }),
}));

vi.mock("@/lib/b2b-partner-store", () => ({
  authenticateB2bPartner: async () => ({ ok: false as const, error: "invalid" as const }),
}));

vi.mock("@/lib/b2b-partner-server-session", () => ({
  writeB2bPartnerServerSession: async () => undefined,
}));

vi.mock("@/lib/provin-select-flags", () => ({
  isProvinSelectPublic: () => true,
}));

vi.mock("@/lib/notify", () => ({
  getAdminOrderNotifyEmail: () => "admin@example.com",
}));

vi.mock("@/lib/email/send-transactional", () => ({
  isSmtpConfigured: () => true,
  sendProvinSelectConsultationLeadEmail: async () => {
    if (linkState.smtpThrows) linkState.smtpThrows();
  },
}));

import { POST as clientLinkCheckoutPOST } from "@/app/api/client-link/checkout/route";
import { POST as partnerLoginPOST } from "@/app/api/partner/login/route";
import { POST as provinSelectPOST } from "@/app/api/provin-select-consultation/route";

describe("log-hygiene routes: kļūdu žurnāli", () => {
  afterEach(() => {
    linkState.stripeThrows = null;
    linkState.smtpThrows = null;
    vi.restoreAllMocks();
  });

  it("B2B partneru login neveiksmē nelogo uz serveri", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await partnerLoginPOST(
      new Request("http://localhost/api/partner/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "partner@example.com",
          password: "Slepena123",
          turnstileToken: "ok",
        }),
      }),
    );
    expect(res.status).toBe(401);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("client-link checkout: Stripe kļūdas žurnālā nonāk Error ar testa e-pastu (jāmaskē nākotnē)", async () => {
    const SENSITIVE = "test+checkout@example.com";
    linkState.stripeThrows = () => {
      throw new Error(`Stripe session create failed for ${SENSITIVE}`);
    };
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const token = newClientLinkToken();
    const res = await clientLinkCheckoutPOST(
      new Request("http://localhost/api/client-link/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          email: SENSITIVE,
          vin: "WBAFF41030L065449",
          withdrawalConsent: true,
        }),
      }),
    );
    expect(res.status).toBe(500);
    expect(errorSpy).toHaveBeenCalled();
    expect(logOutputContainsSensitiveTestData(errorSpy.mock.calls.flat())).toBe(true);
  });

  it("PROVIN Select konsultācija: SMTP kļūdas žurnālā nonāk Error ar testa e-pastu (jāmaskē nākotnē)", async () => {
    const SENSITIVE = "janis@example.lv";
    linkState.smtpThrows = () => {
      throw new Error(`SMTP rejected RCPT TO:<${SENSITIVE}>`);
    };
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await provinSelectPOST(
      new Request("http://localhost/api/provin-select-consultation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Testa Klient",
          email: SENSITIVE,
          phone: "+37129123456",
          message: "Šis ir pietiekami garš ziņojums testam ar saturiski.",
        }),
      }),
    );
    expect(res.status).toBe(500);
    expect(errorSpy).toHaveBeenCalled();
    expect(logOutputContainsSensitiveTestData(errorSpy.mock.calls.flat())).toBe(true);
  });
});