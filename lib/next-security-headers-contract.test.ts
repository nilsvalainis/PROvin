import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  SITE_CSP_ENFORCED,
  SITE_CSP_REPORT_ONLY,
  SITE_PERMISSIONS_POLICY,
} from "@/lib/csp";

const ROOT = join(import.meta.dirname, "..");
const nextConfig = readFileSync(join(ROOT, "next.config.ts"), "utf8");
const middlewareSrc = readFileSync(join(ROOT, "middleware.ts"), "utf8");

describe("vietnes drošības galvenes (līgums bez prod izsaukumiem)", () => {
  it("next.config ietver obligātās galvenes un HSTS tikai produkcijas zarā", () => {
    expect(nextConfig).toContain('key: "X-Content-Type-Options"');
    expect(nextConfig).toContain('value: "nosniff"');
    expect(nextConfig).toContain('key: "X-Frame-Options"');
    expect(nextConfig).toContain('key: "Strict-Transport-Security"');
    expect(nextConfig).toContain('process.env.NODE_ENV === "production"');
    expect(nextConfig).toContain("SITE_CSP_ENFORCED");
    expect(nextConfig).toContain("SITE_CSP_REPORT_ONLY");
    expect(nextConfig).toContain("SITE_PERMISSIONS_POLICY");
  });

  it("enforcing CSP nav script-src; Report-Only satur unsafe-inline", () => {
    expect(SITE_CSP_ENFORCED).not.toContain("unsafe-inline");
    expect(SITE_CSP_ENFORCED).not.toContain("unsafe-eval");
    expect(SITE_CSP_REPORT_ONLY).toContain("'unsafe-inline'");
    if (process.env.NODE_ENV === "production") {
      expect(SITE_CSP_REPORT_ONLY).not.toContain("'unsafe-eval'");
    }
  });

  it("Permissions-Policy un frame-ancestors ir definēti", () => {
    expect(SITE_PERMISSIONS_POLICY).toContain("camera=(self)");
    expect(SITE_CSP_ENFORCED).toContain("frame-ancestors 'self'");
    expect(SITE_CSP_REPORT_ONLY).toContain("frame-ancestors 'self'");
  });

  it("middleware neaizstāj globālās CSP (tikai atsevišķiem ceļiem Referrer-Policy)", () => {
    expect(middlewareSrc).not.toContain("Content-Security-Policy");
    expect(middlewareSrc).toContain("Referrer-Policy");
  });
});