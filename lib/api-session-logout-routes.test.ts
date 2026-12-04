/**
 * Logout maršruti un pārbaude, ka sesijas sīkdatne tiek notīrīta.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { B2B_DEMO_SESSION_COOKIE } from "@/lib/b2b-demo-session-token";
import { ADMIN_SESSION_COOKIE_NAME } from "@/lib/admin-session-token";

const PARTNER_COOKIE = "provin_b2b_partner";

const jar = vi.hoisted(() => new Map<string, string>());
const logoutStaff = vi.hoisted(() => vi.fn(async () => undefined));
const revokeGoogle = vi.hoisted(() => vi.fn(async () => undefined));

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

vi.mock("@/lib/staff-auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/staff-auth")>();
  return { ...actual, logoutStaffSessionIfAny: logoutStaff };
});

vi.mock("@/lib/admin-google-sessions", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/admin-google-sessions")>();
  return { ...actual, revokeAdminGoogleSession: revokeGoogle };
});

describe("logout API", () => {
  beforeEach(() => {
    jar.clear();
    logoutStaff.mockClear();
    revokeGoogle.mockClear();
  });

  it("POST /api/admin/logout notīra provin_admin_session", async () => {
    jar.set(ADMIN_SESSION_COOKIE_NAME, "admin-token");
    const { POST } = await import("@/app/api/admin/logout/route");
    const res = await POST(new Request("https://www.provin.lv/api/admin/logout", { method: "POST" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(jar.has(ADMIN_SESSION_COOKIE_NAME)).toBe(false);
    expect(logoutStaff).toHaveBeenCalled();
  });

  it("DELETE /api/partner/session notīra provin_b2b_partner", async () => {
    jar.set(PARTNER_COOKIE, "partner-token");
    const { DELETE } = await import("@/app/api/partner/session/route");
    const res = await DELETE();
    expect(res.status).toBe(200);
    expect(jar.has(PARTNER_COOKIE)).toBe(false);
  });

  it("POST /api/b2b-demo/logout notīra iriss_b2b_demo_session", async () => {
    jar.set(B2B_DEMO_SESSION_COOKIE, "demo-token");
    const { POST } = await import("@/app/api/b2b-demo/logout/route");
    const res = await POST();
    expect(res.status).toBe(200);
    expect(jar.has(B2B_DEMO_SESSION_COOKIE)).toBe(false);
  });
});