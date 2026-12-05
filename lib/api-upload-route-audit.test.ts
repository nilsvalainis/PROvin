import { describe, expect, it } from "vitest";

import {
  KNOWN_UPLOAD_SECURITY_DEBT,
  KNOWN_UPLOAD_SECURITY_DEBT_COUNT,
  flattenUploadSecurityGaps,
  scanUploadRoutes,
  type UploadRouteAuth,
} from "@/lib/api-upload-route-audit";

describe("api upload route audit (statika)", () => {
  const reports = scanUploadRoutes();

  it("atrodi vismaz 35 augšupielādes maršrutus", () => {
    expect(reports.length).toBeGreaterThanOrEqual(35);
  });

  it("katram maršrutam ir autentifikācijas klase", () => {
    const allowed: UploadRouteAuth[] = ["public", "token", "partner", "admin"];
    for (const r of reports) {
      expect(allowed).toContain(r.auth);
    }
  });

  it("zināmo trūkumu ID sakrīt ar pašreizējo auditu", () => {
    const gaps = flattenUploadSecurityGaps(reports);
    const found = gaps.map((g) => g.id).sort();
    expect(found).toEqual([...KNOWN_UPLOAD_SECURITY_DEBT].sort());
  });

  it("zināmo trūkumu skaits", () => {
    expect(KNOWN_UPLOAD_SECURITY_DEBT_COUNT).toBe(20);
    expect(KNOWN_UPLOAD_SECURITY_DEBT.length).toBe(KNOWN_UPLOAD_SECURITY_DEBT_COUNT);
  });

  it("nav negaidītu P1 uz publiskiem maršrutiem bez izmēra limita", () => {
    const publicRoutes = reports.filter((r) => r.auth === "public");
    const p1 = flattenUploadSecurityGaps(publicRoutes).filter((g) => g.severity === "P1");
    expect(p1.map((g) => g.id)).toEqual([]);
  });

  it("csp-report ir publisks ar izmēra limitu", () => {
    const csp = reports.find((r) => r.route === "csp-report");
    expect(csp?.auth).toBe("public");
    expect(csp?.checks.sizeLimit).toBe(true);
    expect(csp?.gaps).toEqual([]);
  });
});

describe("api upload route audit - known debt (it.todo)", () => {
  const gaps = flattenUploadSecurityGaps(scanUploadRoutes()).filter((g) =>
    KNOWN_UPLOAD_SECURITY_DEBT.includes(g.id),
  );

  for (const g of gaps) {
    it.todo(`[${g.severity}] ${g.route}: ${g.message}`);
  }
});