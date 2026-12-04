import { beforeEach, describe, expect, it, vi } from "vitest";

import { PDF_MAX_FILE_BYTES } from "@/lib/pdf-api-limits";
import { IRISS_LOGISTICS_UPLOAD_TOKEN_ENV } from "@/lib/iriss-logistics-upload-token";
import {
  expectNoLeak,
  multipart,
  largeFile,
  postMultipart,
  tinyJpegBytes,
  tinyPdfBytes,
} from "@/lib/test-api-upload-helpers";

const gate = vi.hoisted(() => ({
  logistics: true,
  autoparksV2: true,
  waybill: true,
  logisticsWrite: true,
}));

const uploadDoc = vi.hoisted(() =>
  vi.fn(async (_input: unknown) => ({ document: { id: "d1", title: "Dok" }, duplicate: false })),
);

vi.mock("@/lib/iriss-logistics-access", () => ({
  requireIrissLogisticsApi: vi.fn(async () =>
    gate.logistics
      ? { ok: true, actor: { kind: "admin", name: "Admin" } }
      : { ok: false, response: Response.json({ error: "unauthorized" }, { status: 401 }) },
  ),
  logisticsCabinetWriteForbidden: () => (gate.logisticsWrite ? null : Response.json({ error: "forbidden" }, { status: 403 })),
  irissLogisticsScopeHeader: () => ({}),
  logisticsCabinetAccessQuery: () => ({}),
  logisticsCabinetActorId: () => "admin",
}));

vi.mock("@/lib/iriss-autoparks-v2-access", () => ({
  requireAutoparksV2Api: vi.fn(async () =>
    gate.autoparksV2
      ? {
          ok: true,
          actor: { kind: "admin", name: "Admin" },
          perms: {},
          actorId: "admin",
          actorName: "Admin",
        }
      : { ok: false, response: Response.json({ error: "unauthorized" }, { status: 401 }) },
  ),
  autoparksV2Json: (body: unknown, status = 200) => Response.json(body, { status }),
}));

vi.mock("@/lib/staff-auth", () => ({
  requireIrissSectionApi: vi.fn(async () =>
    gate.waybill
      ? { ok: true, actor: { kind: "admin", name: "Admin" } }
      : { ok: false, response: Response.json({ error: "unauthorized" }, { status: 401 }) },
  ),
  isWaybillOnlyActor: () => false,
  waybillOnlyForbidden: () => Response.json({ error: "forbidden" }, { status: 403 }),
}));

vi.mock("@/lib/iriss-autoparks-v2-store", () => ({
  readAutoparksV2Car: vi.fn(async () => ({ car: { id: "car_zz9999", orderId: "ord_zz9999" } })),
}));
vi.mock("@/lib/iriss-logistics-cabinet-store", () => ({
  upsertCabinetDocument: (input: unknown) => uploadDoc(input),
  setCabinetDocumentDropboxPath: vi.fn(),
  listCabinetAccessRules: vi.fn(async () => []),
  appendCabinetAudit: vi.fn(),
}));
vi.mock("@/lib/iriss-logistics-cabinet-access", () => ({ evaluateCabinetAccess: () => true }));
vi.mock("@/lib/iriss-autoparks-v2-iegade", () => ({ autoparksV2IegadeView: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/iriss-autoparks-v2-iegade-dropbox", () => ({
  iegadeDocDropboxFileName: () => "doc.pdf",
  iegadeStockDocFolder: () => null,
  uploadIegadeDocumentToStock: vi.fn(),
}));
vi.mock("@/lib/iriss-autoparks-v2-serviss-store", () => ({
  scanAutoparksV2Serviss: vi.fn(async () => ({ ok: true, invoiceId: null })),
  getAutoparksV2Serviss: vi.fn(async () => ({})),
}));
vi.mock("@/lib/iriss-autoparks-v2-ai-invoice", () => ({ readServiceInvoiceAmountWithAi: vi.fn() }));
vi.mock("@/lib/iriss-autoparks-v2-serviss-notify", () => ({ servissPushMessage: () => null, servissScanAddition: () => "scan" }));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: vi.fn() }));
const autoparksFileNames = vi.hoisted(() => ({ names: [] as string[] }));
vi.mock("@/lib/iriss-autoparks-store", () => ({
  addAutoparksFile: vi.fn(async (input: { fileName: string }) => {
    autoparksFileNames.names.push(input.fileName);
    return { file: { id: "f1" }, duplicate: false };
  }),
}));
vi.mock("@/lib/iriss-autoparks-pdf", () => ({ imagesToPdf: vi.fn(async () => Buffer.from("%PDF")) }));
vi.mock("@/lib/iriss-autoparks-access", () => ({ autoparksActor: () => ({ id: "admin", name: "Admin" }) }));
vi.mock("@/lib/iriss-pavadzimes-store", () => ({ uploadIrissPavadzime: vi.fn(async () => ({ source: "upload", number: "PZZ999" })) }));
vi.mock("@/lib/iriss-pavadzimes-list", () => ({
  canSeeWaybillOrders: () => false,
  loadIrissPavadzimesPageData: vi.fn(async () => ({ items: [] })),
}));
vi.mock("@/lib/iriss-waybill-dropbox", () => ({ saveWaybillBytesToDropbox: vi.fn() }));
vi.mock("@/lib/iriss-logistics-store", () => ({
  getLogisticsOrder: vi.fn(async () => ({ id: "ord_zz9999" })),
  findLogisticsOrderByVin: vi.fn(async () => null),
  upsertLogisticsOrderByVin: vi.fn(async () => ({ order: { id: "ord_new_zz9999" }, created: true })),
  applyTransportInvoiceAutofill: vi.fn(),
}));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: () => undefined }));
vi.mock("@/lib/b2b-partner-auth", () => ({
  resolveActiveB2bPartner: vi.fn(async () => null),
}));
vi.mock("@/lib/b2b-partner-vin-dedup", () => ({ findPartnerVinOrdersMap: vi.fn(async () => new Map()) }));

