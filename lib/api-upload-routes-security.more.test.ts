import { beforeEach, describe, expect, it, vi } from "vitest";

import { PDF_MAX_FILE_BYTES, PDF_MAX_TOTAL_BYTES } from "@/lib/pdf-api-limits";
import {
  expectNoLeak,
  largeFile,
  multipart,
  postMultipart,
  tinyJpegBytes,
  tinyPdfBytes,
} from "@/lib/test-api-upload-helpers";

const admin = vi.hoisted(() => ({ ok: true }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-auth", () => ({ getAdminSession: vi.fn(async () => (admin.ok ? { name: "Admin" } : null)) }));
vi.mock("@/lib/admin-ai", () => ({ getAnthropicApiKeyFromEnv: () => "test-key" }));
vi.mock("@/lib/admin-ai-demo-guard", () => ({ assertAiAllowedForSession: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/admin-prepare-draft", () => ({ runPrepareDraftPipeline: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/admin-order-draft-store", () => ({
  isSafeOrderDraftSessionId: (s: string) => /^cs_[a-z0-9_]+$/i.test(s),
  readOrderDraft: async () => null,
  getOrderDraftBlobConfig: () => ({ prefix: "t/", token: "x" }),
  getOrderDraftStorageDir: () => "/tmp/x",
}));
vi.mock("@/lib/admin-ai-api-body", () => ({
  mergeSourceBlocksFromBody: () => ({}),
  parseAiOrderContextFromBody: () => ({}),
}));
vi.mock("@/lib/admin-ai-route-response", () => ({
  nextJsonBodyWithAiUsage: (fn: () => Promise<Response>) => fn(),
}));
vi.mock("@/lib/pdf-text-extract-server", () => ({ extractPdfTextDetailed: vi.fn() }));
vi.mock("@/lib/admin-source-pdf-detect", () => ({ detectSourcePdfIngestTarget: () => "autodna" }));

vi.mock("@/lib/b2b-partner-auth", () => ({
  resolveActiveB2bPartner: vi.fn(async () => (admin.ok ? { id: "prt_zz9999" } : null)),
}));
vi.mock("@/lib/b2b-partner-vin-dedup", () => ({ findPartnerVinOrdersMap: vi.fn(async () => new Map()) }));

vi.mock("@/lib/iriss-logistics-access", () => ({
  requireIrissLogisticsApi: vi.fn(async () =>
    admin.ok
      ? { ok: true, actor: { kind: "admin", name: "Admin" } }
      : { ok: false, response: Response.json({ error: "unauthorized" }, { status: 401 }) },
  ),
  logisticsCabinetWriteForbidden: () => null,
  irissLogisticsScopeHeader: () => ({}),
  logisticsCabinetAccessQuery: () => ({}),
  logisticsCabinetActorId: () => "admin",
}));
vi.mock("@/lib/iriss-logistics-cabinet-access", () => ({ evaluateCabinetAccess: () => true }));
vi.mock("@/lib/iriss-logistics-cabinet-store", () => ({
  upsertCabinetDocument: vi.fn(async () => ({ document: { id: "d1" }, duplicate: false })),
  listCabinetAccessRules: vi.fn(async () => []),
  appendCabinetAudit: vi.fn(),
}));
vi.mock("@/lib/iriss-logistics-store", () => ({ applyTransportInvoiceAutofill: vi.fn() }));
vi.mock("@/lib/admin-orders", () => ({
  getCheckoutSessionDetail: vi.fn(async () => ({
    id: "cs_test_zz9999",
    checkoutLine: "audit",
  })),
}));
vi.mock("@/lib/partner-client-report-storage", () => ({ persistClientReportFromNotify: vi.fn(async () => true) }));
vi.mock("@/lib/email/notify-blob-attachments-fetch", () => ({
  fetchNotifyBlobAttachmentsForEmail: vi.fn(),
  deleteNotifyBlobUrls: vi.fn(),
}));
vi.mock("@/lib/order-photo-dropbox", () => ({ stashOrderPhotoOriginal: vi.fn() }));
const writeCheckcarPhoto = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("@/lib/admin-cc-vin-photo-store", () => ({
  CC_VIN_PHOTO_MAX_BYTES: 320_000,
  makeCcVinPhotoId: () => "cc_ph_checkcar_test",
  writeCcVinPhotoJpeg: writeCheckcarPhoto,
  readCcVinPhotoJpeg: vi.fn(),
}));
vi.mock("@/lib/checkcar-import-server", () => ({
  checkcarPhotoSession: (kind: string, id: string) => `${kind}:${id}`,
  checkcarTargetExists: vi.fn(async () => true),
  findCheckcarTarget: vi.fn(),
  readAutobidOriginalHint: vi.fn(async () => null),
  writeCheckcarBlock: vi.fn(),
}));
vi.mock("@/lib/quick-eval-store", () => ({ readQuickEval: vi.fn(async () => null) }));
vi.mock("@/lib/admin-incident-photo-store", () => ({
  INCIDENT_PHOTO_MAX_BYTES: 400_000,
  makeIncidentPhotoId: () => "ip_1",
  writeIncidentPhotoJpeg: vi.fn(),
  collectIncidentPhotoIdsFromWorkspace: () => new Set(),
  isSafeIncidentPhotoId: () => true,
  readIncidentPhotoJpeg: vi.fn(),
  deleteIncidentPhoto: vi.fn(),
}));
vi.mock("@/lib/admin-listing-analysis-photo-store", () => ({
  LISTING_ANALYSIS_PHOTO_MAX_BYTES: 400_000,
  makeListingAnalysisPhotoId: () => "la_1",
  writeListingAnalysisPhotoJpeg: vi.fn(),
  collectListingAnalysisPhotoIdsFromWorkspace: () => new Set(),
  isSafeListingAnalysisPhotoId: () => true,
  readListingAnalysisPhotoJpeg: vi.fn(),
  deleteListingAnalysisPhoto: vi.fn(),
}));
vi.mock("@/lib/admin-consultation-photo-fs", () => ({
  CONSULTATION_PHOTO_MAX_BYTES: 400_000,
  makeConsultationPhotoId: () => "cph_1",
  writeConsultationSlotPhotoJpeg: vi.fn(),
  isSafeConsultationPhotoId: () => true,
  readConsultationSlotPhotoJpeg: vi.fn(),
  deleteConsultationSlotPhoto: vi.fn(),
}));
vi.mock("@/lib/admin-consultation-draft-store", () => ({
  getConsultationDraftStorageDir: () => "/tmp/x",
  isSafeConsultationDraftSessionId: (s: string) => /^cs_[a-z0-9_]+$/i.test(s),
  readConsultationDraft: async () => null,
}));
vi.mock("@/lib/admin-asv-photo-store", () => ({
  ASV_PHOTO_MAX_BYTES: 400_000,
  makeAsvPhotoId: () => "asv_1",
  writeAsvPhotoJpeg: vi.fn(),
  collectAsvPhotoIdsFromWorkspace: () => new Set(),
  isSafeAsvPhotoId: () => true,
  readAsvPhotoJpeg: vi.fn(),
  deleteAsvPhoto: vi.fn(),
}));
vi.mock("@/lib/admin-auto-records-photo-store", () => ({
  AUTO_RECORDS_PHOTO_MAX_BYTES: 400_000,
  makeAutoRecordsPhotoId: () => "ar_1",
  writeAutoRecordsPhotoJpeg: vi.fn(),
  collectAutoRecordsPhotoIdsFromWorkspace: () => new Set(),
  isSafeAutoRecordsPhotoId: () => true,
  readAutoRecordsPhotoJpeg: vi.fn(),
  deleteAutoRecordsPhoto: vi.fn(),
}));

const SESSION = "cs_test_zz9999";

beforeEach(() => {
  admin.ok = true;
  writeCheckcarPhoto.mockClear();
});

describe("prepare-draft portfeļa PDF", () => {
  it("bez auth - 401", async () => {
    admin.ok = false;
    const { POST } = await import("@/app/api/admin/prepare-draft/route");
    const res = await POST(
      postMultipart(
        "http://localhost/x",
        multipart({ sessionId: SESSION }, [{ field: "files", name: "a.pdf", bytes: tinyPdfBytes(), type: "application/pdf" }]),
      ),
    );
    expect(res.status).toBe(401);
    await expectNoLeak(res, "prepare-draft");
  });

  it("kopējais apjoms pārāk liels - 413", async () => {
    const { POST } = await import("@/app/api/admin/prepare-draft/route");
    const form = new FormData();
    form.set("sessionId", SESSION);
    form.append("files", largeFile("a.pdf", PDF_MAX_TOTAL_BYTES));
    const res = await POST(postMultipart("http://localhost/x", form));
    expect(res.status).toBe(413);
    await expectNoLeak(res, "prepare-draft");
  });
});

describe("partner-client-report Blob JSON", () => {
  it("bez auth - 401", async () => {
    admin.ok = false;
    const { POST } = await import("@/app/api/admin/partner-client-report/route");
    const res = await POST(
      new Request("http://localhost/x", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: SESSION, blobUrl: "https://x.blob.vercel-storage.com/admin-notify-portfolio/cs_other/x.pdf" }),
      }),
    );
    expect(res.status).toBe(401);
    await expectNoLeak(res, "partner-client-report");
  });
});

describe("loģistikas pasūtījuma dokumenti", () => {
  it("bez auth - 401", async () => {
    admin.ok = false;
    const { POST } = await import("@/app/api/admin/iriss-logistics/orders/[id]/documents/route");
    const res = await POST(
      postMultipart(
        "http://localhost/x",
        multipart({ section: "A", type: "car_invoice" }, [{ name: "a.pdf", bytes: tinyPdfBytes() }]),
      ),
      { params: Promise.resolve({ id: "ord_zz9999" }) },
    );
    expect(res.status).toBe(401);
    await expectNoLeak(res, "iriss-logistics/orders/documents");
  });

  it("pārāk liels PDF - 413", async () => {
    const { POST } = await import("@/app/api/admin/iriss-logistics/orders/[id]/documents/route");
    const form = new FormData();
    form.set("section", "A");
    form.set("type", "car_invoice");
    form.set("file", largeFile("big.pdf", PDF_MAX_FILE_BYTES + 1));
    const res = await POST(postMultipart("http://localhost/x", form), { params: Promise.resolve({ id: "ord_zz9999" }) });
    expect(res.status).toBe(413);
    await expectNoLeak(res, "iriss-logistics/orders/documents");
  });
});

describe("B2B bulk-check izklājnes fails", () => {
  it("pārāk liels xlsx - 400", async () => {
    const { POST } = await import("@/app/api/partner/orders/bulk-check/route");
    const form = new FormData();
    form.set("parseOnly", "1");
    form.set("file", largeFile("vins.xlsx", 1_000_001, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"));
    const res = await POST(postMultipart("http://localhost/x", form));
    expect(res.status).toBe(400);
    await expectNoLeak(res, "partner/bulk-check");
    const json = (await res.json()) as { error: string };
    expect(json.error).toBe("file_too_large");
  });
});

describe("papildu foto maršruti (auth)", () => {
  const routes = [
    "@/app/api/admin/incident-photo/route",
    "@/app/api/admin/listing-analysis-photo/route",
    "@/app/api/admin/consultation-slot-photo/route",
    "@/app/api/admin/asv-photo/route",
    "@/app/api/admin/auto-records-photo/route",
  ] as const;

  for (const routePath of routes) {
    it(`${routePath} POST bez auth`, async () => {
      admin.ok = false;
      const { POST } = await import(routePath);
      const jpeg = await tinyJpegBytes();
      const form = new FormData();
      form.set("sessionId", SESSION);
      form.set("file", new File([Uint8Array.from(jpeg)], "f.jpg", { type: "image/jpeg" }));
      const res = await POST(postMultipart("http://localhost/x", form));
      expect(res.status).toBe(401);
      await expectNoLeak(res, routePath);
    });
  }
});

describe("checkcar-import photo", () => {
  it("ne-PDF/MIME pirms normalizācijas - 415", async () => {
    const { POST } = await import("@/app/api/admin/checkcar-import/route");
    const res = await POST(
      postMultipart(
        "http://localhost/x",
        multipart(
          { action: "photo", kind: "order", id: SESSION },
          [{ name: "x.pdf", bytes: tinyPdfBytes(), type: "application/pdf" }],
        ),
      ),
    );
    expect(res.status).toBe(415);
  });

  it("derīgs JPEG tiek pieņemts", async () => {
    const jpeg = await tinyJpegBytes();
    const { POST } = await import("@/app/api/admin/checkcar-import/route");
    const res = await POST(
      postMultipart(
        "http://localhost/x",
        multipart({ action: "photo", kind: "order", id: SESSION }, [{ name: "f.jpg", bytes: jpeg, type: "image/jpeg" }]),
      ),
    );
    expect(res.status).toBe(200);
    expect(writeCheckcarPhoto).toHaveBeenCalled();
    await expectNoLeak(res, "checkcar-import");
  });
});

describe("neaptverts maršruts", () => {
  it.todo("P2: iriss/logistics/cars multipart - atsevišķs drošības tests (nepārnests no documents)");
});