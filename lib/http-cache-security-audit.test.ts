import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SITE_CSP_ENFORCED, SITE_PERMISSIONS_POLICY } from "@/lib/csp";
import { CLIENT_REPORT_LINK_HEADERS } from "@/lib/client-report-link";
import {
  analyzeDownloadDisposition,
  analyzeRouteCachePolicy,
  analyzeRouteMaxDuration,
  classifyApiRoute,
  expectedGlobalSecurityHeaderKeys,
  extractNextConfigPublicCacheRules,
  middlewareSetsPrivateCacheForClientPaths,
  parseVercelFunctionMaxDurations,
  readNextConfigSecurityHeaderValues,
  resolveVercelMaxDuration,
  runHttpCacheSecurityAudit,
} from "@/lib/http-cache-security-audit";
import { MINI_CSDD_LOOKUP_TIMEOUT_MS } from "@/lib/mini-csdd-eligibility";

const ROOT = process.cwd();
const audit = runHttpCacheSecurityAudit(ROOT);

describe("HTTP kešošana: privāti API maršruti", () => {
  it("neatgriež public vai s-maxage Cache-Control atbildēs", () => {
    expect(audit.publicCacheViolations).toEqual([]);
  });

  it("klasificē zināmos prefiksus kā privātus", () => {
    expect(classifyApiRoute("app/api/admin/orders/route.ts")).toBe("private");
    expect(classifyApiRoute("app/api/partner/me/route.ts")).toBe("private");
    expect(classifyApiRoute("app/api/cron/morning-summary/route.ts")).toBe("cron");
    expect(classifyApiRoute("app/api/webhooks/stripe/route.ts")).toBe("webhook");
    expect(classifyApiRoute("app/api/listing-peek/route.ts")).toBe("public");
  });

  it("maršruti ar NO_STORE konstanti tiek skaitīti kā privāti", () => {
    const sample = readFileSync(join(ROOT, "app/api/iriss/aivars/waybill-requests/route.ts"), "utf8");
    const row = analyzeRouteCachePolicy("app/api/iriss/aivars/waybill-requests/route.ts", sample, "private");
    expect(row.declaresPrivateCache).toBe(true);
    expect(row.hasPublicResponseCache).toBe(false);
  });

  it("klienta atskaites PDF maršruts manto CLIENT_REPORT_LINK_HEADERS", () => {
    const sample = readFileSync(join(ROOT, "app/api/atskaite/[token]/route.ts"), "utf8");
    expect(sample).toContain("CLIENT_REPORT_LINK_HEADERS");
    expect(CLIENT_REPORT_LINK_HEADERS["Cache-Control"]).toMatch(/private/);
    expect(CLIENT_REPORT_LINK_HEADERS["Cache-Control"]).toMatch(/no-store/);
  });
});

