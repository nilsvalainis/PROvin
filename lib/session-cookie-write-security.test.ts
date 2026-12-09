/**
 * Sesiju sīkdatņu iestatīšanas politika (HttpOnly, Secure, SameSite, Path, Max-Age)
 * un logout dzēšana. Produkcijas kodu nemaina - tikai lasa `cookies().set` / `delete` opcijas.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_SESSION_COOKIE_NAME } from "@/lib/admin-session-token";
import { B2B_DEMO_SESSION_COOKIE } from "@/lib/b2b-demo-session-token";
import { STAFF_SESSION_COOKIE_NAME } from "@/lib/staff-session-token";
import { THANKS_SESSION_COOKIE_NAME, thanksSessionCookieOptions } from "@/lib/thanks-session";

const PARTNER_COOKIE = "provin_b2b_partner";
const SECRET = "test-session-secret-16ch";

type CookieWrite = { name: string; value: string; opts: Record<string, unknown> };

const jar = vi.hoisted(() => new Map<string, string>());
const writes = vi.hoisted(() => [] as CookieWrite[]);

vi.hoisted(() => {
  jar.clear();
  writes.length = 0;
});

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string, opts?: Record<string, unknown>) => {
      writes.push({ name, value, opts: { ...opts } });
      if (opts?.maxAge === 0 || value === "") jar.delete(name);
      else jar.set(name, value);
    },
    delete: (name: string) => {
      writes.push({ name, value: "", opts: { delete: true } });
      jar.delete(name);
    },
  }),
  headers: async () => new Headers(),
}));

function lastWrite(name: string): CookieWrite | undefined {
  for (let i = writes.length - 1; i >= 0; i--) {
    if (writes[i]!.name === name) return writes[i];
  }
  return undefined;
}

function expectSessionCookiePolicy(
  opts: Record<string, unknown> | undefined,
  expected: { maxAge: number; secure: boolean },
): void {
  expect(opts).toMatchObject({
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: expected.secure,
    maxAge: expected.maxAge,
  });
}

describe("sesiju sīkdatņu iestatīšana", () => {
  beforeEach(() => {
    jar.clear();
    writes.length = 0;
    vi.stubEnv("ADMIN_SECRET", SECRET);
    vi.stubEnv("B2B_PARTNER_SESSION_SECRET", SECRET);
    vi.stubEnv("B2B_DEMO_SESSION_SECRET", SECRET);
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VERCEL_ENV", "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("admin parole: HttpOnly, lax, /, dev bez Secure", async () => {
    const { setAdminSessionCookie } = await import("@/lib/admin-auth");
    await setAdminSessionCookie();
    const w = lastWrite(ADMIN_SESSION_COOKIE_NAME);
    expect(w?.value).toMatch(/^[A-Za-z0-9_-]+\.[0-9a-f]+$/);
    expectSessionCookiePolicy(w?.opts, { maxAge: 7 * 24 * 60 * 60, secure: false });
  });

  it("admin parole: produkcijā Secure", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { setAdminSessionCookie } = await import("@/lib/admin-auth");
    await setAdminSessionCookie();
    const w = lastWrite(ADMIN_SESSION_COOKIE_NAME);
    expectSessionCookiePolicy(w?.opts, { maxAge: 7 * 24 * 60 * 60, secure: true });
  });

  it("admin Google sesija: maxAge ~30 dīkstāves logs", async () => {
    const { setAdminGoogleSessionCookie } = await import("@/lib/admin-auth");
    await setAdminGoogleSessionCookie({ sid: "ags_test0001", sub: "110000000000000001", ver: 1 });
    const w = lastWrite(ADMIN_SESSION_COOKIE_NAME);
    expect(w?.opts?.maxAge).toBeGreaterThanOrEqual(29 * 24 * 60 * 60);
    expect(w?.opts?.maxAge).toBeLessThanOrEqual(31 * 24 * 60 * 60);
    expect(w?.opts?.httpOnly).toBe(true);
  });

  it("staff sesija: HttpOnly un STAFF_SESSION_MAX_AGE_MS", async () => {
    const { STAFF_SESSION_MAX_AGE_MS } = await import("@/lib/staff-session-token");
    const { setStaffSessionCookie } = await import("@/lib/staff-auth");
    await setStaffSessionCookie({
      sessionId: "ses_test0001",
      userId: "usr_test0001",
      role: "logistics",
      sections: ["logistika"],
      expiresAtMs: Date.now() + STAFF_SESSION_MAX_AGE_MS,
    });
    const w = lastWrite(STAFF_SESSION_COOKIE_NAME);
    expectSessionCookiePolicy(w?.opts, {
      maxAge: Math.floor(STAFF_SESSION_MAX_AGE_MS / 1000),
      secure: false,
    });
  });

  it("B2B partneris: provin_b2b_partner ar HttpOnly", async () => {
    const { writeB2bPartnerServerSession } = await import("@/lib/b2b-partner-server-session");
    await writeB2bPartnerServerSession({
      partnerId: "prt_test0001",
      email: "partneris@piemers.lv",
      passwordHash: "fake-hash-for-tests-only",
    });
    const w = lastWrite(PARTNER_COOKIE);
    expect(w?.value).toMatch(/^[A-Za-z0-9_-]+\.[0-9a-f]+$/);
    expectSessionCookiePolicy(w?.opts, { maxAge: 7 * 24 * 60 * 60, secure: false });
  });

  it("B2B demo: iriss_b2b_demo_session", async () => {
    const { writeB2bDemoSessionCookie } = await import("@/lib/b2b-demo-auth");
    await writeB2bDemoSessionCookie({
      tenantId: "ten_test0001",
      userId: "usr_demo0001",
      email: "demo@piemers.lv",
      role: "employee",
    });
    const w = lastWrite(B2B_DEMO_SESSION_COOKIE);
    expectSessionCookiePolicy(w?.opts, { maxAge: 7 * 24 * 60 * 60, secure: false });
  });

  it("paldies sesija: helper atbilst middleware", () => {
    expect(thanksSessionCookieOptions({ secure: true, maxAgeSec: 3600 })).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 3600,
    });
    expect(THANKS_SESSION_COOKIE_NAME).toBe("provin_thanks_session");
  });
});

describe("logout dzēš sīkdatni", () => {
  beforeEach(() => {
    jar.clear();
    writes.length = 0;
    vi.stubEnv("ADMIN_SECRET", SECRET);
    vi.stubEnv("B2B_PARTNER_SESSION_SECRET", SECRET);
    vi.stubEnv("B2B_DEMO_SESSION_SECRET", SECRET);
    vi.stubEnv("NODE_ENV", "development");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("clearAdminSessionCookie: maxAge 0 un tukša vērtība", async () => {
    jar.set(ADMIN_SESSION_COOKIE_NAME, "old-token");
    const { clearAdminSessionCookie } = await import("@/lib/admin-auth");
    await clearAdminSessionCookie();
    expect(jar.has(ADMIN_SESSION_COOKIE_NAME)).toBe(false);
    const w = lastWrite(ADMIN_SESSION_COOKIE_NAME);
    expect(w?.value).toBe("");
    expect(w?.opts?.maxAge).toBe(0);
  });

  it("clearStaffSessionCookie", async () => {
    jar.set(STAFF_SESSION_COOKIE_NAME, "staff-token");
    const { clearStaffSessionCookie } = await import("@/lib/staff-auth");
    await clearStaffSessionCookie();
    expect(jar.has(STAFF_SESSION_COOKIE_NAME)).toBe(false);
  });

  it("clearB2bPartnerServerSession izmanto delete", async () => {
    jar.set(PARTNER_COOKIE, "partner-token");
    const { clearB2bPartnerServerSession } = await import("@/lib/b2b-partner-server-session");
    await clearB2bPartnerServerSession();
    expect(jar.has(PARTNER_COOKIE)).toBe(false);
    expect(lastWrite(PARTNER_COOKIE)?.opts?.delete).toBe(true);
  });

  it("clearB2bDemoSessionCookie", async () => {
    jar.set(B2B_DEMO_SESSION_COOKIE, "demo-token");
    const { clearB2bDemoSessionCookie } = await import("@/lib/b2b-demo-auth");
    await clearB2bDemoSessionCookie();
    expect(jar.has(B2B_DEMO_SESSION_COOKIE)).toBe(false);
    const w = lastWrite(B2B_DEMO_SESSION_COOKIE);
    expect(w?.value).toBe("");
    expect(w?.opts?.maxAge).toBe(0);
  });
});