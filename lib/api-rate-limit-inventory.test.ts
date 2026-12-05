import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  API_RATE_LIMIT_KNOWN_DEBT_COUNT,
  KNOWN_RATE_LIMIT_DEBT,
  buildApiRateLimitInventory,
  classifyApiRoute,
  gapKeys,
  isRateLimitAuditScope,
  rateLimitDebtKey,
  routePathFromFile,
} from "./api-rate-limit-inventory";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

describe("API route rate limit inventārs", () => {
  const inventory = buildApiRateLimitInventory(REPO_ROOT);

  it("uzskaita visus app/api/**/route.ts handlerus", () => {
    expect(inventory.routes).toBe(432);
    expect(inventory.handlers.length).toBeGreaterThan(inventory.routes);
    const categories = new Set(inventory.handlers.map((h) => h.category));
    for (const cat of ["public", "token-based", "admin/staff", "cron", "webhook"] as const) {
      expect(categories.has(cat)).toBe(true);
    }
    expect(inventory.byCategory.cron).toBeGreaterThan(10);
    expect(inventory.byCategory.webhook).toBeGreaterThan(0);
    expect(inventory.byCategory["admin/staff"]).toBeGreaterThan(100);
  });

  it("klasificē zināmos paraugus", () => {
    expect(classifyApiRoute("cron/morning-summary", "")).toBe("cron");
    expect(classifyApiRoute("webhooks/stripe", "")).toBe("webhook");
    expect(classifyApiRoute("autodna/relay-callback", "")).toBe("webhook");
    expect(classifyApiRoute("admin/orders/export", "getAdminSession")).toBe("admin/staff");
    expect(classifyApiRoute("izvele/[token]", "")).toBe("token-based");
    expect(classifyApiRoute("partner/login", "")).toBe("public");
    expect(classifyApiRoute("partner/orders", "resolveActiveB2bPartner")).toBe("admin/staff");
    expect(classifyApiRoute("checkout", "")).toBe("public");
    expect(classifyApiRoute("ctr/ingest", "verifyCtrIngestToken authorization")).toBe("admin/staff");
    expect(classifyApiRoute("ai/analyze", "await getAdminSession")).toBe("admin/staff");
    expect(isRateLimitAuditScope("admin/staff", "admin/login")).toBe(true);
    expect(isRateLimitAuditScope("admin/staff", "admin/orders")).toBe(false);
  });

  it("zināmais parāds: neaizsargāto handleru skaits atbilst KNOWN sarakstam", () => {
    expect(inventory.gaps.length).toBe(API_RATE_LIMIT_KNOWN_DEBT_COUNT);
    expect(gapKeys(inventory.gaps)).toEqual([...KNOWN_RATE_LIMIT_DEBT.map((d) => d.key)].sort());
  });

  for (const debt of KNOWN_RATE_LIMIT_DEBT) {
    it.todo(`[${debt.priority}] ${debt.key}: ${debt.reason}`);
  }

  it("faila ceļš no route.ts", () => {
    const abs = path.join(REPO_ROOT, "app/api/checkout/route.ts");
    expect(routePathFromFile(REPO_ROOT, abs)).toBe("checkout");
    expect(rateLimitDebtKey("checkout", "POST")).toBe("POST checkout");
  });
});