import { beforeEach, describe, expect, it, vi } from "vitest";

const constructEvent = vi.fn();
const stripeMock = { webhooks: { constructEvent } };

vi.mock("@/lib/stripe", () => ({
  getStripe: () => stripeMock,
}));

vi.mock("@/lib/stripe-webhook-dedupe-store", () => ({
  tryBeginStripeEvent: async () => true,
  completeStripeEvent: async () => undefined,
  releaseStripeEvent: async () => undefined,
}));

const requestHeaders = new Headers();
vi.mock("next/headers", () => ({
  headers: async () => requestHeaders,
}));

const { POST, GET } = await import("@/app/api/webhooks/stripe/route");

describe("/api/webhooks/stripe paraksts", () => {
  beforeEach(() => {
    constructEvent.mockReset();
    requestHeaders.delete("stripe-signature");
    vi.unstubAllEnvs();
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_test_secret_0123456789");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_0123456789");
  });

  it("GET atgriež 405", async () => {
    const res = await GET();
    expect(res.status).toBe(405);
  });

  it("POST bez stripe-signature galvenes atgriež 400", async () => {
    const res = await POST(
      new Request("https://www.provin.lv/api/webhooks/stripe", { method: "POST", body: "{}" }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toMatchObject({ error: "Nav stripe-signature" });
    expect(constructEvent).not.toHaveBeenCalled();
  });

  it("POST ar nepareizu parakstu atgriež 400", async () => {
    constructEvent.mockImplementation(() => {
      throw new Error("No signatures found matching the expected signature");
    });
    requestHeaders.set("stripe-signature", "t=1,v1=deadbeef");
    const res = await POST(
      new Request("https://www.provin.lv/api/webhooks/stripe", {
        method: "POST",
        body: "{}",
      }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(String(body.error)).toMatch(/Webhook paraksts/i);
  });

  it("bez STRIPE_WEBHOOK_SECRET atgriež 500", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    requestHeaders.set("stripe-signature", "t=1,v1=abc");
    const res = await POST(
      new Request("https://www.provin.lv/api/webhooks/stripe", {
        method: "POST",
        body: "{}",
      }),
    );
    expect(res.status).toBe(500);
    expect(constructEvent).not.toHaveBeenCalled();
  });
});