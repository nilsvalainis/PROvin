import { describe, expect, it } from "vitest";

/** Jāsakrīt ar `docs/audits/unsaved-changes.md` UC-* skaitu (tikai atklātie parādi). */
export const UNSAVED_CHANGES_KNOWN_DEBT_COUNT = 28;

describe("nesaglabātu izmaiņu audits (zināmais parāds)", () => {
  it("uztur zināmo parāda skaitu", () => {
    expect(UNSAVED_CHANGES_KNOWN_DEBT_COUNT).toBe(28);
  });

  it.todo("UC-001: PRO pasūtījums - navigācija/tab aizvēršana bez lietotāja confirm, tikai flush");
  it.todo("UC-002: PRO darba zona AdminSaveButton bez dirty indikatora");
  it.todo("UC-003: PRO mobilais Saglabāts statuss var šķist veiksmīgs pēc kļūdas");
  it.todo("UC-004: Tekstu šabloni - AdminSaveButton vienmēr dirty");
  it.todo("UC-005: Tekstu šabloni - šablona/kanāla pārslēgšana zaudē nesaglabāto");
  it.todo("UC-006: Blogu redaktors - nav nesaglabātu izmaiņu aizsardzības");
  it.todo("UC-007: B2B partnera rediģēšana - nav dirty/guard");
  it.todo("UC-008: B2B jauns partneris - Aizvērt bez apstiprinājuma");
  it.todo("UC-009: IrissUnsavedChangesGuard neķer router.push/replace");
  it.todo("UC-010: IRISS pasūtījums - Jauns PD navigācija bez save");
  it.todo("UC-011: IRISS pasūtījums - PD no sludinājuma/legacy bez save");
  it.todo("UC-012: IRISS radars - Esc/dzēšanas navigācijas malas");
  it.todo("UC-013: IRISS lietotāji - pārslēgt/aizvērt ar dirty sadaļām");
  it.todo("UC-014: Autoparks inline - Esc atmet bez saglabāšanas");
  it.todo("UC-015: Autoparks inline - tab aizvēršana pirms blur saglabāšanas");
  it.todo("UC-016: Autoparks kabinets - cilnes maiņa nesagaida PATCH");
  it.todo("UC-017: Konsultācija - tikai localStorage beforeunload");
  it.todo("UC-018: AdminOrderDetailView orderEdits - flush bez dialoga");
  it.todo("UC-019: Piedāvājums - autosave un manuālā darbība race mitigācija");
  it.todo("UC-020: Piedāvājums - Saglabāts laiks no updatedAt");
  it.todo("UC-021: Izmaksas CostEditForm - dubulta submit iespēja");
  it.todo("UC-022: PKD komisijas rēķins - nav unsaved guard");
  it.todo("UC-023: AdminSavableTextField - Saglabāt ≠ serveris");
  it.todo("UC-024: Globālā meklēšana router.push IRISS kontekstā");
  it.todo("UC-025: PRO divas cilnes - konflikta UI vs paralēla rediģēšana");
  it.todo("UC-026: IRISS lietotāji - invite modālis bez dirty confirm");
  it.todo("UC-027: B2B partneris - validācijas kļūda, ievads paliek (pārbaude)");
  it.todo("UC-028: Piedāvājums jauns - nav ilgstoša guard (dokumentēts)");
});