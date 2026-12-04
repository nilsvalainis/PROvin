import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** Jāsakrīt ar TXO tabulas rindu skaitu docs/audits/text-overflow.md (bez TXO-OK). */
export const TEXT_OVERFLOW_KNOWN_DEBT_COUNT = 28;

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

const sources = {
  globalSearch: "components/admin/AdminGlobalSearch.tsx",
  mobileChrome: "components/admin/mobile/AdminMobileChrome.tsx",
  orderRoom: "components/admin/IrissOrderRoom.tsx",
  vinScanTable: "components/admin/AdminVinScanSourceTable.tsx",
  sourceHeader: "components/admin/AdminSourceBlockHeader.tsx",
  attachmentRow: "components/admin/AdminSavableAttachmentRow.tsx",
  breadcrumbs: "components/seo/PageBreadcrumbs.tsx",
  offerChrome: "components/iriss-offer-public/IrissOfferPublicChrome.tsx",
  offerForm: "components/admin/IrissOfferForm.tsx",
  staffShell: "components/admin/IrissStaffAppShell.tsx",
  staffUsers: "components/admin/IrissStaffUsersClient.tsx",
  pavadzimes: "components/admin/IrissPavadzimesListClient.tsx",
  ordersTable: "components/admin/AdminOrdersTable.tsx",
  unpaid: "components/admin/AdminUnpaidOrdersPanel.tsx",
  b2bRaw: "components/b2b/B2bPartnerRawData.tsx",
  emailLayout: "lib/email/email-layout.ts",
  logCabinet: "components/admin/iriss-logistika/IrissLogistikaCabinet.tsx",
  sludList: "components/admin/IrissSludinajumiListClient.tsx",
  sludPills: "components/admin/iriss-sludinajumi/IrissSludinajumiActivePills.tsx",
  sampleLightbox: "components/home/SampleReportLightbox.tsx",
  dealerMobile: "components/admin/mobile/MobileDealerOrderPanel.tsx",
  b2bCatalog: "components/b2b/B2bPartnerCatalog.tsx",
  vinScanPaid: "components/admin/vin-scan-v4/VinScanV4Paid.tsx",
  orderSourcesGlass: "components/admin/mobile/order-sources-glass.css",
  pasutijumiRow: "components/admin/IrissPasutijumiListRow.tsx",
  logistikaClient: "components/admin/iriss-logistika/IrissLogistikaClient.tsx",
  portfolioRow: "components/admin/AdminSavablePortfolioFileRow.tsx",
  offerPublicView: "components/iriss-offer-public/IrissOfferPublicView.tsx",
} as const;

const src = Object.fromEntries(
  Object.entries(sources).map(([k, f]) => [k, read(f)]),
) as Record<keyof typeof sources, string>;

describe("TXO known debt (audits/text-overflow.md)", () => {
  it(`reģistrē ${TEXT_OVERFLOW_KNOWN_DEBT_COUNT} parādus kā TODO`, () => {
    expect(TEXT_OVERFLOW_KNOWN_DEBT_COUNT).toBe(28);
  });

  it.todo("TXO-001: AdminGlobalSearch truncate bez title");
  it.todo("TXO-002: AdminMobileChrome virsraksts/apakšvirsraksts truncate bez title");
  it.todo("TXO-003: IrissOrderRoom klienta e-pasts truncate bez min-w-0");
  it.todo("TXO-004: IrissOrderRoom klienta vārds / faila nosaukums truncate bez title");
  it.todo("TXO-005: AdminVinScanSourceTable avota label truncate bez title");
  it.todo("TXO-006: AdminSourceBlockHeader desktop garš label bez wrap");
  it.todo("TXO-007: AdminSourceBlockHeader phone label truncate + nowrap");
  it.todo("TXO-008: AdminSavableAttachmentRow fileName bez break-all skatā");
  it.todo("TXO-009: PageBreadcrumbs segments truncate bez title");
  it.todo("TXO-010: IrissOfferPublicKvRow vērtība bez min-w-0/laušanas");
  it.todo("TXO-011: IrissOfferPublicFooter pathHint truncate bez title");
  it.todo("TXO-012: IrissOfferForm sludinājuma URL truncate brīdinājumā");
  it.todo("TXO-013: IrissOfferForm piedāvājuma virsraksts truncate");
  it.todo("TXO-014: IrissStaffAppShell truncate bez title");
  it.todo("TXO-015: IrissStaffUsersClient desktop truncate vārdam/e-pastam");
  it.todo("TXO-016: IrissPavadzimesListClient desktop tabula + truncate");
  it.todo("TXO-017: AdminOrdersTable desktop whitespace-nowrap tabula");
  it.todo("TXO-018: AdminUnpaidOrdersPanel nowrap tabula");
  it.todo("TXO-019: B2bPartnerRawData servisa tabula min-w 36rem");
  it.todo("TXO-020: emailFactsRow vērtība bez word-break");
  it.todo("TXO-021: emailStatusCardRow auto rinda bez laušanas");
  it.todo("TXO-022: IrissLogistikaCabinet doc title truncate bez title");
  it.todo("TXO-023: IrissSludinajumiListClient paziņojums truncate");
  it.todo("TXO-024: IrissSludinajumiActivePills pill truncate");
  it.todo("TXO-025: SampleReportLightbox virsraksts truncate");
  it.todo("TXO-026: MobileDealerOrderPanel darbi truncate");
  it.todo("TXO-027: B2bPartnerCatalog virsraksts truncate");
  it.todo("TXO-028: VinScanV4Paid label truncate bez title");
});

describe("TXO-OK guards (regresa slānis)", () => {
  it("PRO avotu glass CSS ļauj telefonā lauzt avota nosaukumu", () => {
    expect(src.orderSourcesGlass).toMatch(/provin-source-title/);
    expect(src.orderSourcesGlass).toMatch(/white-space:\s*normal/);
    expect(src.orderSourcesGlass).toMatch(/flex-wrap:\s*wrap/);
  });

  it("IRISS pasūtījumu rinda mobilē line-clamp, ne tikai truncate", () => {
    expect(src.pasutijumiRow).toMatch(/max-md:line-clamp-2/);
    expect(src.pasutijumiRow).toMatch(/break-words/);
  });

  it("Loģistikas klients izmanto minmax(0,1fr) telefonā", () => {
    expect(src.logistikaClient).toContain("grid-cols-[minmax(0,1fr)]");
  });

  it("Pielikumu portfolio rinda lauž garus failu nosaukumus", () => {
    expect(src.portfolioRow).toMatch(/break-all/);
  });

  it("Publiskais piedāvājums lauž VIN", () => {
    expect(src.offerPublicView).toMatch(/break-all/);
  });

  it("Globālā meklēšana joprojām izmanto min-w-0 uz pogām", () => {
    expect(src.globalSearch).toMatch(/min-w-0/);
    expect(src.globalSearch).toMatch(/truncate/);
  });

  it("E-pasta pielikumi jau satur word-break", () => {
    expect(src.emailLayout).toMatch(/word-break:break-all/);
  });
});