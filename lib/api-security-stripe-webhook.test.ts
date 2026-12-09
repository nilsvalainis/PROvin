import { afterEach, describe, expect, it, vi } from "vitest";

const constructEvent = vi.hoisted(() => vi.fn());

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    webhooks: { constructEvent: (...a: unknown[]) => constructEvent(...a) },
  }),
}));

vi.mock("@/lib/stripe-webhook-dedupe-store", () => ({
  tryBeginStripeEvent: vi.fn(async () => true),
  completeStripeEvent: vi.fn(async () => undefined),
  releaseStripeEvent: vi.fn(async () => undefined),
}));

import { headers } from "next/headers";
import { GET, POST } from "@/app/api/webhooks/stripe/route";

const WH_SECRET = "whsec_test_".padEnd(32, "x");

function post(body: string, sig?: string): Promise<Response> {
  const h = new Headers({ "content-type": "application/json" });
  if (sig) h.set("stripe-signature", sig);
  return POST(new Request("http://localhost/api/webhooks/stripe", { method: "POST", headers: h, body }));
}

describe("POST /api/webhooks/stripe", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    constructEvent.mockReset();
    vi.mocked(headers).mockResolvedValue(new Headers());
  });

  it("GET atgriež 405", async () => {
    const res = await GET();
    expect(res.status).toBe(405);
  });

  it("bez STRIPE_WEBHOOK_SECRET - 500", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    vi.mocked(headers).mockResolvedValue(new Headers({ "stripe-signature": "t=1,v1=x" }));
    expect((await post("{}")).status).toBe(500);
  });

  it("bez stripe-signature - 400", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", WH_SECRET);
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    expect((await post("{}")).status).toBe(400);
  });

  it("nederīgs paraksts - 400, constructEvent izmests", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", WH_SECRET);
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    constructEvent.mockImplementation(() => {
      throw new Error("No signatures found");
    });
    vi.mocked(headers).mockResolvedValue(new Headers({ "stripe-signature": "t=1,v1=bogus" }));
    const res = await post('{"id":"evt_1"}', "t=1,v1=bogus");
    expect(res.status).toBe(400);
    const json = (await res.json()) as { error?: string };
    expect(json.error ?? "").toContain("Webhook paraksts");
    expect(constructEvent).toHaveBeenCalled();
  });

  it("derīgs paraksts (mock) - 200 received, bez tīkla", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", WH_SECRET);
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    constructEvent.mockReturnValue({
      id: "evt_test_sec_1",
      type: "account.updated",
      data: { object: {} },
    });
    vi.mocked(headers).mockResolvedValue(new Headers({ "stripe-signature": "t=1,v1=ok" }));
    const res = await post("{}", "t=1,v1=ok");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true });
  });
});