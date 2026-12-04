import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createB2bDemoTenantWithOwner,
  createMemoryB2bDemoRepository,
  setB2bDemoRepositoryForTests,
} from "@/lib/b2b-demo-store";
import { B2B_DEMO_SESSION_COOKIE } from "@/lib/b2b-demo-session-token";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string, opts?: { maxAge?: number }) => {
      if (opts?.maxAge === 0 || value === "") jar.delete(name);
      else jar.set(name, value);
    },
  }),
  headers: async () => new Headers(),
}));

vi.mock("@/lib/b2b-demo-seed", () => ({ ensureB2bDemoSeed: async () => ({ seeded: false, email: null }) }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ ok: true }) }));
vi.mock("@/lib/client-ip", () => ({ getClientIpFromRequest: () => "127.0.0.1" }));

function loginRequest(email: string, password: string): Request {
  return new Request("http://localhost/api/b2b-demo/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
}

describe("POST /api/b2b-demo/login", () => {
  beforeEach(async () => {
    jar.clear();
    vi.stubEnv("NODE_ENV", "development");
    const repo = createMemoryB2bDemoRepository();
    setB2bDemoRepositoryForTests(repo);
    await createB2bDemoTenantWithOwner(
      {
        name: "Demo salons",
        slug: "demo-salon",
        ownerEmail: "owners@demo.lv",
        ownerName: "Īpašnieks",
        ownerPassword: "demo-pass-99",
      },
      repo,
    );
  });

  afterEach(() => {
    setB2bDemoRepositoryForTests(null);
    vi.unstubAllEnvs();
  });

  it("derīgi dati ieraksta sesijas sīkdatni", async () => {
    const { POST } = await import("@/app/api/b2b-demo/login/route");
    const res = await POST(loginRequest("owners@demo.lv", "demo-pass-99"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; tenantId: string; role: string };
    expect(body.ok).toBe(true);
    expect(body.tenantId).toMatch(/^tnt_/);
    expect(jar.has(B2B_DEMO_SESSION_COOKIE)).toBe(true);
  });

  it("nepareiza parole -> 401", async () => {
    const { POST } = await import("@/app/api/b2b-demo/login/route");
    const res = await POST(loginRequest("owners@demo.lv", "wrong-password"));
    expect(res.status).toBe(401);
    expect(jar.has(B2B_DEMO_SESSION_COOKIE)).toBe(false);
  });
});

describe("b2b-demo sesijas derīgums", () => {
  beforeEach(() => {
    jar.clear();
    vi.stubEnv("NODE_ENV", "development");
    setB2bDemoRepositoryForTests(createMemoryB2bDemoRepository());
  });
  afterEach(() => {
    setB2bDemoRepositoryForTests(null);
    vi.unstubAllEnvs();
  });

  it("beigusies sīkdatne -> /api/b2b-demo/me unauthorized", async () => {
    const secret = "provin-local-dev-secret-min-16-chars";
    const exp = Date.now() - 60_000;
    const payload = Buffer.from(
      JSON.stringify({
        tenantId: "tnt_0123456789abcde",
        userId: "usr_0123456789abcde",
        email: "a@demo.lv",
        role: "owner",
        exp,
      }),
      "utf8",
    ).toString("base64url");
    const sig = createHmac("sha256", secret).update(payload).digest("hex");
    jar.set(B2B_DEMO_SESSION_COOKIE, `${payload}.${sig}`);

    const { GET } = await import("@/app/api/b2b-demo/me/route");
    const res = await GET();
    expect(res.status).toBe(401);
  });
});