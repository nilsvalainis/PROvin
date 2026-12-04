import { describe, it, expect } from "vitest";

/** Jāsaskan ar FB-ID skaitu docs/audits/action-feedback.md. */
export const ACTION_FEEDBACK_KNOWN_DEBT_COUNT = 30;

describe("action-feedback audit debt (docs/audits/action-feedback.md)", () => {
  it("tracks known debt count", () => {
    expect(ACTION_FEEDBACK_KNOWN_DEBT_COUNT).toBe(30);
  });

  it.todo("FB-001: manual order delete surfaces failure to the operator");
  it.todo("FB-002: mobile menu layout PUT shows sync failure");
  it.todo("FB-003: mobile menu layout GET hints when server layout missing");
  it.todo("FB-004: IrissSaitesPanel shows load error instead of null");
  it.todo("FB-005: IrissSaitesPanel POST sent/create reports failure");
  it.todo("FB-006: route template list DELETE checks res.ok");
  it.todo("FB-007: waybill plate strip distinguishes fetch error from empty");
  it.todo("FB-008: AdminWhatsAppPdfSendButton maps errors to Latvian");
  it.todo("FB-009: ConsultationDetailWorkspace maps WhatsApp PDF errors to Latvian");
  it.todo("FB-010: replace window.alert with consistent inline feedback in admin lists");
  it.todo("FB-011: AdminDealerDataJobStrip notice uses role=status or alert");
  it.todo("FB-012: IrissLogistikaRouteTemplatesPanel notice uses role=alert");
  it.todo("FB-013: AutoparksV2Izdevumi error uses role=alert");
  it.todo("FB-014: PdImportPanel cars fetch shows error state");
  it.todo("FB-015: B2bPartnerWalletLedger shows load error");
  it.todo("FB-016: IrissKomandaAivaramChat maps API error codes to Latvian");
  it.todo("FB-017: IrissKomandaAivaramChat Dropbox save uses Latvian message");
  it.todo("FB-018: AdminAuditDeadlineCell maps server errors before alert");
  it.todo("FB-019: AdminOrderCopilotPanel hides HTTP status from operator");
  it.todo("FB-020: AdminVinRegistrySourceBlock hides HTTP status from operator");
  it.todo("FB-021: OrderDetailWorkspace maps notify PDF save errors");
  it.todo("FB-022: contradiction-feedback POST failure visible or retried");
  it.todo("FB-023: order presence heartbeat failure policy documented or surfaced");
  it.todo("FB-024: IrissSaitesPanel copy failure message");
  it.todo("FB-025: unify copied-toast duration and aria-live");
  it.todo("FB-026: AdminOrdersTable swipe failure uses inline not alert");
  it.todo("FB-027: PiedavajumsDetail save error without HTTP code in text");
  it.todo("FB-028: IrissSludinajumiListClient sync error without raw error code");
  it.todo("FB-029: AdminMessageTemplatesPage maps errors to Latvian");
  it.todo("FB-030: LoginForm maps server error to Latvian");
});