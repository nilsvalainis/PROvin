import { describe, expect, it } from "vitest";
import { isAdminSaveShortcut } from "@/lib/admin-save-state";

/** Atvērtie parādi - sk. docs/audits/keyboard-shortcuts.md */
export const KEYBOARD_SHORTCUTS_KNOWN_DEBT_COUNT = 20;

const KBD_DEBT: { id: string; title: string }[] = [
  { id: "KBD-001", title: "decentralizēti globālie keydown klausītāji (~68 components)" },
  { id: "KBD-002", title: "AdminGlobalSearch ⌘K/Ctrl+K bez fokusa ievades laukā (MOD-010)" },
  { id: "KBD-003", title: "⌘S/Ctrl+S saglabā no jebkura fokusa (MOD-011, lēmums)" },
  { id: "KBD-004", title: "nav IME composition aizsardzības globālajiem īsceļiem" },
  { id: "KBD-005", title: "vairāki Esc/bultu listeneri bez stack (MOD-012)" },
  { id: "KBD-006", title: "/ meklēšanai IRISS sarakstā - labs paraugs, trūkst isComposing" },
  { id: "KBD-007", title: "AdminPhotoLightbox bultiņas un +/- bez editable guard" },
  { id: "KBD-008", title: "PdPhotoSorter priekšskatījums - bultiņas uz window bez preventDefault" },
  { id: "KBD-009", title: "IrissOfferPublicGallery lightbox bultiņas bez preventDefault" },
  { id: "KBD-010", title: "rich comment ⌘B/I/U lokāli - dokumentēt kopā ar globālo ⌘S" },
  { id: "KBD-011", title: "WaybillReplaceDialog Esc neatbilst komentāram" },
  { id: "KBD-012", title: "HeaderClient Esc listener montēts visu laiku" },
  { id: "KBD-013", title: "AdminGlobalSearch Enter bubulē no search input" },
  { id: "KBD-014", title: "AdminOrderCopilot Enter sūta, Shift+Enter rinda (apzināti)" },
  { id: "KBD-015", title: "AdminMobileChrome meklēšanas Enter bez preventDefault" },
  { id: "KBD-016", title: "isAdminSaveShortcut Mac/Windows - etalons citiem īsceļiem" },
  { id: "KBD-017", title: "AdminDealerExtraMenu tastatūra (MOD-016)" },
  { id: "KBD-018", title: "AdminOtherPdfMenu etalons izvēlnēm (MOD-020 atsauce)" },
  { id: "KBD-019", title: "OrderDetailWorkspace portfolio modālis - atsevišķs Esc" },
  { id: "KBD-020", title: "nav operatora īsceļu dokumentācijas" },
];

describe("tastatūras īsceļu audits (known debt)", () => {
  it("KEYBOARD_SHORTCUTS_KNOWN_DEBT_COUNT sakrīt ar KBD sarakstu", () => {
    expect(KBD_DEBT.length).toBe(KEYBOARD_SHORTCUTS_KNOWN_DEBT_COUNT);
  });

  for (const { id, title } of KBD_DEBT) {
    it.todo(`${id}: ${title}`);
  }
});

describe("tastatūras īsceļu audits (lib uzvedība)", () => {
  it("KBD-016: isAdminSaveShortcut atpazīst ⌘S un Ctrl+S, noraida Shift+⌘S", () => {
    expect(isAdminSaveShortcut({ key: "s", metaKey: true, ctrlKey: false, shiftKey: false, altKey: false })).toBe(true);
    expect(isAdminSaveShortcut({ key: "S", metaKey: false, ctrlKey: true, shiftKey: false, altKey: false })).toBe(true);
    expect(isAdminSaveShortcut({ key: "s", metaKey: true, ctrlKey: false, shiftKey: true, altKey: false })).toBe(false);
    expect(isAdminSaveShortcut({ key: "k", metaKey: true, ctrlKey: false, shiftKey: false, altKey: false })).toBe(false);
  });
});