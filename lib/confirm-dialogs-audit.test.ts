import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Atvērtie parādi 1. solī - sk. docs/audits/confirm-dialogs.md */
export const CONFIRM_DIALOGS_KNOWN_DEBT_COUNT = 20;

const CONF_DEBT: { id: string; title: string }[] = [
  { id: "CONF-001", title: "masveida window.confirm adminā (~70 izsaukumi)" },
  { id: "CONF-002", title: "iOS/PWA: daļa plūsmu custom, pārējā joprojām native" },
  { id: "CONF-003", title: "native confirm: Enter parasti apstiprina (OK)" },
  { id: "CONF-004", title: "dubultklikšķis pēc confirm - ne visur tūlīt busy" },
  { id: "CONF-005", title: "PiedavajumsDetail statusa confirm bez PD numura" },
  { id: "CONF-006", title: "IrissPasutijumiListClient miskaste bez pasūtījuma identifikatora" },
  { id: "CONF-007", title: "AdminOrdersTable manuālā dzēšana bez VIN/session" },
  { id: "CONF-008", title: "IrissLogistikaRouteTemplatesPanel dzēš bez confirm" },
  { id: "CONF-009", title: "IrissLogistikaAuctionSourcesPanel dzēš bez confirm" },
  { id: "CONF-010", title: "AdminListingCoverPhoto noņemšana bez confirm" },
  { id: "CONF-011", title: "saņēmēja mismatch window.confirm dublikāts daudzos failos" },
  { id: "CONF-012", title: "AdminBlogPostEditor izmanto bare confirm()" },
  { id: "CONF-013", title: "window.prompt (3) - iOS/PWA un UX" },
  { id: "CONF-014", title: "B2B valodas atbloķēšana window.confirm (lēmums Claude/Nils)" },
  { id: "CONF-015", title: "maksas avotu confirm UX nav vienots (VIN SCAN v4 vs native)" },
  { id: "CONF-016", title: "testu atkarība no window.confirm mock" },
  { id: "CONF-017", title: "PdClientMessages publicēšana - generic confirm" },
  { id: "CONF-018", title: "send/refund tikai modālī bez priekš-confirm (lēmums Claude/Nils)" },
  { id: "CONF-019", title: "nekaitīgas vs bīstamas darbības confirm politika nav dokumentēta" },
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