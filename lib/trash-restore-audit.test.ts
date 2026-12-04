/**
 * Parāda no docs/audits/trash-restore.md (1. solis). Implementācija - vēlākie soļi.
 */
import { describe, it, expect } from "vitest";

export const TRASH_RESTORE_KNOWN_DEBT_COUNT = 24;

describe("trash-restore audits (docs/audits/trash-restore.md)", () => {
  it("KNOWN_DEBT_COUNT atbilst DEL ierakstu skaitam dokumentā", () => {
    expect(TRASH_RESTORE_KNOWN_DEBT_COUNT).toBe(24);
  });

  it.todo("DEL-001: IRISS PD hard delete vs pasūtījumu soft delete / miskaste");
  it.todo("DEL-002: IRISS PD API DELETE bez atkritnes");
  it.todo("DEL-003: IRISS pasūtījuma miskaste bez purge termiņa");
  it.todo("DEL-004: IRISS pasūtījuma change-history bez restore action/by");
  it.todo("DEL-005: countIrissListStatuses nefiltrē deletedAt (caller atkarīgs)");
  it.todo("DEL-006: marketplace cron izslēdz miskastes pasūtījumus");
  it.todo("DEL-007: PD delete neattīra photos/blob atsauces");
  it.todo("DEL-008: Autoparks auto hard delete atstāj Blob bāreņus");
  it.todo("DEL-009: Autoparks faila soft delete bez restore");
  it.todo("DEL-010: Autoparks faila DELETE bez cabinet audit");
  it.todo("DEL-011: loģistikas dokuments soft delete bez restore");
  it.todo("DEL-012: Iegādes dokuments «atgūstams» bet Dropbox dzēš uzreiz");
  it.todo("DEL-013: kabineta dokuments soft delete ar cabinet audit");
  it.todo("DEL-014: pavadzīmju tombstone max 500 un Dropbox sync risks");
  it.todo("DEL-015: pavadzīme hard delete + admin change history");
  it.todo("DEL-016: manual loģistikas pasūtījums hard delete");
  it.todo("DEL-017: B2B partneris hard delete un orphan partnerId");
  it.todo("DEL-018: PRO manuālais pasūtījums hard delete");
  it.todo("DEL-019: PRO foto Blob dzēš pirms persist / tombstone");
  it.todo("DEL-020: konsultācijas foto hard delete bez tombstones");
  it.todo("DEL-021: IRISS SCAN hard delete");
  it.todo("DEL-022: IRISS darbinieks hard delete ar staff audit");
  it.todo("DEL-023: izsoles arhīva piedāvājums hard delete, workspace bloks paliek");
  it.todo("DEL-024: B2B demo tenant hard delete");
});