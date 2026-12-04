import { beforeEach, describe, expect, it, vi } from "vitest";

const { saveUpload } = vi.hoisted(() => ({
  saveUpload: vi.fn(async () => ({ path: "/orders/cs_test_zz999/file.pdf", duplicate: false, photo: false })),
}));

vi.mock("@/lib/admin-auth", () => ({ getAdminSession: vi.fn(async () => ({ user: "admin" })) }));
vi.mock("@/lib/order-documents-dropbox", () => ({ saveOrderUploadToDropbox: saveUpload }));

import { POST } from "@/app/api/admin/order-dropbox-upload/route";

const SID = "cs_test_zz999";

function pdfUpload(name: string, sizeBytes: number): Request {
  const body = new Uint8Array(sizeBytes);
  body[0] = 0x25;
  body[1] = 0x50;
  body[2] = 0x44;
  body[3] = 0x46;
  const form = new FormData();
  form.set("sessionId", SID);
  form.set("file", new File([body], name, { type: "application/pdf" }));
  return new Request("http://localhost/api/admin/order-dropbox-upload", { method: "POST", body: form });
}

beforeEach(() => {
  saveUpload.mockClear();
});

describe("POST /api/admin/order-dropbox-upload", () => {
  it("pārāk liels tiešais fails -> 413", async () => {
    const res = await POST(pdfUpload("ok.pdf", 4 * 1024 * 1024 + 1));
    expect(res.status).toBe(413);
    expect(saveUpload).not.toHaveBeenCalled();
  });

  it("../ nosaukums tiek nodots uz Dropbox slāni (tur sanitize)", async () => {
    const res = await POST(pdfUpload("../../evil.pdf", 128));
    expect(res.status).toBe(200);
    expect(saveUpload).toHaveBeenCalledTimes(1);
    expect(saveUpload).toHaveBeenCalledWith(
      SID,
      expect.objectContaining({ name: "../../evil.pdf" }),
      expect.anything(),
    );
  });
});