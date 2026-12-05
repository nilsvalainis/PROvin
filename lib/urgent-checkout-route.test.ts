/**
 * «Steidzami» checkout (Nils 05.12): atsevišķa Stripe rinda, metadata, servera pārbaude (slēdzis, limits, fāze).
 * Stripe un pieejamība aizstāti - nekas netiek sūtīts.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  created: [] as Record<string, unknown>[],
  quotes: { audits: null, dealer: null } as Record<string, unknown>,
}));

vi.mock("@/lib/meta-capi", () => ({
  checkoutMetaClientFields: () => ({}),
  notifyMetaInitiateCheckout: async () => undefined,
  resolveInitiateCheckoutValueEur: () => 0,
  stripeMetaCapiMetadataFromRequest: () => ({}),
}));
vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    checkout: {
      sessions: {
        create: async (params: Record<string, unknown>) => {
          state.created.push(params);
          return { id: "cs_test_u", url: "https://checkout.stripe.test/u", amount_total: 0 };
        },
      },
    },
  }),
}));
vi.mock("@/lib/urgent-availability", () => ({
  getUrgentAvailability: async () => ({ quotes: state.quotes }),
}));

import { POST } from "@/app/api/checkout/test-pricing/route";

const VIN = "WBAFF41000L090020";
let ipSeq = 0;
function post(body: Record<string, unknown>): Promise<Response> {
  ipSeq += 1;
  return POST(
    new Request("http://localhost/api/checkout/test-pricing", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": `10.9.0.${ipSeq}` },
      body: JSON.stringify(body),
    }),
  );
}

const audits = { planId: "premium", locale: "lv", vin: VIN, withdrawalConsent: true, sourcePage: "home-pricing" };
const QA = { product: "audits", phase: "early", priceCents: 1999, deadlineIso: "2026-12-05T22:00:00.000Z" };
const QD = { product: "dealer", phase: "late", priceCents: 499, deadlineIso: "2026-12-06T10:00:00.000Z" };

type Created = { line_items: Array<Record<string, unknown>>; metadata: Record<string, string> };

beforeEach(() => {
  state.created.length = 0;
  state.quotes = { audits: QA, dealer: QD };
});

describe("Steidzami checkout", () => {
  it("bez «urgent» - viena rinda, nav urgent metadata", async () => {
    const res = await post(audits);
    expect(res.status).toBe(200);
    const c = state.created[0] as Created;
    expect(c.line_items).toHaveLength(1);
    expect(c.metadata.urgent).toBeUndefined();
  });

  it("audits + urgent: otra rinda «Steidzami - Šodien līdz 24:00» 19,99 € un metadata", async () => {
    const res = await post({ ...audits, urgent: true, urgentPhase: "early" });
    expect(res.status).toBe(200);
    const c = state.created[0] as Created;
    expect(c.line_items).toHaveLength(2);
    expect(c.line_items[1]).toEqual({
      price_data: { currency: "eur", product_data: { name: "Steidzami - Šodien līdz 24:00" }, unit_amount: 1999 },
      quantity: 1,
    });
    expect(c.metadata).toMatchObject({
      urgent: "1",
      urgentDeadlineIso: "2026-12-05T22:00:00.000Z",
      urgentPriceCents: "1999",
      checkout_line: "premium",
    });
  });

  it("dīlera dati + urgent EN: +4,99 € rinda angliski", async () => {
    const res = await post({ ...audits, planId: "dealer", locale: "en", dealerConsent: 1, urgent: true });
    expect(res.status).toBe(200);
    const c = state.created[0] as Created;
    expect(c.line_items[1]).toMatchObject({ price_data: { unit_amount: 499, product_data: { name: "Urgent - Tomorrow by 12:00" } } });
    expect(c.metadata.urgentPriceCents).toBe("499");
  });

  it("izslēgts vai limits pilns - 409, sesija netiek veidota (nevar apiet)", async () => {
    state.quotes = { audits: null, dealer: QD };
    const res = await post({ ...audits, urgent: true });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe("urgent_unavailable");
    expect(state.created).toHaveLength(0);
  });

  it("fāze mainījusies (pāri 18:00) - 409 urgent_changed", async () => {
    const res = await post({ ...audits, urgent: true, urgentPhase: "late" });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe("urgent_changed");
    expect(state.created).toHaveLength(0);
  });

  it("klients nevar iesmērēt urgent metadata bez «urgent» (servera atslēgas)", async () => {
    const res = await post({ ...audits, urgentPriceCents: "1", urgent: "1" });
    expect(res.status).toBe(200);
    const c = state.created[0] as Created;
    expect(c.line_items).toHaveLength(1);
    expect(c.metadata.urgent).toBeUndefined();
  });
});
