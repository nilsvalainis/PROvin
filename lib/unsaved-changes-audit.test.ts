import { describe, expect, it, vi } from "vitest";
import {
  workspaceAdminSaveButtonState,
  workspaceSaveIndicatorSaved,
} from "@/lib/admin-workspace-save-indicator";
import {
  messageTemplateEditorDirty,
  messageTemplateEditorBaseline,
} from "@/lib/message-template-editor-dirty";
import {
  irissInterceptInternalNavigate,
  irissSaveBeforeNavigate,
  registerIrissUnsavedNavBridge,
} from "@/lib/iriss-unsaved-nav-bridge";
import { ap2PendingPatchCount, ap2WaitPendingPatches } from "@/components/admin/iriss-autoparks-v2/ap2-save";

/** Atlikušie parādi pēc 2. solīa drošajiem labojumiem (`docs/audits/unsaved-changes.md`). */
export const UNSAVED_CHANGES_KNOWN_DEBT_COUNT = 15;

const templateRow = {
  id: "t1",
  channel: "email" as const,
  group: "g",
  title: "T",
  body: "Sveiki {{name}}",
  vars: [],
  overridden: false,
  override: null,
};

describe("nesaglabātu izmaiņu audits", () => {
  it("uztur zināmo parāda skaitu", () => {
    expect(UNSAVED_CHANGES_KNOWN_DEBT_COUNT).toBe(15);
  });

  it("UC-003: mobilais saglabāts tikai pēc servera apstiprinājuma", () => {
    expect(
      workspaceSaveIndicatorSaved({
        autosaveStatus: "idle",
        saveServerOk: true,
        saveBusy: false,
      }),
    ).toBe(false);
    expect(
      workspaceSaveIndicatorSaved({
        autosaveStatus: "saved",
        saveServerOk: false,
        saveBusy: false,
      }),
    ).toBe(false);
    expect(
      workspaceSaveIndicatorSaved({
        autosaveStatus: "saved",
        saveServerOk: true,
        saveBusy: false,
      }),
    ).toBe(true);
  });

  it("UC-003: desktop saglabāts stāvoklis bez veiksmīga servera nav zaļš", () => {
    expect(
      workspaceAdminSaveButtonState({
        saveBusy: false,
        autosaveStatus: "saved",
        saveFlash: true,
        saveServerOk: false,
        orderDraftPersistenceEnabled: true,
      }),
    ).toBe("error");
    expect(
      workspaceAdminSaveButtonState({
        saveBusy: false,
        autosaveStatus: "saved",
        saveFlash: true,
        saveServerOk: true,
        orderDraftPersistenceEnabled: true,
      }),
    ).toBe("saved");
  });

  it("UC-004: šablonu redaktors atpazīst dirty pret bāzlīnju", () => {
    const base = messageTemplateEditorBaseline(templateRow);
    expect(base.body).toBe("Sveiki {{name}}");
    expect(messageTemplateEditorDirty(templateRow, base.subject, base.body)).toBe(false);
    expect(messageTemplateEditorDirty(templateRow, base.subject, `${base.body}!`)).toBe(true);
  });

  it("UC-009: navigācijas bridge interceptē, kad dirty", () => {
    registerIrissUnsavedNavBridge({
      interceptNavigate: (href) => href === "/admin/iriss/pasutijumi",
    });
    expect(irissInterceptInternalNavigate("/admin/iriss/pasutijumi")).toBe(true);
    expect(irissInterceptInternalNavigate("/admin/dashboard")).toBe(false);
    registerIrissUnsavedNavBridge(null);
  });

  it("UC-010: saglabā pirms navigācijas, ja dirty", async () => {
    const save = vi.fn(async () => ({ ok: true }));
    await expect(irissSaveBeforeNavigate(true, save)).resolves.toBe(true);
    expect(save).toHaveBeenCalledOnce();
    await expect(irissSaveBeforeNavigate(false, save)).resolves.toBe(true);
  });

  it("UC-016: ap2WaitPendingPatches gaida beigās", async () => {
    expect(ap2PendingPatchCount()).toBe(0);
    await expect(ap2WaitPendingPatches()).resolves.toBeUndefined();
  });

  it.todo("UC-001: PRO pasūtījums - lietotāja confirm dialogs iziešanai (lēmums Claude/Nils)");
  it.todo("UC-002: PRO darba zona AdminSaveButton dirty indikators pogā");
  it.todo("UC-008: B2B jauns partneris - Aizvērt bez apstiprinājuma (lēmums Claude/Nils)");
  it.todo("UC-012: IRISS radars - Esc/dzēšanas navigācijas malas");
  it.todo("UC-013: IRISS lietotāji - pārslēgt/aizvērt sarakstā ar dirty (beforeunload ir)");
  it.todo("UC-014: Autoparks inline Esc (lēmums Claude/Nils)");
  it.todo("UC-017: Konsultācija - salīdzināt ar PRO flush modeli");
  it.todo("UC-018: AdminOrderDetailView orderEdits - dokumentācija / apvienošana");
  it.todo("UC-019: Piedāvājums - autosave/manuālā race uzlabojumi");
  it.todo("UC-020: Piedāvājums - Saglabāts laika etiķete");
  it.todo("UC-022: PKD komisijas rēķins - unsaved guard");
  it.todo("UC-023: AdminSavableTextField - skaidrojums vs serveris");
  it.todo("UC-025: PRO divas cilnes - presence UI");
  it.todo("UC-026: IRISS invite modālis dirty confirm");
  it.todo("UC-028: Piedāvājums jauns - ilgstoša guard (dokumentēts)");
});