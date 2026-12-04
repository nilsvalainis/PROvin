/**
 * CSRF / sesiju API drošības katalogs un izvēles maršrutu uzvedība (mock DB/Redis).
 */
import fs from "node:fs";
import path from "node:path";
import { createHmac } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import middleware from "../middleware";

vi.mock("next-intl/middleware", () => ({ default: () => () => NextResponse.next() }));

const SECRET = "test-admin-secret-0123456789";
const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Katalogā: kur middleware / helper jau pārbauda Origin. */
const CSRF_MIDDLEWARE_PREFIXES = ["/api/admin/", "/api/partner/", "/api/b2b-demo/"] as const;

/** Sīkdatņu sesijas zonas ar mutējošiem maršrutiem (apraksts testiem). */
const SESSION_COOKIE_ZONES = [
  { name: "admin + staff", cookie: "provin_admin_session / provin_staff_session", gate: "/api/admin/" },
  { name: "B2B partneris", cookie: "provin_b2b_partner", gate: "/api/partner/" },
  { name: "B2B demo", cookie: "iriss_b2b_demo_session", gate: "/api/b2b-demo/" },
  { name: "paldies / rēķins", cookie: "provin_thanks_session", gate: "middleware /paldies + /api/invoice/download" },
  { name: "Business poga", cookie: "pvb_*", gate: "/b/p/ redirect" },
] as const;

function sessionCookie(exp = Date.now() + 60_000): string {
  const payload = Buffer.from(JSON.stringify({ typ: "admin", exp }), "utf8").toString("base64url");
  const sig = createHmac("sha256", SECRET).update(payload).digest("hex");
  return `provin_admin_session=${payload}.${sig}`;
}

function apiReq(
  url: string,
  init: { cookie?: string; method?: string; origin?: string; referer?: string } = {},
): NextRequest {
  const u = new URL(url);
  const headers: Record<string, string> = { host: u.host, "x-forwarded-proto": "https" };
  if (init.cookie) headers.cookie = init.cookie;
  if (init.origin) headers.origin = init.origin;
  if (init.referer) headers.referer = init.referer;
  return new NextRequest(u, { method: init.method ?? "GET", headers });
}

function collectRouteFiles(dir: string, base = dir): string[] {
  const out: string[] = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) collectRouteFiles(full, base).forEach((f) => out.push(f));
    else if (name === "route.ts") out.push(path.relative(base, full).replace(/\\/g, "/"));
  }
  return out;
}

function apiPathFromRelative(rel: string): string {
  const without = rel.replace(/\/route\.ts$/, "");
  return `/api/${without}`;
}

function routeExportsMutatingMethod(source: string): string[] {
  const found: string[] = [];
  for (const m of MUTATING) {
    if (new RegExp(`export\\s+async\\s+function\\s+${m}\\b`).test(source)) found.push(m);
  }
  return found;
}

const updatePartner = vi.fn(async () => ({ ok: true }));
vi.mock("@/lib/b2b-partner-store", () => ({
  updateB2bPartner: () => updatePartner(),
}));
vi.mock("@/lib/b2b-partner-auth", () => ({
  resolveActiveB2bPartnerProfile: async () => ({
    id: "prt_test0001",
    email: "partneris@piemers.lv",
    companyName: "SIA Piemers",
    companyReg: "40000000000",
    companyAddress: "Rīga",
    contactName: "Tests",
    phone: "+37120000000",
    status: "active",
    createdAt: "2020-01-01T00:00:00.000Z",
    updatedAt: "2020-01-01T00:00:00.000Z",
    emailVerifiedAt: "2020-01-01T00:00:00.000Z",
    pendingEmail: null,
    dealerEnabled: false,
    prices: { business1: null, business10: null, dealer1: null, dealer10: null },
    walletPrices: {},
    walletHiddenProducts: [],
    businessEmbed: { enabled: false, domains: [], logoUrl: null },
    termsVersion: "1",
    termsAcceptedAt: "2020-01-01T00:00:00.000Z",
  }),
  resolveActiveB2bPartner: async () => null,
}));

const healthReport = vi.fn(async () => ({ ok: true, platforms: [] }));
vi.mock("@/lib/iriss-listings-session-health", () => ({
  getIrissPlatformHealthReport: () => healthReport(),
}));
vi.mock("@/lib/staff-auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/staff-auth")>();
  return {
    ...actual,
    requireIrissSectionApi: async () => ({
      ok: true,
      actor: { kind: "staff", user: { sections: ["sludinajumi"] }, sessionId: "ses_test" },
    }),
  };
});

