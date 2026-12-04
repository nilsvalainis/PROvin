/**
 * Publisko tokenu API maršruti: 404/401 bez enumerācijas, žurnāls bez pilna tokena.
 */
import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ ok: true, retryAfterSec: 0 }) }));

vi.mock("@/lib/b2b-partner-server-session", () => ({ writeB2bPartnerServerSession: async () => undefined }));
vi.mock("@/lib/b2b-partner-store", () => ({
  consumeB2bPartnerVerifyToken: async (token: string) =>
    token === `ver_${"a".repeat(64)}` ?
      { ok: true as const, partner: { id: "ptr_demo1", email: "a@piemers.lv", passwordHash: "h" } }
    : { ok: false as const, error: "invalid" as const },
}));
vi.mock("@/lib/b2b-partner-account", () => ({ toPublicPartner: (p: { id: string }) => p }));

const clientLinkState = vi.hoisted(() => ({
  record: null as Record<string, unknown> | null,
}));

vi.mock("@/lib/client-link-store", () => ({
  readClientLinkByToken: async () => clientLinkState.record,
  attachClientLinkCheckoutSession: async () => ({ ok: true }),
}));
vi.mock("@/lib/meta-capi", () => ({
  checkoutMetaClientFields: () => ({}),
  notifyMetaInitiateCheckout: async () => undefined,
  resolveInitiateCheckoutValueEur: () => 99.99,
  stripeMetaCapiMetadataFromRequest: () => ({}),
}));

const stripeThrows = vi.hoisted(() => ({ fail: false }));
vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    checkout: {
      sessions: {
        create: async () => {
          if (stripeThrows.fail) throw new Error("stripe_test_failure");
          return { url: "https://checkout.test/1" };
        },
      },
    },
  }),
}));

import { POST as partnerVerifyPOST } from "@/app/api/partner/verify/route";
import { POST as clientLinkCheckoutPOST } from "@/app/api/client-link/checkout/route";

function jsonPost(url: string, body: unknown): Request {
  return new Request(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

describe("partner verify API", () => {
  it("derīgs / nederīgs / nezināms tokens → vienāda invalid kļūda ārpus derīga formāta", async () => {
    const good = `ver_${"a".repeat(64)}`;
    expect((await partnerVerifyPOST(jsonPost("http://localhost/api/partner/verify", { token: good }))).status).toBe(200);

    for (const token of [`ver_${"b".repeat(64)}`, "ver_short", ""]) {
      const res = await partnerVerifyPOST(jsonPost("http://localhost/api/partner/verify", { token }));
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "invalid" });
    }
  });
});

describe("client-link checkout API", () => {
  afterEach(() => {
    stripeThrows.fail = false;
    clientLinkState.record = null;
  });

  it("nederīgs vai nezināms tokens → 404 not_found (tāds pats kļūdas kods)", async () => {
    const base = {
      email: "klients@piemers.lv",
      vin: "WBAFF41030L065449",
      withdrawalConsent: true,
    };
    const malformed = await clientLinkCheckoutPOST(
      jsonPost("http://localhost/api/client-link/checkout", { ...base, token: "abc" }),
    );
    expect(malformed.status).toBe(404);
    expect(await malformed.json()).toEqual({ error: "not_found" });

    const missing = await clientLinkCheckoutPOST(
      jsonPost("http://localhost/api/client-link/checkout", { ...base, token: "k".repeat(24) }),
    );
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "not_found" });
  });

  it("kļūdas žurnālā nesatur pieprasījuma tokenu", async () => {
    stripeThrows.fail = true;
    const secretToken = `tok_${"z".repeat(22)}`;
    clientLinkState.record = {
      status: "open",
      expiresAt: "2099-01-01T00:00:00.000Z",
      tokenHash: createHash("sha256").update(secretToken, "utf8").digest("hex"),
      createdAt: "2026-01-01T00:00:00.000Z",
      productName: "PROVIN AUDITS",
      amountCents: 9999,
      recipientChannel: "email",
      recipient: "",
      prefillVin: "",
      prefillListingUrl: "",
      require: { email: false, vin: false, listingUrl: false, phone: false },
    };

    const errSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await clientLinkCheckoutPOST(
      jsonPost("http://localhost/api/client-link/checkout", {
        token: secretToken,
        email: "a@b.lv",
        vin: "WBAFF41030L065449",
        withdrawalConsent: true,
      }),
    );
    expect(res.status).toBe(500);
    const logged = errSpy.mock.calls.map((c) => String(c[1] ?? c[0])).join("\n");
    expect(logged).not.toContain(secretToken);
    errSpy.mockRestore();
  });
});