/**
 * POST /api/checkout/upsell: piepirkuma Stripe sesija pēc tokena (viss mockots).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const TOKEN = "a".repeat(32);
const PARENT = "cs_test_parent_upsell";
const TEST_VIN = "WBATEST0000000001";

const offerBase = {
  token: TOKEN,
  kind: "mini_to_audit" as const,
  chargeCents: 6000,
  priorCents: 1999,
  targetCents: 7999,
  targetLine: "audit" as const,
  createdAt: "2026-01-01T00:00:00.000Z",
  expiresAt: "2030-01-01T00:00:00.000Z",
  status: "open" as const,
};

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ ok: true, retryAfterSec: 60 })),
}));
vi.mock("@/lib/meta-capi", () => ({
  checkoutMetaClientFields: () => ({}),
  notifyMetaInitiateCheckout: vi.fn(async () => undefined),
  resolveInitiateCheckoutValueEur: (_t: number | null, fallback: number) => fallback / 100,
  stripeMetaCapiMetadataFromRequest: () => ({}),
}));
vi.mock("@/lib/order-upsell-store", () => ({
  readUpsellByToken: vi.fn(),
}));
vi.mock("@/lib/admin-orders", () => ({
  getCheckoutSessionDetail: vi.fn(),
}));
vi.mock("@/lib/order-upsell-checkout", () => ({
  createOrderUpsellCheckoutSession: vi.fn(async () => ({
    url: "https://checkout.stripe.test/upsell",
    stripeSessionId: "cs_test_upsell",
    amountTotal: 6000,
  })),
}));
vi.mock("@/lib/dealer-data-availability", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/dealer-data-availability")>();
  return {
    ...actual,
    dealerDataUnavailableForVin: vi.fn(actual.dealerDataUnavailableForVin),
  };
});

import { readUpsellByToken } from "@/lib/order-upsell-store";
import { getCheckoutSessionDetail } from "@/lib/admin-orders";
import { createOrderUpsellCheckoutSession } from "@/lib/order-upsell-checkout";
import {
  DEALER_DATA_UNAVAILABLE_MAKES,
  dealerDataUnavailableForVin,
} from "@/lib/dealer-data-availability";
import { POST } from "@/app/api/checkout/upsell/route";

function post(body: Record<string, unknown>, ip = "10.50.0.1"): Promise<Response> {
  return POST(
    new Request("https://www.provin.lv/api/checkout/upsell", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(readUpsellByToken).mockResolvedValue({
    state: "ok",
    parentSessionId: PARENT,
    offer: offerBase,
  });
  vi.mocked(getCheckoutSessionDetail).mockResolvedValue({
    vin: TEST_VIN,
    phone: "+37120000001",
    customerEmail: "klients@example.test",
    customerDetailsEmail: null,
  } as Awaited<ReturnType<typeof getCheckoutSessionDetail>>);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/checkout/upsell", () => {
  it("nederīgs token - 404", async () => {
    const res = await post({ token: "pārāk-īss" });
    expect(res.status).toBe(404);
    expect(createOrderUpsellCheckoutSession).not.toHaveBeenCalled();
  });

  it("piedāvājums aizstāts - 410", async () => {
    vi.mocked(readUpsellByToken).mockResolvedValue({ state: "replaced" });
    expect((await post({ token: TOKEN })).status).toBe(410);
  });

  it("jau apmaksāts - 409", async () => {
    vi.mocked(readUpsellByToken).mockResolvedValue({
      state: "ok",
      parentSessionId: PARENT,
      offer: { ...offerBase, status: "paid" },
    });
    expect((await post({ token: TOKEN })).status).toBe(409);
  });

  it("beidzies termiņš - 410", async () => {
    vi.mocked(readUpsellByToken).mockResolvedValue({
      state: "ok",
      parentSessionId: PARENT,
      offer: { ...offerBase, expiresAt: "2020-01-01T00:00:00.000Z" },
    });
    expect((await post({ token: TOKEN })).status).toBe(410);
  });

  it("nav e-pasta vecākajā pasūtījumā - 400", async () => {
    vi.mocked(getCheckoutSessionDetail).mockResolvedValue({
      vin: TEST_VIN,
      phone: null,
      customerEmail: null,
      customerDetailsEmail: null,
    } as Awaited<ReturnType<typeof getCheckoutSessionDetail>>);
    expect((await post({ token: TOKEN })).status).toBe(400);
  });

  it("MINI uz dīlera datiem bez piekrišanas - 400", async () => {
    vi.mocked(readUpsellByToken).mockResolvedValue({
      state: "ok",
      parentSessionId: PARENT,
      offer: { ...offerBase, kind: "mini_to_dealer", targetLine: "dealer" },
    });
    const res = await post({ token: TOKEN, dealerConsent: false });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe("dealer_consent_required");
  });

  it("Volvo dīlera piepirkums nav pieejams - 409", async () => {
    vi.mocked(readUpsellByToken).mockResolvedValue({
      state: "ok",
      parentSessionId: PARENT,
      offer: { ...offerBase, kind: "mini_to_dealer", targetLine: "dealer" },
    });
    vi.mocked(dealerDataUnavailableForVin).mockReturnValue(DEALER_DATA_UNAVAILABLE_MAKES[0]!);
    const res = await post({ token: TOKEN, dealerConsent: 1 });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe("dealer_unavailable_make");
  });

  it("derīgs piepirkums izveido Stripe sesiju un atgriež url", async () => {
    const res = await post({ token: TOKEN, lang: "lv" });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { url: string };
    expect(json.url).toContain("checkout.stripe.test");
    expect(createOrderUpsellCheckoutSession).toHaveBeenCalledWith(
      expect.objectContaining({
        token: TOKEN,
        parentSessionId: PARENT,
        email: "klients@example.test",
        chargeCents: 6000,
      }),
    );
  });

  it("bez STRIPE atslēgas createOrderUpsellCheckoutSession met - 500 stripe_config", async () => {
    vi.mocked(createOrderUpsellCheckoutSession).mockRejectedValueOnce(new Error("STRIPE_SECRET_KEY nav"));
    const res = await post({ token: TOKEN });
    expect(res.status).toBe(500);
    expect(((await res.json()) as { error: string }).error).toBe("stripe_config");
  });
});