const loginSid = "ses_JSON_LEAK_GUARD_01";
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ ok: true, retryAfterSec: 0 }) }));
vi.mock("@/lib/admin-login-guard-store", () => ({
  readAdminLoginGuard: async () => ({ allowed: true, delayMs: 0, retryAfterSec: 0 }),
  clearAdminLoginGuard: async () => undefined,
  noteAdminLoginFailure: async () => undefined,
}));
vi.mock("@/lib/staff-store", () => ({
  appendStaffAudit: async () => undefined,
  authenticateStaffPassword: async () => ({
    ok: true,
    user: { id: "usr_test0001", role: "logistics", sections: ["logistika"], totpEnabled: false },
  }),
  createStaffSession: async () => ({
    session: { id: loginSid, expiresAt: new Date(Date.now() + 86400000).toISOString() },
  }),
  envAdminId: () => "env_admin",
  STAFF_LOGIN_MAX_ATTEMPTS: 10,
  STAFF_LOGIN_WINDOW_MS: 60000,
}));

const cookieJar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name)! } : undefined),
    set: (name: string, value: string, opts?: { maxAge?: number }) => {
      if (opts?.maxAge === 0 || value === "") cookieJar.delete(name);
      else cookieJar.set(name, value);
    },
    delete: (name: string) => cookieJar.delete(name),
  }),
  headers: async () => new Headers(),
}));

describe("API maršrutu katalogs (sesija + mutācija)", () => {
  const apiRoot = path.join(process.cwd(), "app/api");
  const files = collectRouteFiles(apiRoot);

  it("session zonas ir dokumentētas", () => {
    expect(SESSION_COOKIE_ZONES.length).toBeGreaterThanOrEqual(4);
    expect(SESSION_COOKIE_ZONES.map((z) => z.gate)).toContain("/api/admin/");
  });

  it("atrodam mutējošus app/api maršrutus ar sesijas tipu", () => {
    const mutating: { path: string; methods: string[] }[] = [];
    for (const rel of files) {
      const abs = path.join(apiRoot, rel);
      const src = fs.readFileSync(abs, "utf8");
      const methods = routeExportsMutatingMethod(src);
      if (methods.length === 0) continue;
      mutating.push({ path: apiPathFromRelative(rel), methods });
    }
    expect(mutating.some((r) => r.path.startsWith("/api/admin/"))).toBe(true);
    expect(mutating.some((r) => r.path.startsWith("/api/partner/"))).toBe(true);
    expect(mutating.some((r) => r.path.startsWith("/api/b2b-demo/"))).toBe(true);
  });

  it("b2b-demo un partner ir middleware CSRF sarakstā", () => {
    expect(CSRF_MIDDLEWARE_PREFIXES).toContain("/api/b2b-demo/");
    expect(CSRF_MIDDLEWARE_PREFIXES.some((p) => "/api/b2b-demo/orders".startsWith(p))).toBe(true);
  });
});

