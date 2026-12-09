import { describe, expect, it } from "vitest";
import {
  ADMIN_SESSION_COOKIE_NAME,
} from "@/lib/admin-session-token";
import { STAFF_SESSION_COOKIE_NAME, STAFF_SESSION_MAX_AGE_MS } from "@/lib/staff-session-token";
import {
  buildAdminSessionCookieOptions,
  buildStaffSessionCookieOptions,
  sessionCookieSecureInProduction,
} from "@/lib/session-cookie-options";

describe("admin un IRISS darbinieku sesiju sīkdatnes", () => {
  it("produkcijā Secure, development bez Secure", () => {
    expect(sessionCookieSecureInProduction({ NODE_ENV: "production" } as NodeJS.ProcessEnv)).toBe(true);
    expect(sessionCookieSecureInProduction({ NODE_ENV: "development" } as NodeJS.ProcessEnv)).toBe(false);
  });

  it("admin sesija: HttpOnly, SameSite=Lax, ceļš /", () => {
    const prod = buildAdminSessionCookieOptions(604_800, { NODE_ENV: "production" } as NodeJS.ProcessEnv);
    expect(prod).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 604_800,
    });
    const dev = buildAdminSessionCookieOptions(60, { NODE_ENV: "development" } as NodeJS.ProcessEnv);
    expect(dev.secure).toBe(false);
    expect(dev.httpOnly).toBe(true);
    expect(dev.sameSite).toBe("lax");
  });

  it("darbinieka sesija lieto tos pašus atribūtus kā admin", () => {
    const staff = buildStaffSessionCookieOptions(Math.floor(STAFF_SESSION_MAX_AGE_MS / 1000), {
      NODE_ENV: "production",
    } as NodeJS.ProcessEnv);
    expect(staff).toEqual(buildAdminSessionCookieOptions(Math.floor(STAFF_SESSION_MAX_AGE_MS / 1000), {
      NODE_ENV: "production",
    } as NodeJS.ProcessEnv));
  });

  it("atsevišķi cookie nosaukumi adminam un darbiniekam", () => {
    expect(ADMIN_SESSION_COOKIE_NAME).toBe("provin_admin_session");
    expect(STAFF_SESSION_COOKIE_NAME).toBe("provin_staff_session");
    expect(ADMIN_SESSION_COOKIE_NAME).not.toBe(STAFF_SESSION_COOKIE_NAME);
  });
});