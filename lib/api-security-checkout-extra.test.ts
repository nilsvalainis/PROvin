/**
 * Papildu checkout maršruti: topup, upsell, mini-csdd. Bez Stripe/CSDD tīkla.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ ok: true, retryAfterSec: 0 })),
}));
vi.mock("@/lib/b2b-partner-auth", () => ({
  resolveActiveB2bPartner: vi.fn(async () => null),
}));
vi.mock("@/lib/csdd-tech-data-counted", () => ({
  fetchCsddTechDataCounted: vi.fn(async () => ({ found: true, data: {} })),
}));
vi.mock("@/lib/order-upsell-store", () => ({
  readUpsellByToken: vi.fn(async () => ({ state: "missing" as const })),
}));

const VIN = "WBAFF41030L065449";

function jsonPost(path: string, body: unknown): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.60" },
    body: JSON.stringify(body),
  });
}

describe("checkout papildmaršruti", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("POST /api/checkout/partner/topup: bez sesijas - 401", async () => {
    const { POST } = await import("@/app/api/checkout/partner/topup/route");
    const res = await POST(jsonPost("/api/checkout/partner/topup", { amountCents: 5000, locale: "lv" }));
    expect(res.status).toBe(401);
  });

  it("POST /api/checkout/upsell: nederīgs JSON - 400", async () => {
    const { POST } = await import("@/app/api/checkout/upsell/route");
    const res = await POST(
      new Request("http://localhost/api/checkout/upsell", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.61" },
        body: "not-json",
      }),
    );
    expect(res.status).toBe(400);
  });

  it("POST /api/checkout/upsell: tukšs token - 404", async () => {
    const { POST } = await import("@/app/api/checkout/upsell/route");
    const res = await POST(jsonPost("/api/checkout/upsell", { token: "", lang: "lv" }));
    expect(res.status).toBe(404);
  });

  it("POST /api/checkout/mini-csdd: īss VIN atgriež normal (bez CSDD izsaukuma)", async () => {
    const { fetchCsddTechDataCounted } = await import("@/lib/csdd-tech-data-counted");
    const { POST } = await import("@/app/api/checkout/mini-csdd/route");
    const res = await POST(jsonPost("/api/checkout/mini-csdd", { vin: "X" }));
    expect(res.status).toBe(200);
    const json = (await res.json()) as { variant?: string };
    expect(json.variant).toBe("normal");
    expect(fetchCsddTechDataCounted).not.toHaveBeenCalled();
  });

  it("POST /api/checkout/mini-csdd: derīgs VIN izmanto mock (nekas ārējs)", async () => {
    const { fetchCsddTechDataCounted } = await import("@/lib/csdd-tech-data-counted");
    const { POST } = await import("@/app/api/checkout/mini-csdd/route");
    const res = await POST(jsonPost("/api/checkout/mini-csdd", { vin: VIN }));
    expect(res.status).toBe(200);
    expect(fetchCsddTechDataCounted).toHaveBeenCalled();
  });
});