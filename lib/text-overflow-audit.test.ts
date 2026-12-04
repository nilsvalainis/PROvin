import { readFileSync } from "node:fs";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import {
  IrissOfferPublicFooter,
  IrissOfferPublicKvRow,
} from "@/components/iriss-offer-public/IrissOfferPublicChrome";
import { emailFactsRow, emailStatusCardRow } from "@/lib/email/email-layout";
import { renderHtml } from "@/lib/test-render";

/** Atlikušie TXO (tikai «lēmums Claude/Nils») - sk. docs/audits/text-overflow.md */
export const TEXT_OVERFLOW_KNOWN_DEBT_COUNT = 7;

const LONG_VIN = "WVWZZZ1KZBW000000";

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

const sources = {
  globalSearch: "components/admin/AdminGlobalSearch.tsx",
  mobileChrome: "components/admin/mobile/AdminMobileChrome.tsx",
  orderRoom: "components/admin/IrissOrderRoom.tsx",
  vinScanTable: "components/admin/AdminVinScanSourceTable.tsx",
  attachmentRow: "components/admin/AdminSavableAttachmentRow.tsx",
  offerForm: "components/admin/IrissOfferForm.tsx",
  staffShell: "components/admin/IrissStaffAppShell.tsx",
  staffUsers: "components/admin/IrissStaffUsersClient.tsx",
  pavadzimes: "components/admin/IrissPavadzimesListClient.tsx",
  emailLayout: "lib/email/email-layout.ts",
  orderSourcesGlass: "components/admin/mobile/order-sources-glass.css",
  pasutijumiRow: "components/admin/IrissPasutijumiListRow.tsx",
  logistikaClient: "components/admin/iriss-logistika/IrissLogistikaClient.tsx",
  portfolioRow: "components/admin/AdminSavablePortfolioFileRow.tsx",
  offerPublicView: "components/iriss-offer-public/IrissOfferPublicView.tsx",
} as const;

const src = Object.fromEntries(
  Object.entries(sources).map(([k, f]) => [k, read(f)]),
) as Record<keyof typeof sources, string>;

describe("TXO atlikušais parāds (lēmums Claude/Nils)", () => {
  it(`reģistrē ${TEXT_OVERFLOW_KNOWN_DEBT_COUNT} nenovērstus parādus`, () => {
    expect(TEXT_OVERFLOW_KNOWN_DEBT_COUNT).toBe(7);
  });

  it.todo("TXO-006: AdminSourceBlockHeader desktop garš label bez wrap");
  it.todo("TXO-007: AdminSourceBlockHeader phone label truncate + nowrap");
  it.todo("TXO-009: PageBreadcrumbs segments truncate bez title");
  it.todo("TXO-013: IrissOfferForm piedāvājuma virsraksts truncate");
  it.todo("TXO-017: AdminOrdersTable desktop whitespace-nowrap tabula");
  it.todo("TXO-018: AdminUnpaidOrdersPanel nowrap tabula");
  it.todo("TXO-019: B2bPartnerRawData servisa tabula min-w 36rem");
});

