import { beforeEach, describe, expect, it, vi } from "vitest";

import { PDF_MAX_FILE_BYTES } from "@/lib/pdf-api-limits";
import {
  expectNoLeak,
  multipart,
  largeFile,
  postMultipart,
  tinyJpegBytes,
  tinyPdfBytes,
} from "@/lib/test-api-upload-helpers";

const admin = vi.hoisted(() => ({ ok: true }));
const dropboxSave = vi.hoisted(() =>
  vi.fn(async (_sessionId: string, _file: unknown, _opts?: unknown) => ({
    path: "/order/doc.pdf",
    duplicate: false,
    photo: false,
  })),
);
const writeCcVin = vi.hoisted(() => vi.fn(async () => undefined));
const orderDetail = vi.hoisted(() => ({
  id: "cs_test_zz9999",
  checkoutLine: "audit",
  customerEmail: "klients@example.com",
  partnerId: "",
  notes: "",
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-auth", () => ({ getAdminSession: vi.fn(async () => (admin.ok ? { name: "Admin" } : null)) }));
vi.mock("@/lib/admin-order-draft-store", () => ({
  getOrderDraftBlobConfig: () => ({ prefix: "t/", token: "x" }),
  getOrderDraftStorageDir: () => "/tmp/provin-test-upload",
  isSafeOrderDraftSessionId: (s: string) => /^cs_[a-z0-9_]+$/i.test(s),
  readOrderDraft: async () => null,
  patchOrderDraft: vi.fn(),
}));
vi.mock("@/lib/admin-orders", () => ({
  getCheckoutSessionDetail: vi.fn(async () => orderDetail),
}));
vi.mock("@/lib/order-documents-dropbox", () => ({
  saveOrderUploadToDropbox: (sessionId: string, file: unknown, opts?: unknown) => dropboxSave(sessionId, file, opts),
}));
vi.mock("@/lib/admin-source-pdf-blob-fetch", () => ({
  fetchSourcePdfsFromBlob: vi.fn(async () => []),
  deleteSourcePdfBlobs: vi.fn(async () => undefined),
}));
vi.mock("@/lib/listing-peek-store", () => ({
  addListingPeekPhoto: vi.fn(async () => ({ ok: true, photo: { id: "lp_ph_1" } })),
  getListingPeekById: vi.fn(async () => ({ id: "lp_test_zz9999", photos: [] })),
  removeListingPeekPhoto: vi.fn(async () => true),
}));
vi.mock("@/lib/listing-peek-photo-bytes", () => ({ readListingPeekPhotoJpeg: vi.fn(async () => null) }));
vi.mock("@/lib/admin-source-block-photo-store", () => ({
  SOURCE_BLOCK_PHOTO_MAX_BYTES: 400_000,
  collectSourceBlockPhotoIdsFromWorkspace: () => new Set(),
  deleteSourceBlockPhoto: vi.fn(),
  isSafeSourceBlockPhotoId: () => true,
  makeSourceBlockPhotoId: () => "sb_ph_1",
  readSourceBlockPhotoJpeg: vi.fn(),
  writeSourceBlockPhotoJpeg: vi.fn(),
}));
vi.mock("@/lib/admin-cc-vin-photo-store", () => ({
  CC_VIN_PHOTO_MAX_BYTES: 320_000,
  CC_VIN_MAX_PHOTOS: 20,
  makeCcVinPhotoId: () => "cc_ph_1",
  readCcVinPhotoJpeg: vi.fn(),
  writeCcVinPhotoJpeg: writeCcVin,
  collectCcVinPhotoIdsFromWorkspace: () => new Set(),
}));
vi.mock("@/lib/order-photo-dropbox", () => ({ stashOrderPhotoOriginal: vi.fn() }));
vi.mock("@/lib/kfzgutachten/pdf-text-server", () => ({ extractKfzGutachtenPdfText: vi.fn(async () => "") }));
vi.mock("@/lib/vendor-pdf-parse-core", () => ({
  parseVendorPdfTarget: (t: string) => (t === "autodna" ? "autodna" : null),
  runVendorPdfParse: vi.fn(async () => ({ status: 200, body: { ok: true } })),
}));
vi.mock("@/lib/admin-notify-client-eligibility", () => ({ canNotifyClientOrder: () => true }));
vi.mock("@/lib/dealer-send-recipient", () => ({
  resolveDealerSendRecipient: vi.fn(async () => ({ ok: true, to: "klients@example.com" })),
  dealerSendRecipientErrorBody: () => ({}),
}));
vi.mock("@/lib/email/send-transactional", () => ({ trySendDealerDataOperatorEmail: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/email/dealer-email-context-server", () => ({ loadReportEmailExtras: vi.fn(async () => ({})) }));
vi.mock("@/lib/order-client-marks-store", () => ({ recordDealerSendOnServer: vi.fn() }));
vi.mock("@/lib/review-ask-store", () => ({ enqueueReviewAskAfterReport: vi.fn() }));
vi.mock("@/lib/admin-ai", () => ({ getAnthropicApiKeyFromEnv: () => "test-key" }));
vi.mock("@/lib/admin-ai-demo-guard", () => ({ assertAiAllowedForSession: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/admin-copilot-ai", () => ({ buildCopilotContextText: () => "", runOrderCopilotAi: vi.fn() }));
vi.mock("@/lib/admin-copilot-agent", () => ({ runCopilotSmartAgent: vi.fn() }));
vi.mock("@/lib/admin-copilot-budget", () => ({ readCopilotBudgetStatus: vi.fn(), addCopilotSpend: vi.fn() }));
vi.mock("@/lib/admin-copilot-chat-store", () => ({
  appendCopilotChatMessages: vi.fn(),
  clearCopilotChat: vi.fn(),
  isCopilotChatStoreEnabled: () => false,
  readCopilotChat: vi.fn(),
}));
vi.mock("@/lib/admin-costs-persist", () => ({ persistAiCostRecords: vi.fn() }));
vi.mock("@/lib/admin-ai-route-response", () => ({
  nextJsonWithAiUsage: (fn: () => Promise<Response>) => fn(),
  withAiUsageOnJsonResponse: (fn: () => Promise<Response>) => fn(),
}));

const SESSION = "cs_test_zz9999";

beforeEach(() => {
  admin.ok = true;
  dropboxSave.mockClear();
  writeCcVin.mockReset();
  writeCcVin.mockResolvedValue(undefined);
});

describe("admin order-dropbox-upload", () => {
  it("bez sesijas - 401", async () => {
    admin.ok = false;
    const { POST } = await import("@/app/api/admin/order-dropbox-upload/route");
    const res = await POST(postMultipart("http://localhost/api/admin/order-dropbox-upload", multipart({ sessionId: SESSION }, [])));
    expect(res.status).toBe(401);
    await expectNoLeak(res, "order-dropbox-upload");
    expect(dropboxSave).not.toHaveBeenCalled();
  });

  it("pārāk liels tiešais fails - 413 pirms Dropbox", async () => {
    const { POST } = await import("@/app/api/admin/order-dropbox-upload/route");
    const form = new FormData();
    form.set("sessionId", SESSION);
    form.set("file", largeFile("liels.pdf", 4 * 1024 * 1024 + 1));
    const res = await POST(postMultipart("http://localhost/api/admin/order-dropbox-upload", form));
    expect(res.status).toBe(413);
    expect(dropboxSave).not.toHaveBeenCalled();
    await expectNoLeak(res, "order-dropbox-upload");
  });

  it("sanitizē bīstamu file.name pirms saveOrderUploadToDropbox", async () => {
    const { POST } = await import("@/app/api/admin/order-dropbox-upload/route");
    const res = await POST(
      postMultipart(
        "http://localhost/api/admin/order-dropbox-upload",
        multipart({ sessionId: SESSION }, [{ name: "../../sekrets.pdf", bytes: tinyPdfBytes(), type: "application/pdf" }]),
      ),
    );
    expect(res.status).toBe(200);
    const arg = dropboxSave.mock.calls[0]?.[1] as { name: string };
    expect(arg.name).toBe("sekrets.pdf");
    await expectNoLeak(res, "order-dropbox-upload");
  });

  it("saglabā lasāmu latviešu faila nosaukumu", async () => {
    const { POST } = await import("@/app/api/admin/order-dropbox-upload/route");
    await POST(
      postMultipart(
        "http://localhost/api/admin/order-dropbox-upload",
        multipart({ sessionId: SESSION }, [{ name: "Rēķins par auto.pdf", bytes: tinyPdfBytes(), type: "application/pdf" }]),
      ),
    );
    const arg = dropboxSave.mock.calls[0]?.[1] as { name: string };
    expect(arg.name).toBe("Rēķins par auto.pdf");
  });
});

describe("admin PDF parse maršruti", () => {
  it("parse-pdf: bez auth - 401", async () => {
    admin.ok = false;
    const { POST } = await import("@/app/api/admin/reports/parse-pdf/route");
    const res = await POST(
      postMultipart(
        "http://localhost/x",
        multipart({ target: "autodna" }, [{ name: "x.pdf", bytes: tinyPdfBytes(), type: "application/pdf" }]),
      ),
    );
    expect(res.status).toBe(401);
    await expectNoLeak(res, "parse-pdf");
  });

  it("parse-pdf: .exe - 400", async () => {
    admin.ok = true;
    const { POST } = await import("@/app/api/admin/reports/parse-pdf/route");
    const res = await POST(
      postMultipart(
        "http://localhost/x",
        multipart({ target: "autodna" }, [{ name: "virus.exe", bytes: Buffer.from("MZ"), type: "application/x-msdownload" }]),
      ),
    );
    expect(res.status).toBe(400);
    await expectNoLeak(res, "parse-pdf");
  });

  it("vendor-pdf: pārāk liels - 413", async () => {
    admin.ok = true;
    const { POST } = await import("@/app/api/admin/copilot/vendor-pdf/route");
    const form = new FormData();
    form.set("sessionId", SESSION);
    form.set("target", "autodna");
    form.set("sourceBlocks", "{}");
    form.set("file", largeFile("big.pdf", PDF_MAX_FILE_BYTES + 1));
    const res = await POST(postMultipart("http://localhost/x", form));
    expect(res.status).toBe(413);
    await expectNoLeak(res, "vendor-pdf");
  });

  it("kfzgutachten: .exe netiek apstrādāts kā PDF", async () => {
    admin.ok = true;
    const { POST } = await import("@/app/api/admin/kfzgutachten/parse/route");
    const form = new FormData();
    form.append("files", fileFrom("virus.exe", Buffer.from("MZ"), "application/x-msdownload"));
    const res = await POST(postMultipart("http://localhost/x", form));
    expect(res.status).toBe(200);
    await expectNoLeak(res, "kfzgutachten");
    const json = (await res.json()) as { ok: boolean; warnings: string[] };
    expect(json.ok).toBe(false);
    expect(json.warnings.join(" ")).toMatch(/nav PDF/i);
  });

  it("ai-extract: funkcija atspējota - 410 (neizsauc AI)", async () => {
    admin.ok = true;
    const { POST } = await import("@/app/api/admin/reports/ai-extract/route");
    const res = await POST(
      postMultipart("http://localhost/x", multipart({ sessionId: SESSION }, [{ name: "x.pdf", bytes: tinyPdfBytes() }])),
    );
    expect(res.status).toBe(410);
    await expectNoLeak(res, "ai-extract");
  });
});

describe("admin foto maršruti", () => {
  const photoRoutes = [
    { importPath: "@/app/api/admin/listing-peek-photo/route", fields: { id: "lp_test_zz9999" } },
    { importPath: "@/app/api/admin/source-block-photo/route", fields: { sessionId: SESSION, blockKey: "autodna", currentCount: "0" } },
    { importPath: "@/app/api/admin/cc-vin-photo/route", fields: { sessionId: SESSION, currentCount: "0" } },
  ] as const;

  for (const r of photoRoutes) {
    it(`${r.importPath}: bez auth - 401`, async () => {
      admin.ok = false;
      const { POST } = await import(r.importPath);
      const jpeg = await tinyJpegBytes();
      const res = await POST(
        postMultipart(`http://localhost/x`, multipart(r.fields as Record<string, string>, [{ name: "a.jpg", bytes: jpeg, type: "image/jpeg" }])),
      );
      expect(res.status).toBe(401);
      await expectNoLeak(res, r.importPath);
    });

    it(`${r.importPath}: SVG noraidīts`, async () => {
      admin.ok = true;
      const { POST } = await import(r.importPath);
      const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
      const res = await POST(
        postMultipart(
          `http://localhost/x`,
          multipart(r.fields as Record<string, string>, [{ name: "x.svg", bytes: svg, type: "image/svg+xml" }]),
        ),
      );
      expect(res.status).toBe(400);
      await expectNoLeak(res, r.importPath);
    });
  }
});

describe("admin dealer-data/send-pdf", () => {
  it("bez auth - 401", async () => {
    admin.ok = false;
    const { POST } = await import("@/app/api/admin/dealer-data/send-pdf/route");
    const res = await POST(
      postMultipart(
        "http://localhost/x",
        multipart({ sessionId: SESSION, subject: "T", text: "Teksts" }, [{ field: "reportPdf", name: "d.pdf", bytes: tinyPdfBytes(), type: "application/pdf" }]),
      ),
    );
    expect(res.status).toBe(401);
    await expectNoLeak(res, "dealer-data/send-pdf");
  });

  it("ne-PDF MIME - 400", async () => {
    admin.ok = true;
    const { POST } = await import("@/app/api/admin/dealer-data/send-pdf/route");
    const res = await POST(
      postMultipart(
        "http://localhost/x",
        multipart({ sessionId: SESSION, subject: "T", text: "Teksts" }, [
          { field: "reportPdf", name: "x.html", bytes: Buffer.from("<html></html>"), type: "text/html" },
        ]),
      ),
    );
    expect(res.status).toBe(400);
    await expectNoLeak(res, "dealer-data/send-pdf");
  });
});

describe("admin copilot multipart", () => {
  it("bez auth - 401", async () => {
    admin.ok = false;
    const { POST } = await import("@/app/api/admin/copilot/route");
    const res = await POST(
      postMultipart("http://localhost/x", multipart({ sessionId: SESSION, message: "Sveiki" }, [{ name: "a.pdf", bytes: tinyPdfBytes(), type: "application/pdf" }])),
    );
    expect(res.status).toBe(401);
    await expectNoLeak(res, "copilot");
  });

  it(".exe noraidīts pirms AI", async () => {
    admin.ok = true;
    const { POST } = await import("@/app/api/admin/copilot/route");
    const res = await POST(
      postMultipart(
        "http://localhost/x",
        multipart({ sessionId: SESSION, message: "Sveiki", sourceBlocks: "{}" }, [
          { name: "bad.exe", bytes: Buffer.from("MZ"), type: "application/x-msdownload" },
        ]),
      ),
    );
    expect(res.status).toBe(400);
    await expectNoLeak(res, "copilot");
  });
});

function fileFrom(name: string, bytes: Buffer, type: string): File {
  return new File([Uint8Array.from(bytes)], name, { type });
}

describe("cc-vin-photo write kļūdas", () => {
  it("write_failed atbilde bez detail", async () => {
    writeCcVin.mockRejectedValueOnce(new Error("EACCES permission denied"));
    const { POST } = await import("@/app/api/admin/cc-vin-photo/route");
    const jpeg = await tinyJpegBytes();
    const res = await POST(
      postMultipart(
        "http://localhost/x",
        multipart({ sessionId: SESSION, currentCount: "0" }, [{ name: "a.jpg", bytes: jpeg, type: "image/jpeg" }]),
      ),
    );
    expect(res.status).toBe(503);
    await expectNoLeak(res, "cc-vin-photo");
    expect(await res.json()).toEqual({ error: "write_failed" });
  });
});