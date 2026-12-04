import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Atvērtie parādi pēc 2. solī - sk. docs/audits/modals-shortcuts.md */
export const MODALS_SHORTCUTS_KNOWN_DEBT_COUNT = 13;

const MOD_DEBT: { id: string; title: string }[] = [
  { id: "MOD-001", title: "nav kopīga Tab fokusa slazda visos modāļos (tikai send/unsaved/responsive)" },
  { id: "MOD-002", title: "fokusa atgriešana nav visos overlay (tikai useDialogA11y)" },
  { id: "MOD-006", title: "dīlera sūtīšanas logs aizveras bez dirty apstiprinājuma" },
  { id: "MOD-010", title: "AdminGlobalSearch ⌘K nerēķina fokusu ievades laukā" },
  { id: "MOD-011", title: "⌘S saglabā arī ievades laukā (apzināta politika)" },
  { id: "MOD-014", title: "body.style.overflow paralelā ar admin-scroll-lock" },
  { id: "MOD-015", title: "autoparks v2 modāļi nepilnīga aria un backdrop" },
  { id: "MOD-016", title: "AdminDealerExtraMenu role=dialog popoveram" },
  { id: "MOD-017", title: "CookieConsent bez aria-modal un Esc" },
  { id: "MOD-019", title: "AdminPhotoLightbox bez fokusa slazda un sākuma fokusa" },
  { id: "MOD-020", title: "AdminOtherPdfMenu etalons (dokumentācijas atsauce)" },
  { id: "MOD-021", title: "HeroOrderCardV6 sheet bez scroll lock" },
  { id: "MOD-022", title: "BlackFridayB atsevišķs body.overflow mehānisms" },
];

function read(rel: string): string {
  return readFileSync(join(process.cwd(), rel), "utf8");
}

describe("modāļu un tastatūras saīsņu audits (known debt)", () => {
  it("MODALS_SHORTCUTS_KNOWN_DEBT_COUNT sakrīt ar MOD sarakstu", () => {
    expect(MOD_DEBT.length).toBe(MODALS_SHORTCUTS_KNOWN_DEBT_COUNT);
  });

  for (const { id, title } of MOD_DEBT) {
    it.todo(`${id}: ${title}`);
  }
});

describe("2. solis: labotie MOD (reģistrācijas testi)", () => {
  it("MOD-003: IrissUnsavedChangesGuard - Esc un focus trap", () => {
    const s = read("components/admin/IrissUnsavedChangesGuard.tsx");
    expect(s).toContain("useDialogA11y");
    expect(s).toContain("onEscape: cancel");
    expect(s).toContain("data-iriss-unsaved-primary");
  });

  it("MOD-004: AdminSendReportDialog - Esc, backdrop-safe, portāls pēc mount", () => {
    const s = read("components/admin/AdminSendReportDialog.tsx");
    expect(s).toContain("useDialogA11y");
    expect(s).toContain("useModalBackdropClose");
    expect(s).toContain("AdminDialogBodyPortal");
    expect(s).not.toContain('typeof document === "undefined") return dialog');
  });

  it("MOD-005: AdminClientSendShell - useDialogA11y send čaulā", () => {
    const s = read("components/admin/AdminClientSendShell.tsx");
    expect(s).toContain("useDialogA11y");
    expect(s).toMatch(/role="dialog"/);
    expect(s).toContain('role="presentation"');
  });

  it("MOD-007: AdminDealerRefundDialog - Esc un a11y panelis", () => {
    const s = read("components/admin/AdminDealerRefundDialog.tsx");
    expect(s).toContain("useDialogA11y");
    expect(s).toContain("AdminDialogBodyPortal");
  });

  it("MOD-008: AdminAuditSendDialog - portāls caur AdminDialogBodyPortal", () => {
    const s = read("components/admin/AdminAuditSendDialog.tsx");
    expect(s).toContain("AdminDialogBodyPortal");
    expect(s).not.toContain("createPortal(dialog, document.body)");
  });

  it("MOD-009: AdminResponsiveModal - backdrop-safe un useDialogA11y", () => {
    const s = read("components/admin/AdminResponsiveModal.tsx");
    expect(s).toContain("useModalBackdropClose");
    expect(s).toContain("useDialogA11y");
    expect(s).toContain("{...backdropClose}");
  });

  it("MOD-013: useDialogA11y bloķē admin ritināšanu", () => {
    expect(read("lib/use-dialog-a11y.ts")).toContain("acquireAdminScrollLock");
  });

  it("MOD-018: send portāli neredz dialogu SSR", () => {
    for (const file of [
      "components/admin/AdminSendReportDialog.tsx",
      "components/admin/AdminDealerSendDialog.tsx",
      "components/admin/AdminDealerRefundDialog.tsx",
      "components/admin/AdminAuditSendDialog.tsx",
    ]) {
      const s = read(file);
      expect(s).toContain("AdminDialogBodyPortal");
      expect(s).not.toContain('typeof document === "undefined") return dialog');
    }
  });
});