describe("middleware CSRF partneriem", () => {
  beforeEach(() => {
    vi.stubEnv("ADMIN_SECRET", SECRET);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("POST /api/partner/orders ar svešu Origin → 403", async () => {
    const res = await middleware(
      apiReq("https://www.provin.lv/api/partner/orders", {
        method: "POST",
        cookie: sessionCookie(),
        origin: "https://evil.example",
      }),
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "forbidden origin" });
  });

  it("GET /api/partner/me bez Origin → caur middleware (ne CSRF)", async () => {
    const res = await middleware(apiReq("https://www.provin.lv/api/partner/me", { method: "GET" }));
    expect(res.status).toBe(200);
  });

  it("POST /api/partner/login ar derīgu Origin → caur (login ir atvērts)", async () => {
    const res = await middleware(
      apiReq("https://www.provin.lv/api/partner/login", {
        method: "POST",
        origin: "https://www.provin.lv",
      }),
    );
    expect(res.status).toBe(200);
  });
});

describe("middleware CSRF B2B demo", () => {
  beforeEach(() => {
    vi.stubEnv("ADMIN_SECRET", SECRET);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("POST /api/b2b-demo/orders ar svešu Origin → 403", async () => {
    const res = await middleware(
      apiReq("https://demo.provin.lv/api/b2b-demo/orders", {
        method: "POST",
        origin: "https://evil.example",
      }),
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "forbidden origin" });
  });

  it("DELETE /api/b2b-demo/auction-sessions ar demo.provin.lv Origin → caur", async () => {
    const res = await middleware(
      apiReq("https://demo.provin.lv/api/b2b-demo/auction-sessions", {
        method: "DELETE",
        origin: "https://demo.provin.lv",
      }),
    );
    expect(res.status).toBe(200);
  });

  it("POST /api/b2b-demo/settings ar www.provin.lv Origin → caur", async () => {
    const res = await middleware(
      apiReq("https://www.provin.lv/api/b2b-demo/settings", {
        method: "POST",
        origin: "https://www.provin.lv",
      }),
    );
    expect(res.status).toBe(200);
  });

  it("GET /api/b2b-demo/orders bez Origin → caur (lasīšana)", async () => {
    const res = await middleware(
      apiReq("https://demo.provin.lv/api/b2b-demo/orders", { method: "GET" }),
    );
    expect(res.status).toBe(200);
  });
});

describe("GET nemaina stāvokli (izvēlēti maršruti)", () => {
  beforeEach(() => {
    updatePartner.mockClear();
    healthReport.mockClear();
  });

  it("GET /api/partner/me neizsauc updateB2bPartner", async () => {
    const { GET } = await import("@/app/api/partner/me/route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(updatePartner).not.toHaveBeenCalled();
  });

  it("GET /api/admin/iriss-listings/session-health tikai lasa atskaiti", async () => {
    const { GET } = await import("@/app/api/admin/iriss-listings/session-health/route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(healthReport).toHaveBeenCalledTimes(1);
    expect(updatePartner).not.toHaveBeenCalled();
  });
});

describe("login JSON neatklāj sesijas žetonu", () => {
  beforeEach(() => {
    cookieJar.clear();
    vi.stubEnv("ADMIN_SECRET", SECRET);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("POST /api/admin/login (staff) neatgriež createStaffSession sid", async () => {
    const { POST } = await import("@/app/api/admin/login/route");
    const res = await POST(
      new Request("https://www.provin.lv/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "https://www.provin.lv" },
        body: JSON.stringify({ username: "logistika", password: "test-pass" }),
      }),
    );
    expect(res.status).toBe(200);
    const text = JSON.stringify(await res.json());
    expect(text).not.toContain(loginSid);
    expect(text).not.toMatch(/provin_staff_session/);
  });
});

describe("Business partnera sīkdatne (/b/p)", () => {
  it("maršruta avotā ir HttpOnly, SameSite=lax un maxAge no konstantes", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "app/b/p/[partnerId]/route.ts"), "utf8");
    expect(src).toMatch(/httpOnly:\s*true/);
    expect(src).toMatch(/sameSite:\s*"lax"/);
    expect(src).toContain("BUSINESS_PARTNER_COOKIE_MAX_AGE_SEC");
    expect(src).toMatch(/path:\s*"\/"/);
  });
});

describe("admin_ws darba zona (pieņemts UI dizains)", () => {
  it("AdminSidebar: admin_ws ir tikai pro|iriss, bez HttpOnly - nav sesijas/identitātes", () => {
    const sidebar = fs.readFileSync(path.join(process.cwd(), "components/admin/AdminSidebar.tsx"), "utf8");
    expect(sidebar).toContain('ADMIN_WS_COOKIE = "admin_ws"');
    expect(sidebar).toMatch(/admin_ws=\(pro\|iriss\)/);
    expect(sidebar).toMatch(/Path=\/admin/);
    expect(sidebar).not.toMatch(/httpOnly/i);
    expect(sidebar).not.toMatch(/provin_admin_session|provin_staff_session/);
  });
});

describe("checkthisreg POST CSRF caur middleware", () => {
  beforeEach(() => {
    vi.stubEnv("ADMIN_SECRET", SECRET);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("maršrutā nav atkārtotas adminApiOriginAllowed (tikai decideAdminApiGate middleware)", () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), "app/api/admin/dealer-data/checkthisreg/route.ts"),
      "utf8",
    );
    expect(src).not.toContain("adminApiOriginAllowed");
  });

  it("POST ar svešu Origin → 403 no middleware", async () => {
    const res = await middleware(
      apiReq("https://www.provin.lv/api/admin/dealer-data/checkthisreg", {
        method: "POST",
        cookie: sessionCookie(),
        origin: "https://evil.example",
      }),
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "forbidden origin" });
  });
});