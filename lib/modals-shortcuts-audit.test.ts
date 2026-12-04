import { describe, it, expect } from "vitest";

/** Saskaņā ar docs/audits/modals-shortcuts.md (atjaunināt kopā ar jauniem MOD-ID). */
export const MODALS_SHORTCUTS_KNOWN_DEBT_COUNT = 22;

const MOD_DEBT: { id: string; title: string }[] = [
  { id: "MOD-001", title: "nav kopīga Tab fokusa slazda modāļos" },
  { id: "MOD-002", title: "fokuss reti atgriežas uz atvērēja pogu pēc aizvēršanas" },
  { id: "MOD-003", title: "IrissUnsavedChangesGuard bez Esc un fokusa slazda" },
  { id: "MOD-004", title: "AdminSendReportDialog bez Esc" },
  { id: "MOD-005", title: "AdminClientSendShell bez Esc" },
  { id: "MOD-006", title: "dīlera sūtīšanas logs aizveras bez dirty apstiprinājuma" },
  { id: "MOD-007", title: "AdminDealerRefundDialog bez Esc" },
  { id: "MOD-008", title: "AdminAuditSendDialog bez Esc" },
  { id: "MOD-009", title: "AdminResponsiveModal fons ar onClick nevis backdrop-safe" },
  { id: "MOD-010", title: "AdminGlobalSearch ⌘K nerēķina fokusu ievades laukā" },
  { id: "MOD-011", title: "⌘S saglabā arī ievades laukā (apzināta politika)" },
  { id: "MOD-012", title: "nav modāļu stack koordinatora z-index un Esc" },
  { id: "MOD-013", title: "send dialogi bez useAdminScrollLock" },
  { id: "MOD-014", title: "body.style.overflow paralelā ar admin-scroll-lock" },
  { id: "MOD-015", title: "autoparks v2 modāļi nepilnīga aria un backdrop" },
  { id: "MOD-016", title: "AdminDealerExtraMenu role=dialog popoveram" },
  { id: "MOD-017", title: "CookieConsent bez aria-modal un Esc" },
  { id: "MOD-018", title: "SSR atgriež dialogu bez portāla" },
  { id: "MOD-019", title: "AdminPhotoLightbox bez fokusa slazda un sākuma fokusa" },
  { id: "MOD-020", title: "AdminOtherPdfMenu etalons (dokumentācijas atsauce)" },
  { id: "MOD-021", title: "HeroOrderCardV6 sheet bez scroll lock" },
  { id: "MOD-022", title: "BlackFridayB atsevišķs body.overflow mehānisms" },
];

describe("modāļu un tastatūras saīsņu audits (known debt)", () => {
  it("MODALS_SHORTCUTS_KNOWN_DEBT_COUNT sakrīt ar MOD sarakstu", () => {
    expect(MOD_DEBT.length).toBe(MODALS_SHORTCUTS_KNOWN_DEBT_COUNT);
  });

  for (const { id, title } of MOD_DEBT) {
    it.todo(`${id}: ${title}`);
  }
});