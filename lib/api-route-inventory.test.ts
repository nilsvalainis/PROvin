import { describe, expect, it } from "vitest";
import {
  categorizeApiRoute,
  listApiRouteFiles,
  PRIORITY_SECURITY_ROUTE_PREFIXES,
  summarizeApiRouteCoverage,
} from "@/lib/api-route-coverage";

describe("API maršrutu inventarizācija", () => {
  const routes = listApiRouteFiles();

  it("repo satur app/api maršrutus", () => {
    expect(routes.length).toBeGreaterThan(100);
    expect(routes.every((p) => p.startsWith("app/api/") && p.endsWith("/route.ts"))).toBe(true);
  });

  it("kategorijas sadalījums", () => {
    const counts = { admin: 0, cron: 0, checkout: 0, webhook: 0, partner: 0, public: 0, other: 0 };
    for (const r of routes) counts[categorizeApiRoute(r)] += 1;
    expect(counts.admin).toBeGreaterThan(50);
    expect(counts.cron).toBeGreaterThan(10);
    expect(counts.checkout).toBeGreaterThan(0);
  });

  it("vitest aptver daļu maršrutu (kolokēti vai importēti lib/components/app testos)", () => {
    const s = summarizeApiRouteCoverage();
    expect(s.total).toBe(routes.length);
    expect(s.withTests).toBeGreaterThanOrEqual(400);
    expect(s.withoutTests).toBe(s.total - s.withTests);
  });

  it("prioritārie prefiksi eksistē", () => {
    for (const prefix of PRIORITY_SECURITY_ROUTE_PREFIXES) {
      expect(routes.some((r) => r.startsWith(prefix))).toBe(true);
    }
  });
});