describe("TXO labojumi (2. solis, drošie)", () => {
  it("TXO-001: globālā meklēšana - truncate ar title", () => {
    expect(src.globalSearch).toMatch(/title=\{hit\.title\}/);
    expect(src.globalSearch).toMatch(/title=\{hit\.subtitle\}/);
  });

  it("TXO-002: AdminMobileChrome virsraksts un apakšvirsraksts ar title", () => {
    expect(src.mobileChrome).toMatch(/title=\{title\}/);
    expect(src.mobileChrome).toMatch(/title=\{subtitle\}/);
  });

  it("TXO-003: IrissOrderRoom klienta e-pasts min-w-0 un overflow-wrap", () => {
    expect(src.orderRoom).toMatch(/title=\{rec\.email\}/);
    expect(src.orderRoom).toMatch(/\[overflow-wrap:anywhere\]/);
    expect(src.orderRoom).toMatch(/max-w-\[65%\]/);
  });

  it("TXO-004: IrissOrderRoom vārds un dokuments ar title", () => {
    expect(src.orderRoom).toMatch(/title=\{clientName \|\| refLabel/);
    expect(src.orderRoom).toMatch(/title=\{doc\.name\}/);
  });

  it("TXO-005: VinScan avota tabula label ar title", () => {
    expect(src.vinScanTable).toMatch(/title=\{item\.label\}/);
  });

  it("TXO-008: pielikuma rinda skatā lauž garu faila nosaukumu", () => {
    expect(src.attachmentRow).toMatch(/break-all font-mono text-xs/);
  });

  it("TXO-010: publiskais KV lauž garu VIN", () => {
    const html = renderHtml(createElement(IrissOfferPublicKvRow, { label: "VIN", value: LONG_VIN }));
    expect(html).toContain("[overflow-wrap:anywhere]");
    expect(html).toContain(LONG_VIN);
  });

  it("TXO-011: publiskā piedāvājuma kājene pathHint ar title", () => {
    const hint = "/piedavajums/token-abcdefghijklmnopqrstuvwxyz";
    const html = renderHtml(createElement(IrissOfferPublicFooter, { pathHint: hint }));
    expect(html).toContain(`title="${hint}"`);
  });

  it("TXO-012: IrissOfferForm URL brīdinājumā ar title", () => {
    expect(src.offerForm).toMatch(/title=\{linkNotice\.url\}/);
  });

  it("TXO-014: IrissStaffAppShell truncate ar title", () => {
    expect(src.staffShell).toMatch(/title=\{name\}/);
    expect(src.staffShell).toMatch(/title=\{item\.label\}/);
  });

  it("TXO-015: IrissStaffUsersClient vārds un e-pasts ar title", () => {
    expect(src.staffUsers).toMatch(/title=\{user\.name\}/);
    expect(src.staffUsers).toMatch(/title=\{user\.email/);
  });

  it("TXO-016: Pavadzīmes mobilā karte un pasūtījuma saite ar title", () => {
    expect(src.pavadzimes).toMatch(/title=\{row\.brandModel\.trim\(\)/);
    expect(src.pavadzimes).toMatch(/title=\{row\.order\?\.label/);
  });

  it("TXO-020: e-pasta faktu flīzes vērtība ar word-break", () => {
    const html = emailFactsRow([{ value: LONG_VIN, label: "VIN" }]);
    expect(html).toMatch(/word-break:break-word/);
    expect(html).toContain(LONG_VIN);
  });

  it("TXO-021: e-pasta statusa karte auto rinda ar word-break", () => {
    const car = "Mercedes-Benz CLA 200 d 4MATIC Shooting Brake";
    const html = emailStatusCardRow({
      icon: "check",
      eyebrow: "Gatavs",
      title: "Atskaite",
      car,
      vin: LONG_VIN,
    });
    expect(html).toMatch(/word-break:break-word/);
    expect(html).toContain(car);
  });

  it("TXO-022..028: citi drošie title labojumi avotā", () => {
    expect(read("components/admin/iriss-logistika/IrissLogistikaCabinet.tsx")).toMatch(/title=\{doc\.title\}/);
    expect(read("components/admin/IrissSludinajumiListClient.tsx")).toMatch(/title=\{\`\$\{notice\.clientName\}/);
    expect(read("components/admin/iriss-sludinajumi/IrissSludinajumiActivePills.tsx")).toMatch(/title=\{pill\.label\}/);
    expect(read("components/home/SampleReportLightbox.tsx")).toMatch(/title=\{title\}/);
    expect(read("components/admin/mobile/MobileDealerOrderPanel.tsx")).toMatch(/title=\{r\.works/);
    expect(read("components/b2b/B2bPartnerCatalog.tsx")).toMatch(/title=\{title\}/);
    expect(read("components/admin/vin-scan-v4/VinScanV4Paid.tsx")).toMatch(/title=\{label\}/);
  });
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