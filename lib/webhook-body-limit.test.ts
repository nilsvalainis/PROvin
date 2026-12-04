/**
 * Stripe / Dropbox webhook ierobežots raw body (bez reāla Stripe/Dropbox tīkla).
 */
import { createHmac } from "node:crypto";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { REQUEST_BODY_LIMIT_WEBHOOK_RAW_BYTES } from "@/lib/read-request-body-limited";

const constructEvent = vi.fn();

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "stripe-signature": "v1_test_sig" }),
}));
vi.mock("next/server", async (orig) => {
  const mod = await orig<typeof import("next/server")>();
  return { ...mod, after: (fn: () => unknown) => void fn() };
});
vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    webhooks: { constructEvent },
  }),
}));
vi.mock("@/lib/stripe-webhook-dedupe-store", () => ({
  completeStripeEvent: async () => undefined,
  releaseStripeEvent: async () => undefined,
  tryBeginStripeEvent: async () => true,
}));
vi.mock("@/lib/admin-unpaid-orders", () => ({
  invalidateUnpaidCheckoutListCache: () => undefined,
}));
vi.mock("@/lib/iriss-pavadzimes-store", () => ({
  runIrissPavadzimesDropboxSync: async () => undefined,
}));
vi.mock("@/lib/iriss-autoparks-dropbox-sync", () => ({
  runAutoparksDropboxSync: async () => ({ ok: true }),
}));

describe("webhook raw body limits", () => {
  let stripePOST: (req: Request) => Promise<Response>;
  let dropboxPOST: (req: Request) => Promise<Response>;

  beforeAll(async () => {
    ({ POST: stripePOST } = await import("@/app/api/webhooks/stripe/route"));
    ({ POST: dropboxPOST } = await import("@/app/api/webhooks/dropbox-pavadzimes/route"));
  }, 20_000);

  afterEach(() => {
    constructEvent.mockReset();
    vi.unstubAllEnvs();
  });

  it("Stripe: > 1 MB -> 413, constructEvent netiek izsaukts", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_test");
    constructEvent.mockImplementation(() => {
      throw new Error("should not run");
    });
    const oversize = REQUEST_BODY_LIMIT_WEBHOOK_RAW_BYTES + 50_000;
    const res = await stripePOST(
      new Request("http://localhost/api/webhooks/stripe", {
        method: "POST",
        headers: {
          "Content-Length": String(oversize),
          "Content-Type": "application/json",
        },
        body: "{}",
      }),
    );
    expect(res.status).toBe(413);
    expect(constructEvent).not.toHaveBeenCalled();
  });

  it("Stripe: zem griesta raw ķermenis nonāk constructEvent nemainīts", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_test");
    const payload = '{"id":"evt_zz999","type":"checkout.session.expired"}';
    constructEvent.mockImplementation((raw: string) => {
      expect(raw).toBe(payload);
      return { id: "evt_zz999", type: "checkout.session.expired" };
    });
    const res = await stripePOST(
      new Request("http://localhost/api/webhooks/stripe", {
        method: "POST",
        body: payload,
      }),
    );
    expect(res.status).toBe(200);
    expect(constructEvent).toHaveBeenCalledOnce();
  });

  it("Dropbox: > 1 MB -> 413", async () => {
    vi.stubEnv("DROPBOX_APP_SECRET", "dbx-secret-test");
    const res = await dropboxPOST(
      new Request("http://localhost/api/webhooks/dropbox-pavadzimes", {
        method: "POST",
        headers: { "Content-Length": String(REQUEST_BODY_LIMIT_WEBHOOK_RAW_BYTES + 1) },
        body: "{}",
      }),
    );
    expect(res.status).toBe(413);
  });

  it("Dropbox: derīgs paraksts ar ierobežotu raw body", async () => {
    const secret = "dbx-secret-test";
    vi.stubEnv("DROPBOX_APP_SECRET", secret);
    const payload = '{"delta":{"users":[]}}';
    const sig = createHmac("sha256", secret).update(payload, "utf8").digest("hex");
    const res = await dropboxPOST(
      new Request("http://localhost/api/webhooks/dropbox-pavadzimes", {
        method: "POST",
        headers: { "X-Dropbox-Signature": sig },
        body: payload,
      }),
    );
    expect(res.status).toBe(200);
  });
});