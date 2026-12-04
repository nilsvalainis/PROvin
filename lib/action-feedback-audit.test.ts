import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
/** Atlikušie FB punkti ar it.todo / lēmums Claude/Nils (docs/audits/action-feedback.md). */
export const ACTION_FEEDBACK_KNOWN_DEBT_COUNT = 5;

const root = new URL("../", import.meta.url);

function readRepo(rel: string): string {
  return readFileSync(new URL(rel, root), "utf8");
}

describe("action-feedback audit debt (docs/audits/action-feedback.md)", () => {
  it("tracks remaining known debt count", () => {
    expect(ACTION_FEEDBACK_KNOWN_DEBT_COUNT).toBe(5);
  });

  it("FB-001: manual order delete surfaces failure to the operator", () => {
    const src = readRepo("components/admin/AdminOrdersTable.tsx");
    expect(src).toMatch(/ManualOrderDeleteButton[\s\S]*OPERATOR_DELETE_FAILED_LV/);
    expect(src).toMatch(/ManualOrderDeleteButton[\s\S]*role="alert"/);
  });

  it("FB-002/003: mobile menu layout sync hints", () => {
    const src = readRepo("components/admin/mobile/MenuGrid.tsx");
    expect(src).toMatch(/syncHint/);
    expect(src).toMatch(/role="status"/);
    expect(src).toMatch(/Neizdevās saglabāt izkārtojumu/);
  });

  it("FB-004/005/024: IrissSaitesPanel load and action errors", () => {
    const panel = readRepo("components/admin/iriss-saites/IrissSaitesPanel.tsx");
    expect(panel).toMatch(/loadError/);
    expect(panel).toMatch(/OPERATOR_COPY_FAILED_LV/);
    expect(panel).toMatch(/Mēģināt vēlreiz/);
    const section = readRepo("components/admin/iriss-saites/IrissSaitesSection.tsx");
    expect(section).toMatch(/actionError/);
    expect(section).toMatch(/role="alert"/);
  });

  it("FB-006/012: route template delete checks res.ok", () => {
    const src = readRepo("components/admin/iriss-logistika/IrissLogistikaRouteTemplatesPanel.tsx");
    expect(src).toMatch(/if \(!res\.ok\)/);
    expect(src).toMatch(/role="alert"/);
  });

  it("FB-007: waybill plate strip loadError", () => {
    const hook = readRepo("components/admin/useIrissWaybillPlateStrip.ts");
    expect(hook).toMatch(/loadError/);
    const strip = readRepo("components/admin/IrissPavadzimesPlateStrip.tsx");
    expect(strip).toMatch(/loadError/);
  });

  it("FB-008/009: WhatsApp PDF errors use neutral Latvian constant", () => {
    expect(readRepo("components/admin/AdminWhatsAppPdfSendButton.tsx")).toMatch(/OPERATOR_WHATSAPP_PDF_FAILED_LV/);
    expect(readRepo("components/admin/ConsultationDetailWorkspace.tsx")).toMatch(/OPERATOR_WHATSAPP_PDF_FAILED_LV/);
  });

  it.todo("FB-010: replace window.alert with consistent inline feedback in admin lists (lēmums Claude/Nils)");

  it("FB-011: dealer data job strip notice has role=status", () => {
    expect(readRepo("components/admin/AdminDealerDataJobStrip.tsx")).toMatch(/role="status"/);
  });

  it("FB-013: AutoparksV2Izdevumi error uses role=alert", () => {
    expect(readRepo("components/admin/iriss-autoparks-v2/AutoparksV2Izdevumi.tsx")).toMatch(/ap2-err" role="alert"/);
  });

  it("FB-014: PdImportPanel cars fetch shows error state", () => {
    expect(readRepo("components/admin/iriss-piedavajumi/PdImportPanel.tsx")).toMatch(/carsErr/);
    expect(readRepo("components/admin/iriss-piedavajumi/PdImportPanel.tsx")).toMatch(/role="alert"/);
  });

  it("FB-015: B2bPartnerWalletLedger shows load error", () => {
    const src = readRepo("components/b2b/B2bPartnerWalletLedger.tsx");
    expect(src).toMatch(/loadError/);
    expect(src).toMatch(/ledgerLoadError/);
  });

  it("FB-016/017: Komanda Aivaram chat sanitizes errors", () => {
    const src = readRepo("components/admin/IrissKomandaAivaramChat.tsx");
    expect(src).toMatch(/sanitizeOperatorMessage/);
    expect(src).toMatch(/Neizdevās saglabāt Dropbox\./);
  });

  it("FB-018: AdminAuditDeadlineCell sanitizes alert text", () => {
    expect(readRepo("components/admin/AdminAuditDeadlineCell.tsx")).toMatch(/sanitizeOperatorMessage/);
  });

  it("FB-019: AdminOrderCopilotPanel hides raw HTTP in operator errors", () => {
    const src = readRepo("components/admin/AdminOrderCopilotPanel.tsx");
    expect(src).not.toMatch(/Copilot kļūda \(HTTP/);
    expect(src).toMatch(/sanitizeOperatorMessage/);
  });

  it("FB-020: AdminVinRegistrySourceBlock hides HTTP in operator errors", () => {
    const src = readRepo("components/admin/AdminVinRegistrySourceBlock.tsx");
    expect(src).not.toMatch(/Ielāde neizdevās \(HTTP/);
  });

  it("FB-021: OrderDetailWorkspace sanitizes notify PDF save errors", () => {
    expect(readRepo("components/admin/OrderDetailWorkspace.tsx")).toMatch(/sanitizeOperatorMessage\(data\.message \|\| data\.error/);
  });

  it.todo("FB-022: contradiction-feedback POST failure visible or retried (lēmums Claude/Nils)");

  it.todo("FB-023: order presence heartbeat failure policy (lēmums Claude/Nils)");

  it.todo("FB-025: unify copied-toast duration and aria-live (lēmums Claude/Nils)");

  it.todo("FB-026: AdminOrdersTable swipe failure uses inline not alert (lēmums Claude/Nils)");

  it("FB-027: PiedavajumsDetail save error without HTTP code in text", () => {
    const src = readRepo("components/admin/iriss-piedavajumi/PiedavajumsDetail.tsx");
    expect(src).not.toMatch(/Neizdevās saglabāt \(\$\{res\.status\}/);
  });

  it("FB-028: IrissSludinajumiListClient sync error without raw error code", () => {
    const src = readRepo("components/admin/IrissSludinajumiListClient.tsx");
    expect(src).toMatch(/Notīrīt neizdevās\. Mēģini vēlreiz\./);
    expect(src).not.toMatch(/data\.error \?\? res\.status/);
  });

  it("FB-029: AdminMessageTemplatesPage maps errors via sanitizeOperatorMessage", () => {
    expect(readRepo("components/admin/AdminMessageTemplatesPage.tsx")).toMatch(/sanitizeOperatorMessage/);
  });

  it("FB-030: LoginForm maps server error via sanitizeOperatorMessage", () => {
    expect(readRepo("components/admin/LoginForm.tsx")).toMatch(/sanitizeOperatorMessage\(data\.error/);
  });
});