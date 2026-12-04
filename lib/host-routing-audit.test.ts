import { NextRequest, NextResponse } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import middleware from "../middleware";
import { decideB2bDemoHostRequest } from "@/lib/b2b-demo-host";
import { getSiteOrigin } from "@/lib/email/mail-config";
import { shouldBlockPublicIndexing } from "@/lib/host-deployment";
import { resolveMetaEventSourceUrl } from "@/lib/meta-capi";
import { CLIENT_EMAIL_CONTACT_SITE_URL } from "@/lib/email/client-email-contact";
import { getTrustedAdminUiOrigin, getTrustedPaymentOrigin } from "@/lib/site-url";

vi.mock("next-intl/middleware", () => ({
  default: () => () => NextResponse.next(),
}));

/**
 * Atvērtā parāda HOST-ID skaits (docs/audits/host-routing.md).
 * Samazinās, kad atradums atrisināts vai apzināti noraidīts.
 */
export const HOST_ROUTING_KNOWN_DEBT_COUNT = 6;

describe("host routing audit (docs/audits/host-routing.md)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reģistrs atspoguļo atvērtos HOST-ID", () => {
    expect(HOST_ROUTING_KNOWN_DEBT_COUNT).toBe(6);
  });

  it("HOST-002: demo.provin.lv bloķē PROVIN ceļus", () => {
    expect(decideB2bDemoHostRequest("demo.provin.lv", "/lv")).toEqual({ action: "not_found" });
    expect(decideB2bDemoHostRequest("demo.provin.lv", "/api/checkout")).toEqual({ action: "not_found" });
    expect(decideB2bDemoHostRequest("demo.provin.lv", "/b2b-demo")).toEqual({ action: "next" });
  });

  it("HOST-007: getSiteOrigin e-pastos sakrīt ar www kanonu", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://provin.lv");
    expect(getSiteOrigin()).toBe("https://www.provin.lv");
  });

  it("HOST-008: Stripe checkout origin neizmanto VERCEL_URL preview", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    vi.stubEnv("VERCEL_URL", "feat-x.vercel.app");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(getTrustedPaymentOrigin()).toBe("http://localhost:3000");
  });

  it("HOST-009: preview middleware pievieno X-Robots-Tag", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const req = new NextRequest("https://www.provin.lv/lv", { headers: { host: "www.provin.lv" } });
    const res = await middleware(req);
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
  });

  it("HOST-010: shouldBlockPublicIndexing production www bez bloķēšanas", () => {
    expect(shouldBlockPublicIndexing("www.provin.lv", { VERCEL_ENV: "production" })).toBe(false);
    expect(shouldBlockPublicIndexing("main.vercel.app", { VERCEL_ENV: "production" })).toBe(true);
  });

  it("HOST-014: admin UI trusted origin no env", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://provin.lv");
    expect(getTrustedAdminUiOrigin()).toBe("https://www.provin.lv");
  });

  it("HOST-011: shouldEnablePublicSiteAnalytics izslēdz vercel.app", async () => {
    const { shouldEnablePublicSiteAnalytics } = await import("@/lib/analytics-public-scope");
    expect(shouldEnablePublicSiteAnalytics("/lv", "branch.vercel.app")).toBe(false);
  });

  it("HOST-016: Meta CAPI noraida vercel.app referer", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://www.provin.lv");
    const req = new Request("https://www.provin.lv/api/checkout", {
      headers: { referer: "https://branch.vercel.app/lv/pasutit" },
    });
    expect(resolveMetaEventSourceUrl(req)).toBe("https://www.provin.lv");
  });

  it("HOST-017: klientu e-pasta kājene fiksēta uz www", () => {
    expect(CLIENT_EMAIL_CONTACT_SITE_URL).toBe("https://www.provin.lv/lv");
  });

  it.todo("HOST-001: www/preview nedrīkst kalpot /b2b-demo (lēmums Claude/Nils)");
  it.todo("HOST-003: middleware host avots konsekvents ar uzticamu x-forwarded-host politiku");
  it.todo("HOST-005: provin.lv apex 308 uz www (infra/DNS lēmums)");
  it.todo("HOST-012: sesiju sīkdatnes bez Domain=.provin.lv - dokumentācija");
  it.todo("HOST-013: HSTS includeSubDomains infra pārbaude");
  it.todo("HOST-018: /admin uz preview - Vercel Deployment Protection");
});