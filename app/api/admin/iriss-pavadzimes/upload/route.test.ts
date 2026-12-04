import { beforeEach, describe, expect, it, vi } from "vitest";

const { uploadPavadzime } = vi.hoisted(() => ({
  uploadPavadzime: vi.fn(),
}));

vi.mock("@/lib/staff-auth", () => ({
  isWaybillOnlyActor: () => false,
  requireIrissSectionApi: vi.fn(async () => ({ ok: true, actor: { id: "staff_1" } })),
  waybillOnlyForbidden: () => new Response(null, { status: 403 }),
}));
vi.mock("@/lib/iriss-pavadzimes-list", () => ({
  canSeeWaybillOrders: () => false,
  loadIrissPavadzimesPageData: vi.fn(async () => ({ rows: [] })),
}));
vi.mock("@/lib/iriss-pavadzimes-store", () => ({ uploadIrissPavadzime: uploadPavadzime }));

import { POST } from "@/app/api/admin/iriss-pavadzimes/upload/route";

beforeEach(() => {
  uploadPavadzime.mockClear();
});

describe("POST /api/admin/iriss-pavadzimes/upload", () => {
  it("ne-PDF nosaukums -> 400 not_pdf", async () => {
    const form = new FormData();
    form.set("file", new File([new Uint8Array(8)], "doc.txt", { type: "text/plain" }));
    const res = await POST(new Request("http://localhost/api/admin/iriss-pavadzimes/upload", { method: "POST", body: form }));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe("not_pdf");
    expect(uploadPavadzime).not.toHaveBeenCalled();
  });

  it(".pdf nosaukums bez PDF parakstes -> 400 not_pdf", async () => {
    const form = new FormData();
    form.set("file", new File([new Uint8Array(200)], "fake.pdf", { type: "application/pdf" }));
    const res = await POST(new Request("http://localhost/api/admin/iriss-pavadzimes/upload", { method: "POST", body: form }));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe("not_pdf");
    expect(uploadPavadzime).not.toHaveBeenCalled();
  });
});