const CAR = "car_zz9999";
const TOKEN = "logistics-upload-token-test";

beforeEach(() => {
  gate.logistics = true;
  gate.autoparksV2 = true;
  gate.waybill = true;
  gate.logisticsWrite = true;
  uploadDoc.mockClear();
  autoparksFileNames.names = [];
  process.env[IRISS_LOGISTICS_UPLOAD_TOKEN_ENV] = TOKEN;
});

describe("IRISS autoparks v2 iegādes dokumenti", () => {
  it("bez piekļuves - 401", async () => {
    gate.autoparksV2 = false;
    const { POST } = await import("@/app/api/admin/iriss-autoparks-v2/iegade/[id]/faili/route");
    const res = await POST(
      postMultipart("http://localhost/x", multipart({}, [{ name: "rekins.pdf", bytes: tinyPdfBytes(), type: "application/pdf" }])),
      { params: Promise.resolve({ id: CAR }) },
    );
    expect(res.status).toBe(401);
    await expectNoLeak(res, "iegade/faili");
  });

  it("ne-PDF saturs - 400", async () => {
    const { POST } = await import("@/app/api/admin/iriss-autoparks-v2/iegade/[id]/faili/route");
    const res = await POST(
      postMultipart("http://localhost/x", multipart({}, [{ name: "x.exe", bytes: Buffer.from("MZ"), type: "application/x-msdownload" }])),
      { params: Promise.resolve({ id: CAR }) },
    );
    expect(res.status).toBe(400);
    await expectNoLeak(res, "iegade/faili");
  });

  it("pārāk liels - 413", async () => {
    const { POST } = await import("@/app/api/admin/iriss-autoparks-v2/iegade/[id]/faili/route");
    const form = new FormData();
    form.set("file", largeFile("big.pdf", PDF_MAX_FILE_BYTES + 1));
    const res = await POST(postMultipart("http://localhost/x", form), { params: Promise.resolve({ id: CAR }) });
    expect(res.status).toBe(413);
    await expectNoLeak(res, "iegade/faili");
  });
});

describe("IRISS serviss skenēšana", () => {
  it("bez piekļuves - 401", async () => {
    gate.autoparksV2 = false;
    const { POST } = await import("@/app/api/admin/iriss-autoparks-v2/serviss/[id]/skenet/route");
    const jpeg = await tinyJpegBytes();
    const res = await POST(
      postMultipart("http://localhost/x", multipart({ target: "invoice" }, [{ name: "p.jpg", bytes: jpeg, type: "image/jpeg" }])),
      { params: Promise.resolve({ id: CAR }) },
    );
    expect(res.status).toBe(401);
    await expectNoLeak(res, "serviss/skenet");
  });

  it("ne-bilde - 415", async () => {
    const { POST } = await import("@/app/api/admin/iriss-autoparks-v2/serviss/[id]/skenet/route");
    const res = await POST(
      postMultipart("http://localhost/x", multipart({ target: "invoice" }, [{ name: "x.pdf", bytes: tinyPdfBytes(), type: "application/pdf" }])),
      { params: Promise.resolve({ id: CAR }) },
    );
    expect(res.status).toBe(415);
    await expectNoLeak(res, "serviss/skenet");
  });
});

