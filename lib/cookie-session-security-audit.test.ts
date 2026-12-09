/**
 * Sīkfailu un sesiju drošības audits (statika + izvēles uzvedība ar mockiem).
 * CSRF / admin API gate: `lib/admin-api-gate.test.ts`.
 * Google login / server atsaukšana: `lib/admin-google-login-flow.test.ts`.
 * Staff sesiju dzīves cikls: `lib/staff-store.test.ts`.
 * Thanks / Stripe atgriešanās: `lib/thanks-session.test.ts`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ADMIN_SESSION_COOKIE_NAME,
  encodeAdminSessionPayload,
} from "@/lib/admin-session-token";
import {
  B2B_DEMO_SESSION_COOKIE,
  signB2bDemoSessionToken,
} from "@/lib/b2b-demo-session-token";
import { STAFF_SESSION_COOKIE_NAME } from "@/lib/staff-session-token";
import { thanksSessionCookieOptions } from "@/lib/thanks-session";
import {
  catalogUniqueFiles,
  COOKIE_SET_SITE_CATALOG,
  decodeSignedTokenPayloadB64,
  discoverCookieSetSourceFiles,
  evaluateServerSessionCookieOptions,
  cookieSetOptionsForCatalogSite,
  findCookieSetOptionBlocks,
  isServerSessionCategory,
  KNOWN_COOKIE_SESSION_DEBT_COUNT,
  KNOWN_COOKIE_SESSION_DEBTS,
  payloadContainsPlainEmail,
  sessionCookieNamesLackHostPrefix,
  sourceHasMechanism,
} from "@/lib/cookie-session-security-audit";

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

/** Sīkdatņu burka env admin route testiem (kā `admin-google-login-flow.test.ts`). */
const envAdminJar = new Map<string, string>();

vi.mock("server-only", () => ({}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (envAdminJar.has(name) ? { name, value: envAdminJar.get(name)! } : undefined),
    set: (name: string, value: string, opts?: { maxAge?: number }) => {
      if (opts?.maxAge === 0 || value === "") envAdminJar.delete(name);
      else envAdminJar.set(name, value);
    },
    delete: (name: string) => {
      envAdminJar.delete(name);
    },
  }),
  headers: async () => new Headers(),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ ok: true, retryAfterSec: 0 }),
}));

vi.mock("@/lib/admin-login-guard-store", () => ({
  readAdminLoginGuard: async () => ({ allowed: true, delayMs: 0, retryAfterSec: 0 }),
  clearAdminLoginGuard: async () => undefined,
  noteAdminLoginFailure: async () => undefined,
}));

vi.mock("@/lib/staff-store", () => ({
  appendStaffAudit: async () => undefined,
  authenticateStaffPassword: async () => ({ ok: false, error: "invalid" }),
  createStaffSession: async () => {
    throw new Error("unexpected staff path");
  },
  envAdminId: () => "env-admin",
  STAFF_LOGIN_MAX_ATTEMPTS: 10,
  STAFF_LOGIN_WINDOW_MS: 15 * 60 * 1000,
}));

describe("cookie session security audit: katalogs un atklāšana", () => {
  it("atrada visus zinātos sīkfailu avotfailus (jauns fails bez kataloga -> CI kļūda)", () => {
    const discovered = discoverCookieSetSourceFiles(ROOT);
    const catalogFiles = catalogUniqueFiles();
    expect(discovered).toEqual(catalogFiles);
  });

  it("katalogā katram ierakstam eksistē fails un mehānisms", () => {
    for (const site of COOKIE_SET_SITE_CATALOG) {
      const src = read(site.file);
      expect(sourceHasMechanism(src, site.mechanism), `${site.file} ${site.mechanism}`).toBe(true);
    }
  });
});

