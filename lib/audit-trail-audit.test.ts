/**
 * Admin darbību žurnāla audita parāds (1. solis).
 * Katrs it.todo atbilst vienam ID docs/audits/audit-trail.md.
 * Kad risks novērsts, aizstāt ar uzvedības testu un samazināt AUDIT_TRAIL_KNOWN_DEBT_COUNT.
 */
import { describe, it, expect } from "vitest";

export const AUDIT_TRAIL_KNOWN_DEBT_COUNT = 22;

describe("audit trail known debt (docs/audits/audit-trail.md)", () => {
  it("debt registry size matches documented findings", () => {
    expect(AUDIT_TRAIL_KNOWN_DEBT_COUNT).toBe(22);
  });

  it.todo("AT-001: PROVIN pasūtījuma admin darbi bez centrālā žurnāla");
  it.todo("AT-002: PROVIN Izpildīts / termiņa statuss bez aktora");
  it.todo("AT-003: atskaites nosūtīšana - lokāls order-client-marks žurnāls");
  it.todo("AT-004: sūtījumu žurnāla ieraksts var neizdoties pēc veiksmīga e-pasta");
  it.todo("AT-005: PROVIN env admin aktors bez stabila actor id");
  it.todo("AT-006: change-history nav append-only Blob līmenī (allowOverwrite)");
  it.todo("AT-007: change-history apgriešana pie ADMIN_CHANGE_HISTORY_LIMIT");
  it.todo("AT-008: sensitīvie dati change-history difos un snapshot");
  it.todo("AT-009: staff audit PII meta un mutējams kopdokuments");
  it.todo("AT-010: staff audit AUDIT_CAP apgriešana");
  it.todo("AT-011: staff žurnāla laiks UI bez Europe/Riga");
  it.todo("AT-012: B2B partnera dati un cenas bez audit trail");
  it.todo("AT-013: B2B maka manuālā korekcija bez admin actor id");
  it.todo("AT-014: atmaksa/refund ārpus vienotā žurnāla");
  it.todo("AT-015: B2B demo pasūtījuma dzēšana bez vēstures");
  it.todo("AT-016: maksas avotu ielāde un bg-jobs bez operatora žurnāla");
  it.todo("AT-017: pavadzīmes waybill_result auditā - pieprasītājs ne izpildītājs");
  it.todo("AT-018: IRISS mīkstā dzēšana nav change-history");
  it.todo("AT-019: dīlera dati / Autoparks piegāde - lokāls žurnāls bez actor");
  it.todo("AT-020: slēdži un vides iestatījumi bez admin audit");
  it.todo("AT-021: trūkst centrālā failure audit mēģinājumiem");
  it.todo("AT-022: IRISS/B2B statusa maiņa daļēji reģistrēta - PROVIN analogs trūkst");
});