describe("HTTP kešošana: publiski maršruti un ISR", () => {
  it("publiskā VIN dekodera GET atbilde ir no-store", () => {
    const sample = readFileSync(join(ROOT, "app/api/vin-dekoders/route.ts"), "utf8");
    const row = analyzeRouteCachePolicy("app/api/vin-dekoders/route.ts", sample, "public");
    expect(row.declaresPrivateCache).toBe(true);
  });

  it("next.config publiskais mārketinga kešs neattiecas uz tokenu lapām", () => {
    const rules = extractNextConfigPublicCacheRules(ROOT);
    const sources = rules.map((r) => r.source);
    expect(sources.some((s) => /atskaite|izvele|\/p\//.test(s))).toBe(false);
    for (const rule of rules) {
      if (rule.source === "/lv" || rule.source === "/en") {
        expect(rule.cacheControl).toContain("s-maxage");
        expect(rule.cacheControl).toContain("public");
      }
    }
  });

  it("ISR bloga lapas nelieto cookies vai headers personalizācijai", () => {
    expect(audit.isrPagesWithPersonalization).toEqual([]);
  });

  it("IRISS publisko piedāvājumu foto maršruts public immutable kešu deklarē atsevišķi", () => {
    const photo = readFileSync(join(ROOT, "app/p/[token]/photo/[attachmentId]/route.ts"), "utf8");
    expect(photo).toContain("IRISS_OFFER_PUBLIC_PHOTO_CACHE_CONTROL");
    expect(photo).toContain("public");
  });
});

describe("Drošības galvenes: next.config, middleware, CSP", () => {
  it("globālajām lapām ir X-Content-Type-Options, Referrer-Policy, X-Frame-Options, Permissions-Policy", async () => {
    const { default: nextConfig } = await import("@/next.config");
    const rules = (await nextConfig.headers?.()) ?? [];
    const global = rules.find((r) => r.source === "/:path*");
    expect(global).toBeTruthy();
    const keys = new Set(global!.headers.map((h) => h.key));
    for (const key of ["X-Content-Type-Options", "Referrer-Policy", "X-Frame-Options", "Permissions-Policy"]) {
      expect(keys.has(key), key).toBe(true);
    }
    const nosniff = global!.headers.find((h) => h.key === "X-Content-Type-Options")?.value;
    expect(nosniff).toBe("nosniff");
    const permissions = global!.headers.find((h) => h.key === "Permissions-Policy")?.value;
    expect(permissions).toBe(SITE_PERMISSIONS_POLICY);
    const csp = global!.headers.find((h) => h.key === "Content-Security-Policy")?.value;
    expect(csp).toBe(SITE_CSP_ENFORCED);
  });

  it("next.config avotā ir HSTS production blokā", () => {
    const src = readFileSync(join(ROOT, "next.config.ts"), "utf8");
    const globalBlock = src.slice(src.indexOf("const securityHeaders"), src.indexOf("const nextConfig"));
    expect(globalBlock).toContain('key: "X-Content-Type-Options"');
    expect(globalBlock).toContain('value: "nosniff"');
    expect(globalBlock).toContain("strict-origin-when-cross-origin");
    expect(globalBlock).toContain('value: "SAMEORIGIN"');
    expect(globalBlock).toContain("SITE_PERMISSIONS_POLICY");
    expect(src).toMatch(/NODE_ENV === "production"[\s\S]*Strict-Transport-Security/);
    expect(src).toMatch(/includeSubDomains/);
    for (const key of expectedGlobalSecurityHeaderKeys()) {
      expect(src).toContain(key);
    }
    expect(readNextConfigSecurityHeaderValues(ROOT)["X-Content-Type-Options"]).toBe("nosniff");
  });

  it("middleware privātajām klientu un IRISS saitēm liek private, no-store", () => {
    expect(middlewareSetsPrivateCacheForClientPaths(ROOT)).toBe(true);
  });

  it("tokenu API ceļi next.config liek private, no-store", () => {
    const cfg = readFileSync(join(ROOT, "next.config.ts"), "utf8");
    expect(cfg).toMatch(/\/api\/atskaite\/:path\*[\s\S]*private, no-store/);
    expect(cfg).toMatch(/\/api\/izvele\/:path\*[\s\S]*private, no-store/);
  });
});

describe("maxDuration un iekšējie timeout", () => {
  it("vercel.json nedrīkst būt zemāks par route segment maxDuration", () => {
    expect(audit.vercelBelowRouteMaxDuration).toEqual([]);
  });

  it("maršruta BUDGET_MS konstantes nepārsniedz efektīvo maxDuration", () => {
    expect(audit.budgetOverruns).toEqual([]);
  });

  it("VIN dekodera plate timeout iekļaujas maxDuration 25 s", () => {
    const sample = readFileSync(join(ROOT, "app/api/vin-dekoders/route.ts"), "utf8");
    const vercel = parseVercelFunctionMaxDurations(ROOT);
    const row = analyzeRouteMaxDuration("app/api/vin-dekoders/route.ts", sample, vercel);
    expect(row.effectiveMaxDurationSec).toBe(25);
    const plateTimeout = Number(sample.match(/PLATE_TIMEOUT_MS\s*=\s*([\d_]+)/)?.[1]?.replace(/_/g, "") ?? 0);
    expect(plateTimeout).toBeGreaterThan(0);
    expect(plateTimeout).toBeLessThan(25_000);
  });

  it("mini CSDD checkout timeout iekļaujas maxDuration 10 s", () => {
    const sample = readFileSync(join(ROOT, "app/api/checkout/mini-csdd/route.ts"), "utf8");
    const vercel = parseVercelFunctionMaxDurations(ROOT);
    const row = analyzeRouteMaxDuration("app/api/checkout/mini-csdd/route.ts", sample, vercel);
    expect(row.effectiveMaxDurationSec).toBe(10);
    expect(MINI_CSDD_LOOKUP_TIMEOUT_MS).toBeLessThan(10_000);
  });

  it("stripe webhook un order-auto-intake kopīgo 300 s griestu", () => {
    const webhook = readFileSync(join(ROOT, "app/api/webhooks/stripe/route.ts"), "utf8");
    const cron = readFileSync(join(ROOT, "app/api/cron/order-auto-intake/route.ts"), "utf8");
    const vercel = parseVercelFunctionMaxDurations(ROOT);
    expect(analyzeRouteMaxDuration("app/api/webhooks/stripe/route.ts", webhook, vercel).effectiveMaxDurationSec).toBe(300);
    expect(analyzeRouteMaxDuration("app/api/cron/order-auto-intake/route.ts", cron, vercel).effectiveMaxDurationSec).toBe(300);
    expect(resolveVercelMaxDuration("app/api/webhooks/stripe/route.ts", vercel)).toBe(300);
  });
});

describe("Lejupielādes: Content-Disposition", () => {
  it("pavadzīmju PDF maršruts lieto contentDispositionHeader", () => {
    const sample = readFileSync(join(ROOT, "app/api/admin/iriss-pavadzimes/[id]/pdf/route.ts"), "utf8");
    expect(sample).toContain("contentDispositionHeader");
  });

  it("partnera atskaites un rēķina maršruti dod inline PDF ar safeName", () => {
    for (const rel of [
      "app/api/partner/report/[sessionId]/route.ts",
      "app/api/partner/invoice/[sessionId]/route.ts",
    ]) {
      const sample = readFileSync(join(ROOT, rel), "utf8");
      expect(sample).toMatch(/safeName/);
      expect(sample).toContain("private, no-store");
    }
  });
});

describe("HTTP kešošana un galvenes: P2 maršruti", () => {
  const criticalPrivateRoutes = [
    "app/api/partner/me/route.ts",
    "app/api/partner/session/route.ts",
    "app/api/partner/wallet/route.ts",
    "app/api/b2b-demo/me/route.ts",
    "app/api/admin/login/route.ts",
  ] as const;

  it.each(criticalPrivateRoutes)("kritisks privāts maršruts %s deklarē nekešošanu", (rel) => {
    const sample = readFileSync(join(ROOT, rel), "utf8");
    const row = analyzeRouteCachePolicy(rel, sample, "private");
    expect(row.declaresPrivateCache).toBe(true);
  });

  it("listing-peek POST atbilde nekešo", () => {
    const rel = "app/api/listing-peek/route.ts";
    const sample = readFileSync(join(ROOT, rel), "utf8");
    const row = analyzeRouteCachePolicy(rel, sample, "public");
    expect(row.declaresPrivateCache).toBe(true);
  });

  it("atskaite PDF Content-Disposition lieto contentDispositionHeader (filename*)", () => {
    const sample = readFileSync(join(ROOT, "app/api/atskaite/[token]/route.ts"), "utf8");
    expect(sample).toContain("contentDispositionHeader");
    expect(analyzeDownloadDisposition("app/api/atskaite/[token]/route.ts", sample).usesSharedHelper).toBe(true);
    expect(analyzeDownloadDisposition("app/api/atskaite/[token]/route.ts", sample).riskyRawFilenameInterpolation).toBe(
      false,
    );
  });

  it("next.config privātie API prefiksi neietekmē publisko mārketinga s-maxage", () => {
    const cfg = readFileSync(join(ROOT, "next.config.ts"), "utf8");
    for (const prefix of ["/api/admin/:path*", "/api/partner/:path*", "/api/b2b-demo/:path*", "/api/iriss/:path*"]) {
      expect(cfg).toMatch(new RegExp(`${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[\\s\\S]*private, no-store`));
    }
    const publicRules = extractNextConfigPublicCacheRules(ROOT);
    expect(publicRules.some((r) => r.source.startsWith("/api/"))).toBe(false);
  });

  it("zināma parāda: daudzi privāti maršruti vēl bez eksplicīta Cache-Control maršruta kodā", () => {
    expect(audit.criticalMissingCache).toEqual([]);
    expect(audit.missingExplicitPrivateCache.length).toBeGreaterThan(50);
  });
});