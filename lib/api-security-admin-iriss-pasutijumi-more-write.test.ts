/**
 * IRISS pasūtījumi / piedāvājumi / loģistikas papildu rakstīšana ar lomu vārtiem.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IrissSection } from "@/lib/staff-roles";

const state = vi.hoisted(() => ({
  actor: null as null | { kind: "admin"; name: string } | { kind: "staff"; user: { id: string; name: string; email: string; sections: IrissSection[] } },
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/staff-auth", async () => {
  const { NextResponse } = await import("next/server");
  const gate = async () => {
    const a = state.actor;
    if (!a) return { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
    if (a.kind === "admin") return { ok: true, actor: a };
    if (a.user.sections.includes("logistika")) return { ok: true, actor: a };
    return { ok: false, response: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  };
  return {
    requireIrissSectionApi: async (section: IrissSection) => {
      const a = state.actor;
      if (!a) return { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
      if (a.kind === "admin" || a.user.sections.includes(section)) return { ok: true, actor: a };
      return { ok: false, response: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
    },
    requireLogisticsApi: gate,
  };
});

vi.mock("@/lib/iriss-pasutijumi-store", () => ({
  createIrissPasutijums: vi.fn(async (r: { id: string }) => ({ ok: true, record: r })),
  isIrissPasutijumiStoreEnabled: () => true,
  isSafeIrissPasutijumsId: (id: string) => /^[0-9a-f-]{36}$/i.test(id),
  listIrissPasutijumi: vi.fn(async () => []),
  readIrissListingOrderOv: vi.fn(async () => ({})),
  writeIrissListingOrderOv: vi.fn(),
}));

vi.mock("@/lib/google-contacts", () => ({ readGoogleContactsConfig: async () => null }));
vi.mock("@/lib/iriss-google-contact-sync", () => ({ maybeSyncGoogleContact: vi.fn() }));
vi.mock("@/lib/iriss-listing-order-ov", () => ({ setListingOrderOvLink: vi.fn() }));
vi.mock("@/lib/iriss-pasutijumi-save-safety", () => ({
  irissPasutijumsHasOperatorContent: (r: { client?: { name?: string } }) => Boolean(r?.client?.name?.trim()),
}));

vi.mock("@/lib/iriss-piedavajumi-store", () => ({
  createIrissPd: vi.fn(async () => ({ ok: true, id: "pd-1" })),
  isIrissPdStoreEnabled: () => true,
  listIrissPdRows: vi.fn(async () => []),
  readIrissPd: vi.fn(async () => null),
  refreshIrissPdExpiries: vi.fn(async () => 0),
}));

vi.mock("@/lib/iriss-piedavajumi-staff", () => ({
  irissPdRowsForViewer: (rows: unknown[]) => rows,
  irissPdViewerCanUseStock: () => true,
  irissPdViewerFromActor: () => ({ id: "admin", name: "Admin" }),
}));

vi.mock("@/lib/iriss-pasutijumi-types", async (importOriginal) => {
  const orig = await importOriginal<typeof import("@/lib/iriss-pasutijumi-types")>();
  return { ...orig };
});

vi.mock("@/lib/iriss-piedavajumi", () => ({
  appendIrissPdHistory: (r: unknown) => r,
  canRebaseIrissPd: () => false,
  rebaseIrissPd: vi.fn(),
}));
vi.mock("@/lib/iriss-piedavajumi-create", () => ({ importIrissPdFromLink: vi.fn(), importIrissPdFromStock: vi.fn() }));
vi.mock("@/lib/iriss-piedavajumi-from-listing", () => ({ irissPdImportFromListing: vi.fn(), irissPdMergeListingWithLink: vi.fn(), irissPdListingRef: vi.fn() }));
vi.mock("@/lib/iriss-piedavajumi-facts", () => ({ irissPdFactsFromAuto1: vi.fn(), irissPdFactsFromAutoparks: vi.fn() }));
vi.mock("@/lib/marketplace/view", () => ({ readIrissListingsLatestViewWithMarketplace: vi.fn(async () => null) }));
vi.mock("@/lib/iriss-piedavajumi-sources", () => ({ detectIrissPdLink: vi.fn(), irissPdLinkErrorLv: () => "err" }));
vi.mock("@/lib/iriss-piedavajumi-list-display", () => ({
  findRecentDuplicateIrissPd: vi.fn(async () => null),
  irissPdCreateIdentityKey: () => "k",
}));
vi.mock("@/lib/iriss-piedavajumi-types", async (importOriginal) => {
  const o = await importOriginal<typeof import("@/lib/iriss-piedavajumi-types")>();
  return { ...o, emptyIrissPdClient: o.emptyIrissPdClient, emptyIrissPiedavajums: o.emptyIrissPiedavajums };
});
vi.mock("@/lib/iriss-piedavajumi-from-legacy", () => ({ irissPdFromLegacyOffer: vi.fn() }));

vi.mock("@/lib/iriss-logistics-store", () => ({
  getLogisticsOrder: vi.fn(async (id: string) => (id === "lo-1" ? { id, status: "organize_pickup" } : null)),
  getIrissLogisticsStorageState: () => ({ enabled: true, reason: "" }),
}));

vi.mock("@/lib/iriss-logistics-documents", () => ({
  addLogisticsOrderDocument: vi.fn(async () => ({ id: "doc-1" })),
  isLogisticsDocumentType: (t: unknown) => t === "invoice",
}));

vi.mock("@/lib/iriss-logistics-driver-link-store", () => ({
  createDriverPortalLink: vi.fn(async () => ({ token: "tok", url: "http://localhost/d/tok" })),
}));

import { POST as pasutijumiPOST } from "@/app/api/admin/iriss-pasutijumi/route";
import { POST as piedavajumiPOST } from "@/app/api/admin/iriss-piedavajumi/route";
import { PUT as listOrderPUT } from "@/app/api/admin/iriss-pasutijumi/list-order/route";
import { POST as documentsPOST } from "@/app/api/admin/iriss-logistics/orders/[id]/documents/route";
import { POST as saitePOST } from "@/app/api/admin/iriss-logistics/orders/[id]/saite/route";

const staff = (sections: IrissSection[]) => ({
  kind: "staff" as const,
  user: { id: "usr_abcdefgh", name: "Darbinieks", email: "d@example.lv", sections },
});

function jsonReq(url: string, body: unknown, method = "POST") {
  return new Request(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

const orderCtx = { params: Promise.resolve({ id: "lo-1" }) };

beforeEach(() => {
  state.actor = null;
});

describe("iriss-pasutijumi POST", () => {
  it("bez sesijas 401", async () => {
    const res = await pasutijumiPOST(jsonReq("http://localhost/", {}));
    expect(res.status).toBe(401);
  });

  it("darbinieks bez Pasūtījumu 403", async () => {
    state.actor = staff(["logistika"]);
    const res = await pasutijumiPOST(jsonReq("http://localhost/", {}));
    expect(res.status).toBe(403);
  });

  it("admin ar saturu 200", async () => {
    state.actor = { kind: "admin", name: "Admin" };
    const res = await pasutijumiPOST(
      jsonReq("http://localhost/", { record: { client: { name: "Tests", phone: "", email: "" } } }),
    );
    expect(res.status).toBe(200);
  });
});

describe("iriss-piedavajumi POST", () => {
  it("bez sesijas 401", async () => {
    const res = await piedavajumiPOST(jsonReq("http://localhost/", { kind: "manual" }));
    expect(res.status).toBe(401);
  });

  it("darbinieks bez Pasūtījumu 403", async () => {
    state.actor = staff(["serviss"]);
    const res = await piedavajumiPOST(jsonReq("http://localhost/", { kind: "manual" }));
    expect(res.status).toBe(403);
  });
});

describe("iriss-pasutijumi list-order PUT", () => {
  it("bez sesijas 401", async () => {
    const res = await listOrderPUT(jsonReq("http://localhost/", { order: [] }, "PUT"));
    expect(res.status).toBe(401);
  });
});

describe("iriss-logistics documents un saite", () => {
  it("documents POST bez sesijas 401", async () => {
    const res = await documentsPOST(jsonReq("http://localhost/", { type: "invoice" }), orderCtx);
    expect(res.status).toBe(401);
  });

  it("saite POST bez sesijas 401", async () => {
    const res = await saitePOST(jsonReq("http://localhost/", {}), orderCtx);
    expect(res.status).toBe(401);
  });
});