describe("IRISS loģistikas autoparks faili", () => {
  it("bez piekļuves - 401", async () => {
    gate.logistics = false;
    const { POST } = await import("@/app/api/admin/iriss-logistics/autoparks/[id]/files/route");
    const res = await POST(
      postMultipart("http://localhost/x", multipart({ stage: "service", kind: "invoice" }, [{ name: "d.pdf", bytes: tinyPdfBytes() }])),
      { params: Promise.resolve({ id: CAR }) },
    );
    expect(res.status).toBe(401);
    await expectNoLeak(res, "logistics/autoparks/files");
  });

  it("vienam failam pārāk liels - 413", async () => {
    const { POST } = await import("@/app/api/admin/iriss-logistics/autoparks/[id]/files/route");
    const form = new FormData();
    form.set("stage", "service");
    form.set("kind", "invoice");
    form.set("file", largeFile("big.pdf", 4 * 1024 * 1024 + 1));
    const res = await POST(postMultipart("http://localhost/x", form), { params: Promise.resolve({ id: CAR }) });
    expect(res.status).toBe(413);
    await expectNoLeak(res, "logistics/autoparks/files");
  });

  it("sanitizē file.name pirms addAutoparksFile", async () => {
    const { POST } = await import("@/app/api/admin/iriss-logistics/autoparks/[id]/files/route");
    const res = await POST(
      postMultipart(
        "http://localhost/x",
        multipart({ stage: "service", kind: "invoice" }, [{ name: "../../../../../evil.pdf", bytes: tinyPdfBytes() }]),
      ),
      { params: Promise.resolve({ id: CAR }) },
    );
    expect(res.status).toBe(200);
    expect(autoparksFileNames.names).toEqual(["evil.pdf"]);
    await expectNoLeak(res, "logistics/autoparks/files");
  });
});

describe("IRISS pavadzīmju PDF", () => {
  it("bez piekļuves - 401", async () => {
    gate.waybill = false;
    const { POST } = await import("@/app/api/admin/iriss-pavadzimes/upload/route");
    const res = await POST(postMultipart("http://localhost/x", multipart({}, [{ name: "p.pdf", bytes: tinyPdfBytes(), type: "application/pdf" }])));
    expect(res.status).toBe(401);
    await expectNoLeak(res, "iriss-pavadzimes/upload");
  });

  it("ne-PDF paplašinājums - 400", async () => {
    const { POST } = await import("@/app/api/admin/iriss-pavadzimes/upload/route");
    const res = await POST(postMultipart("http://localhost/x", multipart({}, [{ name: "x.exe", bytes: Buffer.from("MZ") }])));
    expect(res.status).toBe(400);
    await expectNoLeak(res, "iriss-pavadzimes/upload");
  });
});

describe("token API /api/iriss/logistics/documents", () => {
  it("bez Bearer - 401", async () => {
    const { POST } = await import("@/app/api/iriss/logistics/documents/route");
    const res = await POST(
      postMultipart(
        "http://localhost/x",
        multipart({ vin: "ZZ999999999ZZZZZ9", section: "A", type: "car_invoice" }, [{ name: "i.pdf", bytes: tinyPdfBytes() }]),
      ),
    );
    expect(res.status).toBe(401);
    expect(uploadDoc).not.toHaveBeenCalled();
    await expectNoLeak(res, "iriss/logistics/documents");
  });

  it("pārāk liels - 413", async () => {
    const { POST } = await import("@/app/api/iriss/logistics/documents/route");
    const form = new FormData();
    form.set("vin", "ZZ999999999ZZZZZ9");
    form.set("section", "A");
    form.set("type", "car_invoice");
    form.set("file", largeFile("big.pdf", PDF_MAX_FILE_BYTES + 1));
    const res = await POST(
      new Request("http://localhost/x", { method: "POST", headers: { authorization: `Bearer ${TOKEN}` }, body: form }),
    );
    expect(res.status).toBe(413);
    expect(uploadDoc).not.toHaveBeenCalled();
    await expectNoLeak(res, "iriss/logistics/documents");
  });
});

describe("B2B partner bulk-check", () => {
  it("bez partnera sesijas - 401", async () => {
    const { POST } = await import("@/app/api/partner/orders/bulk-check/route");
    const res = await POST(postMultipart("http://localhost/x", multipart({ parseOnly: "1" }, [])));
    expect(res.status).toBe(401);
    await expectNoLeak(res, "partner/orders/bulk-check");
  });
});