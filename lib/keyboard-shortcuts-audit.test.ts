import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isAdminSaveShortcut } from "@/lib/admin-save-state";
import { isKeyboardEventComposing } from "@/lib/keyboard-event-guards";

/** Atvērtie parādi pēc 2. solī - sk. docs/audits/keyboard-shortcuts.md */
export const KEYBOARD_SHORTCUTS_KNOWN_DEBT_COUNT = 14;

const KBD_DEBT: { id: string; title: string }[] = [
  { id: "KBD-001", title: "decentralizēti globālie keydown klausītāji (~68 components)" },
  { id: "KBD-002", title: "AdminGlobalSearch ⌘K/Ctrl+K bez fokusa ievades laukā (MOD-010, lēmums)" },
  { id: "KBD-003", title: "⌘S/Ctrl+S saglabā no jebkura fokusa (MOD-011, lēmums)" },
  { id: "KBD-005", title: "vairāki Esc/bultu listeneri bez stack (MOD-012)" },
  { id: "KBD-006", title: "/ īsceļis vs pārlūka quick find (lēmums Claude/Nils)" },
  { id: "KBD-007", title: "AdminPhotoLightbox bultiņas un +/- bez editable guard" },
  { id: "KBD-010", title: "rich comment ⌘B/I/U lokāli - dokumentēt kopā ar globālo ⌘S (lēmums)" },
  { id: "KBD-011", title: "WaybillReplaceDialog Esc politika (lēmums Claude/Nils)" },
  { id: "KBD-013", title: "AdminGlobalSearch Enter bubulē no search input" },
  { id: "KBD-014", title: "AdminOrderCopilot Enter sūta, Shift+Enter rinda (apzināti)" },
  { id: "KBD-017", title: "AdminDealerExtraMenu tastatūra (MOD-016)" },
  { id: "KBD-018", title: "AdminOtherPdfMenu etalons izvēlnēm (MOD-020 atsauce)" },
  { id: "KBD-019", title: "OrderDetailWorkspace portfolio modālis - atsevišķs Esc" },
  { id: "KBD-020", title: "nav operatora īsceļu dokumentācijas (lēmums Claude/Nils)" },
];

function read(rel: string): string {
  return readFileSync(join(process.cwd(), rel), "utf8");
}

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

  it("KBD-004: isKeyboardEventComposing IME un 229", () => {
    expect(isKeyboardEventComposing({ isComposing: true })).toBe(true);
    expect(isKeyboardEventComposing({ keyCode: 229 })).toBe(true);
  });
});

describe("2. solis: labotie KBD (reģistrācijas testi)", () => {
  it("KBD-004: globālie īsceļi izmanto isKeyboardEventComposing", () => {
    for (const file of [
      "components/admin/AdminGlobalSearch.tsx",
      "components/admin/AdminSaveButton.tsx",
      "components/admin/IrissPasutijumiListClient.tsx",
    ]) {
      const s = read(file);
      expect(s).toContain("isKeyboardEventComposing");
    }
  });

  it("KBD-003: AdminSaveButton ignorē repeat (dubulta saglabāšana)", () => {
    expect(read("components/admin/AdminSaveButton.tsx")).toContain("isKeyboardShortcutRepeat");
  });

  it("KBD-012: HeaderClient Esc tikai atvērtai izvēlnei", () => {
    const s = read("components/HeaderClient.tsx");
    expect(s).toMatch(/if \(!mobileMenuOpen\) return/);
    expect(s).toContain("[mobileMenuOpen]");
  });

  it("KBD-015: AdminMobileChrome meklēšanas Enter ar preventDefault", () => {
    const s = read("components/admin/mobile/AdminMobileChrome.tsx");
    expect(s).toMatch(/e\.key === "Enter"[\s\S]*e\.preventDefault\(\)/);
  });

  it("KBD-008: PdPhotoSorter bultiņas ar preventDefault", () => {
    expect(read("components/admin/iriss-piedavajumi/PdPhotoSorter.tsx")).toMatch(/ArrowRight[\s\S]*preventDefault/);
  });

  it("KBD-009: IrissOfferPublicGallery bultiņas ar preventDefault", () => {
    expect(read("components/iriss-offer-public/IrissOfferPublicGallery.tsx")).toMatch(/ArrowRight[\s\S]*preventDefault/);
  });

  it("KBD-011: WaybillReplaceDialog komentārs atbilst Esc uzvedībai", () => {
    expect(read("components/admin/IrissWaybillMobileForm.tsx")).toContain("Escape, «Nē» un fons izsauc onNo");
  });
});