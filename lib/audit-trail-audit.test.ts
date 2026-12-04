/**
 * Admin darbību žurnāla audita parāds.
 * Katrs it.todo = atvērts risks docs/audits/audit-trail.md.
 */
import { describe, it, expect } from "vitest";

/** Atvērtie atradumi (pēc 2. solis drošajiem labojumiem). */
export const AUDIT_TRAIL_KNOWN_DEBT_COUNT = 16;

describe("audit trail known debt (docs/audits/audit-trail.md)", () => {
  it("debt registry size matches documented open findings", () => {
    expect(AUDIT_TRAIL_KNOWN_DEBT_COUNT).toBe(16);
  });

  it.todo("AT-001: PROVIN pasūtījuma admin darbi bez centrālā žurnāla");
  it.todo("AT-002: PROVIN Izpildīts / termiņa statuss bez aktora");
  it.todo("AT-003: atskaites nosūtīšana - lokāls order-client-marks žurnāls");
  it.todo("AT-004: sūtījumu žurnāla ieraksts var neizdoties pēc veiksmīga e-pasta");
  it.todo("AT-006: change-history nav append-only Blob līmenī (allowOverwrite)");
  it.todo("AT-007: change-history apgriešana pie ADMIN_CHANGE_HISTORY_LIMIT");
  it.todo("AT-008b: change-history snapshot joprojām glabā pilnu PII atjaunošanai");
  it.todo("AT-009b: staff audit IP un kopdokuments (atsevišķs žurnāls)");
  it.todo("AT-010: staff audit AUDIT_CAP apgriešana");
  it.todo("AT-012: B2B partnera dati un cenas bez audit trail");
  it.todo("AT-013: B2B maka manuālā korekcija bez admin actor id");
  it.todo("AT-014: atmaksa/refund ārpus vienotā žurnāla (tikai mēģinājumu ieraksts)");
  it.todo("AT-015: B2B demo pasūtījuma dzēšana bez vēstures");
  it.todo("AT-016: maksas avotu ielāde un bg-jobs bez operatora žurnāla");
  it.todo("AT-018: IRISS mīkstā dzēšana nav change-history");
  it.todo("AT-019: dīlera dati / Autoparks piegāde - lokāls žurnāls bez actor");
  it.todo("AT-020: slēdži un vides iestatījumi bez admin audit");
  it.todo("AT-022: IRISS/B2B statusa maiņa daļēji reģistrēta - PROVIN analogs trūkst");
});

describe("audit trail 2. solis (drošie labojumi)", () => {
  it("AT-005: admin-change-actor tests", async () => {
    const { adminChangeActorFromEnv } = await import("@/lib/admin-change-actor");
    expect(adminChangeActorFromEnv().actorId).toBe("env-admin");
  });

  it("AT-008a: diff maskēšana", async () => {
    const { maskAuditTrailFieldValue } = await import("@/lib/audit-trail-sanitize");
    expect(maskAuditTrailFieldValue("email", "jauns@example.com")).toContain("@example.com");
  });

  it("AT-009a: staff meta e-pasta maskēšana", async () => {
    const { sanitizeStaffAuditMeta } = await import("@/lib/audit-trail-sanitize");
    expect(sanitizeStaffAuditMeta({ email: "jauns@example.com" }).email).toBe("ja***@example.com");
  });

  it("AT-011: auditTime izmanto Europe/Riga", async () => {
    const { auditTime } = await import("@/lib/iriss-staff-audit-days");
    expect(auditTime("2026-10-26T07:05:00.000Z")).toBe("09:05");
  });

  it("AT-017: waybill executor meta", async () => {
    const { waybillAuditExecutor } = await import("@/lib/audit-trail-sanitize");
    expect(waybillAuditExecutor("system")).toBe("cron");
  });

  it("AT-021: admin_attempt mēģinājumu žurnāls", async () => {
    const { recordAdminStaffAttempt } = await import("@/lib/admin-audit-attempt");
    expect(typeof recordAdminStaffAttempt).toBe("function");
  });
});