describe("cookie session security audit: servera sesiju atribūti (statiski)", () => {
  it("servera sesiju iestatījumos nav sameSite: none", () => {
    for (const site of COOKIE_SET_SITE_CATALOG.filter((s) => isServerSessionCategory(s.category))) {
      const src = read(site.file);
      expect(src, site.file).not.toMatch(/sameSite\s*:\s*["']none["']/i);
    }
  });

  it("cookieStore/res cookies sesijām ir httpOnly un production secure", () => {
    for (const site of COOKIE_SET_SITE_CATALOG.filter(
      (s) => isServerSessionCategory(s.category) && s.mechanism !== "document.cookie",
    )) {
      const src = read(site.file);
      if (site.file === "lib/seo-redirects.ts") {
        expect(src).toMatch(/to\.cookies\.set\(cookie\)/);
        continue;
      }
      const opts = cookieSetOptionsForCatalogSite(src, site);
      if (site.category === "thanks-stripe-session" && (site.file === "middleware.ts" || site.file === "app/[locale]/paldies/page.tsx")) {
        expect(src).toMatch(/thanksSessionCookieOptions\s*\(/);
        expect(opts !== null || src.includes("thanksSessionCookieOptions")).toBe(true);
        continue;
      }
      expect(opts, `${site.file} (${site.cookieRef}) nav atrasts cookies.set bloks`).toBeTruthy();
      const violations = evaluateServerSessionCookieOptions(opts!, {
        oauthFlow: site.category === "oauth-flow",
      });
      expect(violations, `${site.file} ${site.cookieRef}: ${violations.join(", ")}`).toEqual([]);
    }
  });

  it("thanksSessionCookieOptions atbilst Stripe atgriešanās prasībām", () => {
    expect(thanksSessionCookieOptions({ secure: true })).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
  });
});

describe("cookie session security audit: parakstīti tokeni un PII", () => {
  it("admin un staff sesiju vērtības ir HMAC, ne uzminams statisks ID", () => {
    const adminSrc = read("lib/admin-auth.ts");
    expect(adminSrc).toMatch(/timingSafeEqual/);
    expect(adminSrc).toMatch(/createHmac/);
    const staffTokenSrc = read("lib/staff-session-token.ts");
    expect(staffTokenSrc).toMatch(/constantTimeEqual/);
    expect(staffTokenSrc).toMatch(/hmacSha256Hex/);
  });

  it("B2B demo token satur e-pastu payload (zināms P2 parāds, ne jauns traucējums)", () => {
    const token = signB2bDemoSessionToken(
      { tenantId: "tnt_zz9999", userId: "usr_zz9999", email: "partner@example.lv", role: "employee" },
      "demo-session-secret",
    );
    const payload = decodeSignedTokenPayloadB64(token);
    expect(payloadContainsPlainEmail(payload)).toBe(true);
  });

  it("B2B partnera signSession iekļauj e-pastu JSON (zināms P2 parāds)", () => {
    const src = read("lib/b2b-partner-server-session.ts");
    expect(src).toMatch(/email:\s*session\.email/);
    expect(src).toMatch(/timingSafeEqual/);
  });
});

describe("cookie session security audit: __Host- prefikss", () => {
  it("sesiju sīkfailu nosaukumi bez __Host-/__Secure- (zināma parāda dokumentācija)", () => {
    const names = [
      ADMIN_SESSION_COOKIE_NAME,
      STAFF_SESSION_COOKIE_NAME,
      B2B_DEMO_SESSION_COOKIE,
      "provin_b2b_partner",
      "provin_thanks_session",
      "provin_admin_google_oauth",
      "iriss_gcontacts_oauth",
    ];
    const lacking = sessionCookieNamesLackHostPrefix(names);
    expect(lacking).toEqual(names);
  });
});

describe("cookie session security audit: env admin login/logout (mock)", () => {
  beforeEach(() => {
    envAdminJar.clear();
    vi.stubEnv("ADMIN_SECRET", "test-admin-secret-0123456789");
    vi.stubEnv("ADMIN_USERNAME", "admin");
    vi.stubEnv("ADMIN_PASSWORD", "test-password-local");
    vi.stubEnv("NODE_ENV", "test");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("login uzliek provin_admin_session, logout noņem no burkas", async () => {
    const login = await import("@/app/api/admin/login/route");
    const loginRes = await login.POST(
      new Request("https://www.provin.lv/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: "admin", password: "test-password-local" }),
      }),
    );
    expect(loginRes.status).toBe(200);
    expect(envAdminJar.has(ADMIN_SESSION_COOKIE_NAME)).toBe(true);
    const stolen = envAdminJar.get(ADMIN_SESSION_COOKIE_NAME)!;

    const logout = await import("@/app/api/admin/logout/route");
    await logout.POST(new Request("https://www.provin.lv/api/admin/login", { method: "POST" }));
    expect(envAdminJar.has(ADMIN_SESSION_COOKIE_NAME)).toBe(false);

    envAdminJar.set(ADMIN_SESSION_COOKIE_NAME, stolen);
    const { verifyToken } = await import("@/lib/admin-auth");
    expect(verifyToken(stolen)).toBe(true);
  });

  it("atkārtots login izdod citu token (session fixation mitigācija env admin)", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T12:00:00.000Z"));
    const login = await import("@/app/api/admin/login/route");
    const first = await login.POST(
      new Request("https://www.provin.lv/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: "admin", password: "test-password-local" }),
      }),
    );
    expect(first.status).toBe(200);
    const t1 = envAdminJar.get(ADMIN_SESSION_COOKIE_NAME)!;
    vi.advanceTimersByTime(2000);
    const second = await login.POST(
      new Request("https://www.provin.lv/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: "admin", password: "test-password-local" }),
      }),
    );
    expect(second.status).toBe(200);
    const t2 = envAdminJar.get(ADMIN_SESSION_COOKIE_NAME)!;
    expect(t1).not.toBe(t2);
    const { verifyToken } = await import("@/lib/admin-auth");
    expect(verifyToken(t1)).toBe(true);
    expect(verifyToken(t2)).toBe(true);
    vi.useRealTimers();
  });
});

describe("cookie session security audit: OAuth flow route atribūti", () => {
  it("Google admin OAuth flow sīkdatne ir httpOnly ar šauru path", () => {
    const src = read("app/api/admin/login/google/route.ts");
    const blocks = findCookieSetOptionBlocks(src, "res.cookies.set");
    expect(blocks[0]).toMatchObject({ httpOnly: true, sameSite: "lax" });
    expect(src).toMatch(/path:\s*ADMIN_GOOGLE_FLOW_COOKIE_PATH/);
    expect(read("lib/admin-google-oidc.ts")).toContain('export const ADMIN_GOOGLE_FLOW_COOKIE_PATH = "/api/admin/login/google"');
    expect(blocks[0]!.maxAge).toBeLessThanOrEqual(600);
  });

  it("Google contacts OAuth state ir httpOnly ar /api/admin/google-contacts path", () => {
    const src = read("app/api/admin/google-contacts/oauth/route.ts");
    const blocks = findCookieSetOptionBlocks(src, "res.cookies.set");
    expect(blocks[0]).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/api/admin/google-contacts" });
    expect(blocks[0]!.maxAge).toBeLessThanOrEqual(600);
  });
});

describe("cookie session security audit: zināmo parādu reģistrs", () => {
  it("KNOWN_COOKIE_SESSION_DEBT_COUNT sakrīt ar masīvu", () => {
    expect(KNOWN_COOKIE_SESSION_DEBTS.length).toBe(KNOWN_COOKIE_SESSION_DEBT_COUNT);
    expect(KNOWN_COOKIE_SESSION_DEBT_COUNT).toBe(9);
  });

  it("nav dublētu parāda id", () => {
    const ids = KNOWN_COOKIE_SESSION_DEBTS.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

for (const debt of KNOWN_COOKIE_SESSION_DEBTS) {
  it.todo(`[${debt.id}] ${debt.priority}: ${debt.summary}`);
}

describe("cookie session security audit: admin-auth nav Google server revoke (dokumentācija)", () => {
  it("env admin decodeAdminToken neizmanto admin-google-sessions revoke", () => {
    const src = read("lib/admin-auth.ts");
    expect(src).toMatch(/via === undefined/);
    expect(src).not.toMatch(/revokeAdminGoogleSession/);
  });
});

describe("cookie session security audit: encodeAdminSessionPayload nepublicē e-pastu env admin", () => {
  it("tukšais admin payload nesatur @", () => {
    const payload = encodeAdminSessionPayload(Date.now() + 60_000);
    const json = Buffer.from(payload, "base64url").toString("utf8");
    expect(json).not.toMatch(/@/);
  });
});