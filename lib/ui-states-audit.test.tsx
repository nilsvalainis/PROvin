/**
 * AUDITS 1. solis: UI stāvokļu konsekvence (ielāde / tukšs / kļūda / daļēji dati).
 * Aktīvie testi - esošie palīgi un labie paraugi; parāds - it.todo (sk. docs/audits/ui-states.md).
 */
import { describe, expect, it } from "vitest";

import { StaffListPlaceholder } from "@/components/admin/IrissStaffUsersClient";
import { IrissLogistikaPrintList } from "@/components/admin/iriss-logistika/IrissLogistikaPrintList";
import { adminSaveLabel } from "@/lib/admin-save-state";
import { dealerCheckEmptyStateText } from "@/lib/dealer-check";
import { renderHtml, renderText } from "@/lib/test-render";

/** Jāsinhronizē ar `it.todo` skaitu šajā failā (ieskaitot lēmuma rindu). */
export const UI_STATES_KNOWN_DEBT_COUNT = 27;

describe("UI stāvokļu palīgi un labie paraugi", () => {
  it("dealerCheckEmptyStateText ir latvisks CTA, nevis «nav datu»", () => {
    const text = dealerCheckEmptyStateText();
    expect(text).toMatch(/Ielādēt/i);
    expect(text).not.toMatch(/nav datu/i);
    expect(text).not.toMatch(/—|–/);
  });

  it("adminSaveLabel kļūdas stāvoklī rāda atkārtotu saglabāšanu", () => {
    expect(adminSaveLabel("error", false)).toBe("Mēģināt vēlreiz");
    expect(adminSaveLabel("saving", true)).toBe("Saglabā…");
  });

  it("StaffListPlaceholder ielādē nerāda tukšā saraksta tekstu", () => {
    const html = renderHtml(<StaffListPlaceholder state="loading" empty onRetry={() => undefined} />);
    expect(html).toContain('data-testid="staff-list-loading"');
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain("Nav lietotāju");
  });

  it("StaffListPlaceholder kļūdā piedāvā «Mēģināt vēlreiz»", () => {
    const text = renderText(<StaffListPlaceholder state="error" onRetry={() => undefined} />);
    expect(text).toContain("Neizdevās ielādēt");
    expect(text).toContain("Mēģināt vēlreiz");
  });

  it("IrissLogistikaPrintList tukšam sarakstam dod skaidru LV paskaidrojumu", () => {
    const text = renderText(<IrissLogistikaPrintList heading="x" meta="y" rows={[]} />);
    expect(text).toContain("Kartē nav auto ar adresi.");
  });
});

describe("UI stāvokļu audits - zināmais parāds (AUDITS 1. solis)", () => {
  it.todo("U01 P1: AdminAuditKnowledgePanelV2 - tukšās tabulas mirgošana pirms ielādes");
  it.todo("U02 P1: AdminAuditKnowledgePanelV2 - kļūda bez «Mēģināt vēlreiz»");
  it.todo("U03 P1: AdminGlobalSearch - kļūda maskēta kā tukši rezultāti");
  it.todo("U04 P1: app - nav error.tsx segmentos");
  it.todo("U05 P1: B2bPartnerArchive - fetch kļūda kā tukšs arhīvs");
  it.todo("U06 P2: B2bDemoOrdersClient - klusa load kļūda");
  it.todo("U07 P2: B2bPartnerWalletLedger - null kamēr ielādē");
  it.todo("U08 P2: B2bPartnerBusinessPoga - null kamēr ielādē");
  it.todo("U09 P2: B2bPartnerRawData - polls beidzas bez failed + retry");
  it.todo("U10 P2: AdminPersistenceHealthBanner - loading return null");
  it.todo("U11 P2: AdminPushToggle - loading return null");
  it.todo("U12 P2: IrissWaybillPdfSheet - PDF kļūda bez retry");
  it.todo("U13 P2: AutoparksV2PhotoPicker - ielāde/kļūda kā ap2-empty");
  it.todo("U14 P2: AutoparksV2Pamata/Cenu/Iegade - pirma ielade bez skeleton");
  it.todo("U15 P3: PdImportPanel - Ielade bez aria-busy");
  it.todo("U16 P3: IrissPasutijumiListClient - client refetch loading");
  it.todo("U17 P3: IrissLogistikaClient - daļēju avotu kļūdas dokumentācija");
  it.todo("U19 P3: AdminDealerCheckPage - «Mēģini» vs «Mēģināt»");
  it.todo("U20 P3: AdminCsddPaidReportButton - kļūdas teksts bez pogas");
  it.todo("U21 P3: AdminGlobalSearch - vājš loading indikators");
  it.todo("U22 P3: VinDecoderTool - VIN loading konsekvence");
  it.todo("U23 P3: publiska app/[locale] - bez loading.tsx");
  it.todo("U24 P3: AdminVinScanV4 - daļēji avoti (pārskatīt)");
  it.todo("U25 P2: listAdminOrders manual fetch - klusa kļūda");
  it.todo("U26 P3: AdminOutvinDataSourcesCard - daļēja ielāde");
  it.todo("U31 P3: IrissWaybillSavePdfButton - retry frāze");
  it.todo("lēmums Claude/Nils: kopīgas LV UI stāvokļu / retry konstantes lib/");
});