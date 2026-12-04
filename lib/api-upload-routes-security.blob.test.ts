import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isSafeAdminOrderId, sourcePdfBlobPathPrefix } from "@/lib/admin-source-pdf-blob-constants";
import { notifyPortfolioPathPrefix } from "@/lib/admin-notify-blob-constants";
import { NOTIFY_REPORT_MAX_ATTACHMENTS_BYTES } from "@/lib/notify-report-email-limits";
import { PDF_MAX_FILE_BYTES } from "@/lib/pdf-api-limits";
import { REPORT_PDF_MAX_HTML_BYTES, reportPdfPathPrefix } from "@/lib/report-pdf-constants";
import { assertNoInternalLeak } from "@/lib/test-api-upload-helpers";

const blobUpload = vi.hoisted(() => ({
  onBefore: null as
    | ((
        pathname: string,
        clientPayload: string | null,
      ) => Promise<{
        allowedContentTypes: string[];
        maximumSizeInBytes: number;
        tokenPayload?: string | null;
      }>)
    | null,
  rejectNext: null as Error | null,
}));

vi.mock("@vercel/blob/client", () => ({
  handleUpload: vi.fn(async (opts: {
    body: { type: string };
    onBeforeGenerateToken: NonNullable<typeof blobUpload.onBefore>;
  }) => {
    blobUpload.onBefore = opts.onBeforeGenerateToken;
    if (opts.body.type === "blob.generate-client-token") {
      if (blobUpload.rejectNext) throw blobUpload.rejectNext;
    }
    return { ok: true, type: opts.body.type };
  }),
}));

const adminSession = vi.hoisted(() => ({ ok: true }));
vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: vi.fn(async () => (adminSession.ok ? { user: "admin" } : null)),
}));

function jsonPost(path: string, body: unknown): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  adminSession.ok = true;
  blobUpload.onBefore = null;
  blobUpload.rejectNext = null;
  process.env.BLOB_READ_WRITE_TOKEN = "test-blob-token";
});

afterEach(() => {
  delete process.env.BLOB_READ_WRITE_TOKEN;
});

const SID = "cs_test_zz9999";

describe("notify-blob-upload", () => {
  it("bez sesijas - 401", async () => {
    adminSession.ok = false;
    const { POST } = await import("@/app/api/admin/notify-blob-upload/route");
    const res = await POST(jsonPost("/api/admin/notify-blob-upload", { type: "blob.generate-client-token", payload: {} }));
    expect(res.status).toBe(401);
    await expectNoLeak(res);
  });

  it("onBefore: sessionId un prefikss", async () => {
    const { POST } = await import("@/app/api/admin/notify-blob-upload/route");
    await POST(jsonPost("/api/admin/notify-blob-upload", { type: "blob.generate-client-token", payload: {} }));
    expect(blobUpload.onBefore).toBeTruthy();
    const good = `${notifyPortfolioPathPrefix(SID)}/1-test.pdf`;
    const opts = await blobUpload.onBefore!(good, JSON.stringify({ sessionId: SID }));
    expect(opts.maximumSizeInBytes).toBe(NOTIFY_REPORT_MAX_ATTACHMENTS_BYTES);
    await expect(blobUpload.onBefore!("other/prefix/x.pdf", JSON.stringify({ sessionId: SID }))).rejects.toThrow();
    await expect(blobUpload.onBefore!(good, JSON.stringify({ sessionId: "../evil" }))).rejects.toThrow();
  });

  it("kļūda bez stack un bez Error.message", async () => {
    blobUpload.rejectNext = new Error("Invalid clientPayload.sessionId");
    const { POST } = await import("@/app/api/admin/notify-blob-upload/route");
    const res = await POST(jsonPost("/api/admin/notify-blob-upload", { type: "blob.generate-client-token", payload: {} }));
    expect(res.status).toBe(400);
    const body = await res.text();
    assertNoInternalLeak(body, "blob-upload");
    expect(JSON.parse(body)).toEqual({ error: "handle_upload_failed" });
  });
});

describe("copilot/pdf-blob-upload", () => {
  it("bez sesijas - 401", async () => {
    adminSession.ok = false;
    const { POST } = await import("@/app/api/admin/copilot/pdf-blob-upload/route");
    expect((await POST(jsonPost("/api/admin/copilot/pdf-blob-upload", { type: "blob.generate-client-token", payload: {} }))).status).toBe(401);
  });

  it("onBefore: tikai PDF prefiksā", async () => {
    const { POST } = await import("@/app/api/admin/copilot/pdf-blob-upload/route");
    await POST(jsonPost("/api/admin/copilot/pdf-blob-upload", { type: "blob.generate-client-token", payload: {} }));
    const good = `${sourcePdfBlobPathPrefix(SID)}/report.pdf`;
    const opts = await blobUpload.onBefore!(good, JSON.stringify({ sessionId: SID }));
    expect(opts.maximumSizeInBytes).toBe(PDF_MAX_FILE_BYTES);
    expect(opts.allowedContentTypes).toEqual(["application/pdf"]);
    expect(isSafeAdminOrderId(SID)).toBe(true);
  });

  it("kļūda bez Error.message", async () => {
    blobUpload.rejectNext = new Error("Invalid pathname prefix for source PDF upload");
    const { POST } = await import("@/app/api/admin/copilot/pdf-blob-upload/route");
    const res = await POST(jsonPost("/api/admin/copilot/pdf-blob-upload", { type: "blob.generate-client-token", payload: {} }));
    expect(res.status).toBe(400);
    const body = await res.text();
    assertNoInternalLeak(body, "blob-upload");
    expect(JSON.parse(body)).toEqual({ error: "handle_upload_failed" });
  });
});

describe("report-pdf/upload", () => {
  it("bez sesijas - 401", async () => {
    adminSession.ok = false;
    const { POST } = await import("@/app/api/admin/report-pdf/upload/route");
    expect((await POST(jsonPost("/api/admin/report-pdf/upload", { type: "blob.generate-client-token", payload: {} }))).status).toBe(401);
  });

  it("onBefore: tikai .html zem pasūtījuma mapes", async () => {
    const { POST } = await import("@/app/api/admin/report-pdf/upload/route");
    await POST(jsonPost("/api/admin/report-pdf/upload", { type: "blob.generate-client-token", payload: {} }));
    const good = `${reportPdfPathPrefix(SID)}report.html`;
    const opts = await blobUpload.onBefore!(good, JSON.stringify({ sessionId: SID }));
    expect(opts.maximumSizeInBytes).toBe(REPORT_PDF_MAX_HTML_BYTES);
    await expect(blobUpload.onBefore!(`${reportPdfPathPrefix(SID)}evil.pdf`, JSON.stringify({ sessionId: SID }))).rejects.toThrow();
    expect(isSafeAdminOrderId(SID)).toBe(true);
  });
});

async function expectNoLeak(res: Response): Promise<void> {
  assertNoInternalLeak(await res.text(), "blob-upload");
}