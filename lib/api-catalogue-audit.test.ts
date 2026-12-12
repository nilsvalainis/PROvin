/**
 * API kataloga audits - zināmais parāds un 2. solīa labojumu reģistrs.
 * Avots: docs/audits/api-catalogue.md
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { isAdminApiSessionExemptPath } from "@/lib/admin-api-gate";
import { authorizeMorningSummaryCron } from "@/lib/admin-morning-summary-email";
import { irissListingsCronGate } from "@/lib/iriss-listings-cron-gate";

export const API_CATALOGUE_KNOWN_DEBT_COUNT = 15;

const ROOT = path.resolve(__dirname, "..");
const PARTNER_API = path.join(ROOT, "app/api/partner");

const PARTNER_PUBLIC_SUFFIXES = new Set([
  "lead/route.ts",
  "login/route.ts",
  "register/route.ts",
  "session/route.ts",
  "verify/route.ts",
  "verify/resend/route.ts",
  "password/forgot/route.ts",
  "password/reset/route.ts",
]);

function walkPartnerRoutes(dir: string, rel = ""): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const next = rel ? `${rel}/${e.name}` : e.name;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return walkPartnerRoutes(full, next);
    return e.name === "route.ts" ? [next] : [];
  });
}

vi.mock("server-only", () => ({}));

describe("API kataloga audits - zināmais parāds", () => {
  it("API_CATALOGUE_KNOWN_DEBT_COUNT atbilst atvērto it.todo skaitam", () => {
    const src = fs.readFileSync(path.join(__dirname, "api-catalogue-audit.test.ts"), "utf8");
    const openTodos = (src.match(/\bit\.todo\(/g) ?? []).length;
    expect(API_CATALOGUE_KNOWN_DEBT_COUNT).toBe(openTodos);
  });

  it("API-003: rīta kopsavilkuma un IRISS listings cron izmanto cronSecretGate", () => {
    vi.stubEnv("CRON_SECRET", "cron-test-secret-0123456789");
    expect(authorizeMorningSummaryCron("Bearer cron-test-secret-0123456789", "cron-test-secret-0123456789")).toEqual({
      ok: true,
    });
    expect(authorizeMorningSummaryCron(null, "cron-test-secret-0123456789")).toMatchObject({
      ok: false,
      error: "missing_authorization",
    });
    expect(irissListingsCronGate("Bearer cron-test-secret-0123456789")).toEqual({ ok: true });
    vi.unstubAllEnvs();
  });

  it("API-010: b2b-demo tenant POST invalid_json", async () => {
    vi.doMock("@/lib/b2b-demo-admin-gate", () => ({
      requireB2bDemoPlatformAdmin: async () => ({ ok: true }),
    }));
    vi.doMock("@/lib/b2b-demo-store", () => ({
      listB2bDemoAdminTenants: async () => [],
      adminCreateB2bDemoTenant: async () => ({ tenant: {}, owner: {}, generatedPassword: null }),
    }));
    const { POST } = await import("@/app/api/admin/b2b-demo/tenants/route");
    const res = await POST(new Request("http://x/api/admin/b2b-demo/tenants", { method: "POST", body: "{" }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_json" });
  });

  it("API-011: admin logout ir middleware izņēmumu sarakstā", () => {
    expect(isAdminApiSessionExemptPath("/api/admin/logout")).toBe(true);
    expect(fs.readFileSync(path.join(ROOT, "app/api/admin/logout/route.ts"), "utf8")).toContain("isAdminApiLoginOrLogoutPath");
  });

  it("API-015: Stripe webhook GET atgriež method_not_allowed (POST netiek importēts auditā)", () => {
    const src = fs.readFileSync(path.join(ROOT, "app/api/webhooks/stripe/route.ts"), "utf8");
    const getHandler = src.slice(src.indexOf("export async function GET"));
    expect(getHandler).toContain('error: "method_not_allowed"');
    expect(getHandler).toContain("status: 405");
    expect(getHandler).toContain('Allow: "POST"');
  });

  it("API-016: CarVertical relay noraida bez Bearer", async () => {
    vi.doMock("@/lib/carvertical-auto", () => ({
      verifyCarverticalRelayToken: () => false,
      handleCarverticalRelayEvent: async () => ({ ok: true }),
    }));
    const { POST } = await import("@/app/api/carvertical/relay-callback/route");
    const res = await POST(
      new Request("http://x/api/carvertical/relay-callback", { method: "POST", body: "{}" }),
    );
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ ok: false, error: "unauthorized" });
  });

  it("API-017: aizsargātie partner API izmanto resolveActiveB2bPartner", () => {
    const missing: string[] = [];
    for (const rel of walkPartnerRoutes(PARTNER_API)) {
      if (PARTNER_PUBLIC_SUFFIXES.has(rel)) continue;
      const src = fs.readFileSync(path.join(PARTNER_API, rel), "utf8");
      if (!src.includes("resolveActiveB2bPartner")) missing.push(rel);
    }
    expect(missing).toEqual([]);
  });

  it("API-018: Google Contacts OAuth route dokumentē pārlūka plūsmu", () => {
    const src = fs.readFileSync(path.join(ROOT, "app/api/admin/google-contacts/oauth/route.ts"), "utf8");
    expect(src).toMatch(/OAuth|oauth\/callback/);
  });

  it("API-020: ad-visit GET method_not_allowed un POST pieņem derīgu channel", async () => {
    vi.doMock("@/lib/admin-ad-visit-store", () => ({
      incrementAdVisit: vi.fn(async () => undefined),
    }));
    const { GET, POST } = await import("@/app/api/ad-visit/route");
    const getRes = await GET();
    expect(getRes.status).toBe(405);
    expect(await getRes.json()).toEqual({ error: "method_not_allowed" });

    const okRes = await POST(
      new Request("http://x/api/ad-visit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ channel: "google", campaign: "test", term: "" }),
      }),
    );
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ ok: true });
  });

  it.todo("API-003: auth_inconsistent - pārējie cron helperi (orderAutoIntake, listingHistory, u.c.)");
  it.todo("API-001: test_gap - lielākā daļa maršrutu bez route.test.ts");
  it.todo("API-002: test_partial - netiešā testu karte");
  it.todo("API-004: auth_zone - /api/iriss/* middleware (lēmums Claude/Nils)");
  it.todo("API-005: duplicate - iriss PD respond ceļi (lēmums Claude/Nils)");
  it.todo("API-006: public_surface - checkout test-pricing (lēmums Claude/Nils)");
  it.todo("API-007: public_surface - listing-peek");
  it.todo("API-008: auth_shared_secret - operator-order (lēmums Claude/Nils)");
  it.todo("API-009: error_shape - iriss-offer-link respond (lēmums Claude/Nils)");
  it.todo("API-012: cron_schedule - order-listing-history-retry (lēmums Claude/Nils)");
  it.todo("API-013: cron_schedule - contradiction-dismissed-digest (lēmums Claude/Nils)");
  it.todo("API-014: cron_schedule - order-auto-intake (lēmums Claude/Nils)");
  it.todo("API-019: possibly_unused - affected-client-reports (lēmums Claude/Nils)");
  it.todo("API-021: b2b_demo - login (lēmums Claude/Nils)");
  it.todo("API-022: iriss_logistics_dup - logistics cars");
});