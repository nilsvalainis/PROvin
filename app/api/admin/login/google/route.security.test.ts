import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ADMIN_GOOGLE_FLOW_COOKIE_NAME,
  verifyAdminGoogleFlow,
} from "@/lib/admin-google-oidc";
import { OPEN_REDIRECT_NEXT_PATHS } from "@/lib/security-url-test-vectors";

const CLIENT_ID = "test-client.apps.googleusercontent.com";
const SECRET = "test-admin-secret-0123456789";

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ ok: true as const, retryAfterSec: 0 }),
}));

import { GET } from "@/app/api/admin/login/google/route";

describe("GET /api/admin/login/google (next parametrs)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function stubConfig() {
    vi.stubEnv("ADMIN_SECRET", SECRET);
    vi.stubEnv("ADMIN_GOOGLE_CLIENT_ID", CLIENT_ID);
    vi.stubEnv("ADMIN_GOOGLE_CLIENT_SECRET", "secret");
    vi.stubEnv("ADMIN_GOOGLE_LOGIN_ENABLED", "1");
    vi.stubEnv("ADMIN_GOOGLE_REDIRECT_URI", "https://www.provin.lv/api/admin/login/google/callback");
  }

  it("open redirect mēģinājumi cookie next laukos ir sanitizēti", async () => {
    stubConfig();
    for (const next of OPEN_REDIRECT_NEXT_PATHS) {
      const url = `https://www.provin.lv/api/admin/login/google?next=${encodeURIComponent(next)}`;
      const res = await GET(new Request(url));
      expect(res.status, next).toBe(302);
      const cookie = res.cookies.get(ADMIN_GOOGLE_FLOW_COOKIE_NAME)?.value;
      const flow = verifyAdminGoogleFlow(cookie, SECRET);
      expect(flow?.next, next).toBe("/admin");
    }
  });

  it("relatīvs /admin ceļš saglabājas", async () => {
    stubConfig();
    const next = "/admin/orders?x=1";
    const res = await GET(new Request(`https://www.provin.lv/api/admin/login/google?next=${encodeURIComponent(next)}`));
    const flow = verifyAdminGoogleFlow(res.cookies.get(ADMIN_GOOGLE_FLOW_COOKIE_NAME)?.value, SECRET);
    expect(flow?.next).toBe(next);
    expect(new URL(res.headers.get("location") ?? "").origin).toBe("https://accounts.google.com");
  });
});