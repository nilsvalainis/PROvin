import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  irissPasutijumsTrashConfirmHeading,
  irissPdStatusActionConfirm,
  manualOrderDeleteConfirm,
} from "@/lib/operator-confirm-text";

/** Atvērtie parādi pēc 2. solī - sk. docs/audits/confirm-dialogs.md */
export const CONFIRM_DIALOGS_KNOWN_DEBT_COUNT = 17;

const CONF_DEBT: { id: string; title: string }[] = [
  { id: "CONF-001", title: "masveida window.confirm adminā (~70 izsaukumi)" },
  { id: "CONF-002", title: "iOS/PWA: daļa plūsmu custom, pārējā joprojām native" },
  { id: "CONF-003", title: "native confirm: Enter parasti apstiprina (OK)" },
  { id: "CONF-004", title: "dubultklikšķis pēc confirm - ne visur tūlīt busy" },
  { id: "CONF-008", title: "IrissLogistikaRouteTemplatesPanel dzēš bez confirm (lēmums Claude/Nils)" },
  { id: "CONF-009", title: "IrissLogistikaAuctionSourcesPanel dzēš bez confirm (lēmums Claude/Nils)" },
  { id: "CONF-010", title: "AdminListingCoverPhoto noņemšana bez confirm (lēmums Claude/Nils)" },
  { id: "CONF-011", title: "saņēmēja mismatch window.confirm dublikāts daudzos failos" },
  { id: "CONF-012", title: "AdminBlogPostEditor izmanto bare confirm()" },
  { id: "CONF-013", title: "window.prompt (3) - iOS/PWA un UX" },
  { id: "CONF-014", title: "B2B valodas atbloķēšana window.confirm (lēmums Claude/Nils)" },
  { id: "CONF-015", title: "maksas avotu confirm UX nav vienots (VIN SCAN v4 vs native)" },
  { id: "CONF-016", title: "testu atkarība no window.confirm mock" },
  { id: "CONF-017", title: "PdClientMessages publicēšana - generic confirm" },
  { id: "CONF-018", title: "send/refund tikai modālī bez priekš-confirm (lēmums Claude/Nils)" },
  { id: "CONF-019", title: "nekaitīgas vs bīstamas darbības confirm politika nav dokumentēta (lēmums Claude/Nils)" },
  { id: "CONF-020", title: "userscript CheckCar VIN mismatch native confirm" },
];

function read(rel: string): string {
  return readFileSync(join(process.cwd(), rel), "utf8");
}

describe("apstiprinājuma dialogu audits (known debt)", () => {
  it("CONFIRM_DIALOGS_KNOWN_DEBT_COUNT sakrīt ar CONF sarakstu", () => {
    expect(CONF_DEBT.length).toBe(CONFIRM_DIALOGS_KNOWN_DEBT_COUNT);
  });

  for (const { id, title } of CONF_DEBT) {
    it.todo(`${id}: ${title}`);
  }
});

describe("2. solis: labotie CONF (uzvedība)", () => {
  it("CONF-005: PiedavajumsDetail izmanto irissPdStatusActionConfirm un busy aizsardzību", () => {
    const s = read("components/admin/iriss-piedavajumi/PiedavajumsDetail.tsx");
    expect(s).toContain("irissPdStatusActionConfirm");
    expect(s).toMatch(/async function act[\s\S]*if \(busy\) return null/);
    expect(s).toMatch(/async function remove[\s\S]*if \(busy\) return/);
    const sample = irissPdStatusActionConfirm("approve", "PD-0217");
    expect(s).not.toContain('"Atzīmēt kā apstiprinātu? Tiks izveidots');
    expect(sample).toContain("PD-0217");
  });

  it("CONF-006: IrissPasutijumiListClient miskaste ar auto un VIN", () => {
    const s = read("components/admin/IrissPasutijumiListClient.tsx");
    expect(s).toContain("irissPasutijumsTrashConfirmHeading");
    expect(irissPasutijumsTrashConfirmHeading({ brandModel: "Audi A4", vin: "WAUZZZ8K9AA000000" })).toContain("Audi A4");
  });

  it("CONF-007: AdminOrdersTable manuālā dzēšana ar VIN helperi", () => {
    const s = read("components/admin/AdminOrdersTable.tsx");
    expect(s).toContain("manualOrderDeleteConfirm");
    expect(s).toContain("manualOrderDeleteConfirmLabel");
    expect(s).toMatch(/if \(deleting\) return/);
    expect(s).toContain("<ManualOrderDeleteButton id={o.id} vin={o.vin}");
    expect(manualOrderDeleteConfirm("WVWZZZ1JZ3W386752")).toContain("WVWZZZ1JZ3W386752");
  });
});

describe("apstiprinājuma dialogu audits (labie paraugi)", () => {
  it("IrissWaybillStopConfirm: Jā/Nē ir type=button, teksts ar numuru un numurzīmi", () => {
    const s = read("components/admin/IrissWaybillStopConfirm.tsx");
    expect(s).toContain('type="button"');
    expect(s).toContain("waybillStopConfirmText");
    expect(read("lib/iriss-waybill-stop.test.ts")).toMatch(/P02819/);
  });

  it("PdClientActions: publiskā plūsmā nav window.confirm", () => {
    const s = read("components/iriss-piedavajumi/PdClientActions.tsx");
    expect(s).toContain("ne window.confirm");
    expect(s).not.toMatch(/window\.confirm\(/);
  });

  it("runBgSendWithConfirms: injicējams confirm parametrs", () => {
    const s = read("lib/admin-bg-jobs-client.ts");
    expect(s).toMatch(/runBgSendWithConfirms[\s\S]*confirm: \(message: string\) => boolean/);
    expect(s).toMatch(/startSourceIngestJob[\s\S]*confirm: \(message: string\) => boolean/);
  });

  it("maksas CarVertical: konstantes teksts bez garās svītras", () => {
    const s = read("lib/carvertical-purchase.ts");
    expect(s).toMatch(/CARVERTICAL_PURCHASE_CONFIRM_LV/);
    expect(s).not.toMatch(/\u2014|\u2013/);
  });

  it("dzēst piedāvājumu: irissPdDeleteConfirm iekļauj etiķeti", () => {
    expect(read("lib/iriss-piedavajumi.test.ts")).toMatch(/irissPdDeleteConfirm\("PD-0217"\)/);
  });

  it("pavadzīmes dzēšana: waybillDeleteConfirmText ar numuru", () => {
    expect(read("lib/iriss-pavadzimes-delete.test.ts")).toMatch(/P02812/);
  });

  it("CONF-008 parāds: RouteTemplatesPanel joprojām DELETE bez confirm", () => {
    const s = read("components/admin/iriss-logistika/IrissLogistikaRouteTemplatesPanel.tsx");
    expect(s).toMatch(/method: "DELETE"/);
    expect(s).not.toMatch(/window\.confirm/);
  });
});