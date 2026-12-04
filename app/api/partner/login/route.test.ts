import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { B2bPartnerRecord } from "@/lib/b2b-partner-account";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string, opts?: { maxAge?: number }) => {
      if (opts?.maxAge === 0 || value === "") jar.delete(name);
      else jar.set(name, value);
    },
    delete: (name: string) => {
      jar.delete(name);
    },
  }),
  headers: async () => new Headers(),
}));

const state = vi.hoisted(() => ({
  auth: vi.fn(),
}));

const PTR = "ptr_0123456789abcdef";
const partnerRecord = (): B2bPartnerRecord => ({
  id: PTR,
  companyName: "SIA Demo Auto",
  companyReg: "40103123456",
  companyAddress: "Rīga",
  contactName: "Jānis",
  email: "demo@salons.lv",
  phone: "+37120000001",
  passwordHash: "scrypt$testhash01",
  status: "active",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  emailVerifiedAt: "2026-01-01T00:00:00.000Z",
  emailVerifyHash: null,
  emailVerifyExpiresAt: null,
  emailVerifyPurpose: null,
  pendingEmail: null,
  passwordResetHash: null,
  passwordResetExpiresAt: null,
  dealerEnabled: true,
  prices: { business1: null, business10: null, dealer1: null, dealer10: null },
  walletPrices: { business: null, dealer_raw: null, dealer_pro: null },
  walletHiddenProducts: [],
  businessEmbed: { enabled: false, domains: [], displayName: "", logoOnDarkUrl: "", logoOnLightUrl: "", buttonTone: "light" },
  adminSeenAt: null,
  termsVersion: "2026-01",
  termsAcceptedAt: "2026-01-01T00:00:00.000Z",
});

vi.mock("@/lib/b2b-partner-store", () => ({
  authenticateB2bPartner: (...args: unknown[]) => state.auth(...args),
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ ok: true }) }));
vi.mock("@/lib/client-ip", () => ({ getClientIpFromRequest: () => "127.0.0.1" }));
vi.mock("@/lib/turnstile", () => ({
  gatePartnerLoginTurnstile: async () => ({ ok: true as const }),
}));

function loginRequest(body: Record<string, unknown>): Request {
  return new Request("http://localhost/api/partner/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/partner/login", () => {
  beforeEach(() => {
    jar.clear();
    state.auth.mockReset();
    vi.stubEnv("NODE_ENV", "development");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("ieraksta sesijas sīkdatni un atgriež partnera profilu", async () => {
    state.auth.mockResolvedValueOnce({ ok: true, partner: partnerRecord() });
    const { POST } = await import("@/app/api/partner/login/route");
    const res = await POST(loginRequest({ email: "demo@salons.lv", password: "Salon8xx", turnstileToken: "ok" }));
    expect(res.status).toBe(200);
    const data = (await res.json()) as { ok: boolean; partner: { email: string } };
    expect(data.ok).toBe(true);
    expect(data.partner.email).toBe("demo@salons.lv");
    expect(jar.has("provin_b2b_partner")).toBe(true);
  });

  it("nepareizie dati -> 401", async () => {
    state.auth.mockResolvedValueOnce({ ok: false, error: "invalid" });
    const { POST } = await import("@/app/api/partner/login/route");
    const res = await POST(loginRequest({ email: "x@y.lv", password: "bad" }));
    expect(res.status).toBe(401);
    expect(jar.has("provin_b2b_partner")).toBe(false);
  });

  it("neapstiprināts e-pasts -> 403", async () => {
    state.auth.mockResolvedValueOnce({ ok: false, error: "unverified" });
    const { POST } = await import("@/app/api/partner/login/route");
    const res = await POST(loginRequest({ email: "x@y.lv", password: "bad" }));
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: string }).error).toBe("email_unverified");
  });
});

describe("partner session derīgums pēc login", () => {
  beforeEach(() => {
    jar.clear();
    vi.stubEnv("NODE_ENV", "development");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("beigusies sīkdatne -> /api/partner/me unauthorized", async () => {
    const secret = "provin-local-dev-secret-min-16-chars";
    const exp = Date.now() - 60_000;
    const payload = Buffer.from(
      JSON.stringify({ partnerId: PTR, email: "demo@salons.lv", exp }),
      "utf8",
    ).toString("base64url");
    const sig = createHmac("sha256", secret).update(payload).digest("hex");
    jar.set("provin_b2b_partner", `${payload}.${sig}`);

    const { GET } = await import("@/app/api/partner/me/route");
    const res = await GET();
    expect(res.status).toBe(401);
  });
});