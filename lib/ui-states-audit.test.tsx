/**
 * AUDITS UI stāvokļu konsekvence - palīgi un atlikušais parāds (sk. docs/audits/ui-states.md).
 */
import { describe, expect, it } from "vitest";

import { StaffListPlaceholder } from "@/components/admin/IrissStaffUsersClient";
import { IrissLogistikaPrintList } from "@/components/admin/iriss-logistika/IrissLogistikaPrintList";
import { UiAsyncRetryAlert } from "@/components/UiAsyncRetryAlert";
import { adminSaveLabel } from "@/lib/admin-save-state";
import { dealerCheckEmptyStateText } from "@/lib/dealer-check";
import { UI_ASYNC_RETRY_LABEL } from "@/lib/ui-async-retry";
import { renderHtml, renderText } from "@/lib/test-render";

/** Jāsinhronizē ar `it.todo` skaitu šajā failā. */
export const UI_STATES_KNOWN_DEBT_COUNT = 14;

describe("UI stāvokļu palīgi un labie paraugi", () => {
  it("dealerCheckEmptyStateText ir latvisks CTA, nevis «nav datu»", () => {
    const text = dealerCheckEmptyStateText();
    expect(text).toMatch(/Ielādēt/i);
    expect(text).not.toMatch(/nav datu/i);
    expect(text).not.toMatch(/—|–/);
  });

  it("adminSaveLabel un UI_ASYNC_RETRY_LABEL sakrīt", () => {
    expect(adminSaveLabel("error", false)).toBe(UI_ASYNC_RETRY_LABEL);
  });

  it("StaffListPlaceholder ielādē nerāda tukšā saraksta tekstu", () => {
    const html = renderHtml(<StaffListPlaceholder state="loading" empty onRetry={() => undefined} />);
    expect(html).toContain('data-testid="staff-list-loading"');
    expect(html).not.toContain("Nav lietotāju");
  });

  it("StaffListPlaceholder izmanto kopīgo UiAsyncRetryAlert", () => {
    const text = renderText(<StaffListPlaceholder state="error" onRetry={() => undefined} />);
    expect(text).toContain(UI_ASYNC_RETRY_LABEL);
  });

  it("IrissLogistikaPrintList tukšam sarakstam dod skaidru LV paskaidrojumu", () => {
    const text = renderText(<IrissLogistikaPrintList heading="x" meta="y" rows={[]} />);
    expect(text).toContain("Kartē nav auto ar adresi.");
  });
});

describe("UI stāvokļu audits - atlikušais parāds", () => {
  it.todo("U11 P2: AdminPushToggle - loading return null");
  it.todo("U13 P2: AutoparksV2PhotoPicker - ielāde/kļūda kā ap2-empty");
  it.todo("U14 P2: AutoparksV2Pamata/Cenu/Iegade - pirma ielade bez skeleton");
  it.todo("U15 P3: PdImportPanel - Ielade bez aria-busy");
  it.todo("U16 P3: IrissPasutijumiListClient - client refetch loading");
  it.todo("U17 P3: IrissLogistikaClient - daļēju avotu kļūdas dokumentācija");
  it.todo("U19 P3: AdminDealerCheckPage - «Mēģini» vs «Mēģināt»");
  it.todo("U20 P3: AdminCsddPaidReportButton - kļūdas teksts bez pogas");
  it.todo("U22 P3: VinDecoderTool - VIN loading konsekvence");
  it.todo("U23 P3: publiska app/[locale] - bez loading.tsx");
  it.todo("U24 P3: AdminVinScanV4 - daļēji avoti (pārskatīt)");
  it.todo("U26 P3: AdminOutvinDataSourcesCard - daļēja ielāde");
  it.todo("U31 P3: IrissWaybillSavePdfButton - retry frāze");
  it.todo("B2bPartnerBusinessPoga: ielādes indikators kamēr gaida API (lēmums Claude/Nils)");
});