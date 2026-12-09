/**
 * B2B partneru API: bez sesijas 401, validācija 400, bez ārējiem izsaukumiem.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ ok: true, retryAfterSec: 0 })),
}));
vi.mock("@/lib/turnstile", () => ({
  gatePartnerLoginTurnstile: vi.fn(async () => ({ ok: true as const })),
}));
vi.mock("@/lib/b2b-partner-auth", () => ({
  resolveActiveB2bPartner: vi.fn(async () => null),
  resolveActiveB2bPartnerProfile: vi.fn(async () => null),
}));
vi.mock("@/lib/b2b-partner-store", () => ({
  authenticateB2bPartner: vi.fn(),
  consumeB2bPartnerVerifyToken: vi.fn(async () => ({ ok: false })),
  createB2bPartnerLead: vi.fn(),
  requestB2bPartnerPasswordReset: vi.fn(async () => null),
  resendB2bPartnerVerifyToken: vi.fn(async () => null),
  completeB2bPartnerPasswordReset: vi.fn(async () => ({ ok: false })),
}));
vi.mock("@/lib/b2b-partner-password-reset-mail", () => ({
  dispatchPartnerPasswordResetEmail: vi.fn(async () => undefined),
}));
vi.mock("@/lib/b2b-partner-verify-mail", () => ({
  dispatchPartnerVerifyEmail: vi.fn(async () => undefined),
}));
vi.mock("@/lib/b2b-partner-server-session", () => ({
  writeB2bPartnerServerSession: vi.fn(),
  clearB2bPartnerServerSession: vi.fn(async () => undefined),
}));

function jsonPost(path: string, body: unknown): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.44" },
    body: JSON.stringify(body),
  });
}

describe("partner API bez sesijas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("GET /api/partner/me - 401", async () => {
    const { GET } = await import("@/app/api/partner/me/route");
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("PATCH /api/partner/me - 401", async () => {
    const { PATCH } = await import("@/app/api/partner/me/route");
    const res = await PATCH(jsonPost("/api/partner/me", { contactName: "Test" }));
    expect(res.status).toBe(401);
  });

  it("GET /api/partner/wallet - 401", async () => {
    const { GET } = await import("@/app/api/partner/wallet/route");
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("GET /api/partner/credits - 401", async () => {
    const { GET } = await import("@/app/api/partner/credits/route");
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("GET /api/partner/archive - 401", async () => {
    const { GET } = await import("@/app/api/partner/archive/route");
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("GET /api/partner/business-poga - 401", async () => {
    const { GET } = await import("@/app/api/partner/business-poga/route");
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("POST /api/partner/orders - 401", async () => {
    const { POST } = await import("@/app/api/partner/orders/route");
    const res = await POST(
      jsonPost("/api/partner/orders", { vin: "WBAFF41030L065449", plan: "business" }),
    );
    expect(res.status).toBe(401);
  });

  it("POST /api/partner/orders/bulk - 401", async () => {
    const { POST } = await import("@/app/api/partner/orders/bulk/route");
    const res = await POST(jsonPost("/api/partner/orders/bulk", { items: [] }));
    expect(res.status).toBe(401);
  });

  it("POST /api/partner/orders/bulk-check - 401", async () => {
    const { POST } = await import("@/app/api/partner/orders/bulk-check/route");
    const res = await POST(jsonPost("/api/partner/orders/bulk-check", { vins: ["WBAFF41030L065449"] }));
    expect(res.status).toBe(401);
  });

  it("POST /api/partner/me/email - 401", async () => {
    const { POST } = await import("@/app/api/partner/me/email/route");
    const res = await POST(jsonPost("/api/partner/me/email", { email: "tests@example.com" }));
    expect(res.status).toBe(401);
  });

  it("POST /api/partner/me/password - 401", async () => {
    const { POST } = await import("@/app/api/partner/me/password/route");
    const res = await POST(
      jsonPost("/api/partner/me/password", { currentPassword: "x", newPassword: "y" }),
    );
    expect(res.status).toBe(401);
  });

  it("GET /api/partner/wallet/raw/[orderId] - 401", async () => {
    const { GET } = await import("@/app/api/partner/wallet/raw/[orderId]/route");
    const res = await GET(new Request("http://localhost/x"), {
      params: Promise.resolve({ orderId: "ord_test_1" }),
    });
    expect(res.status).toBe(401);
  });

  it("GET /api/partner/invoice/[sessionId] - 401", async () => {
    const { GET } = await import("@/app/api/partner/invoice/[sessionId]/route");
    const res = await GET(new Request("http://localhost/x"), {
      params: Promise.resolve({ sessionId: "cs_test_session_1" }),
    });
    expect(res.status).toBe(401);
  });

  it("GET /api/partner/report/[sessionId] - 401", async () => {
    const { GET } = await import("@/app/api/partner/report/[sessionId]/route");
    const res = await GET(new Request("http://localhost/x"), {
      params: Promise.resolve({ sessionId: "cs_test_session_1" }),
    });
    expect(res.status).toBe(401);
  });
});

describe("partner API validācija (bez sesijas vai publiski)", () => {
  it("POST /api/partner/login: nederīgs JSON - 401", async () => {
    const { POST } = await import("@/app/api/partner/login/route");
    const res = await POST(
      new Request("http://localhost/api/partner/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.45" },
        body: "not-json",
      }),
    );
    expect(res.status).toBe(401);
  });

  it("POST /api/partner/lead: nederīgs JSON - 400", async () => {
    const { POST } = await import("@/app/api/partner/lead/route");
    const res = await POST(
      new Request("http://localhost/api/partner/lead", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.46" },
        body: "not-json",
      }),
    );
    expect(res.status).toBe(400);
  });

  it("POST /api/partner/verify: tukšs token - 400", async () => {
    const { POST } = await import("@/app/api/partner/verify/route");
    const res = await POST(jsonPost("/api/partner/verify", { token: "" }));
    expect(res.status).toBe(400);
  });

  it("POST /api/partner/password/forgot: nederīgs JSON - 200 ok (nenodot ārā kļūdu)", async () => {
    const { POST } = await import("@/app/api/partner/password/forgot/route");
    const res = await POST(
      new Request("http://localhost/api/partner/password/forgot", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.47" },
        body: "{",
      }),
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok?: boolean };
    expect(json.ok).toBe(true);
  });

  it("DELETE /api/partner/session: izlogošanās (mock)", async () => {
    const { DELETE } = await import("@/app/api/partner/session/route");
    const res = await DELETE();
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok?: boolean };
    expect(json.ok).toBe(true);
  });

  it("POST /api/partner/verify/resend: nederīgs JSON - 200 ok (nenodot ārā kļūdu)", async () => {
    const { POST } = await import("@/app/api/partner/verify/resend/route");
    const res = await POST(
      new Request("http://localhost/api/partner/verify/resend", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.48" },
        body: "{",
      }),
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok?: boolean };
    expect(json.ok).toBe(true);
  });

  it("POST /api/partner/password/reset: nederīgs JSON - 400", async () => {
    const { POST } = await import("@/app/api/partner/password/reset/route");
    const res = await POST(
      new Request("http://localhost/api/partner/password/reset", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.49" },
        body: "x",
      }),
    );
    expect(res.status).toBe(400);
  });
});