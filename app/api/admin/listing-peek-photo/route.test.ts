import { beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

const { addPhoto } = vi.hoisted(() => ({
  addPhoto: vi.fn(async () => ({ ok: true as const, photo: { id: "ph_test_1" } })),
}));

vi.mock("@/lib/admin-auth", () => ({ getAdminSession: vi.fn(async () => ({ user: "admin" })) }));
vi.mock("@/lib/listing-peek-store", () => ({
  addListingPeekPhoto: addPhoto,
  getListingPeekById: vi.fn(),
  removeListingPeekPhoto: vi.fn(),
}));
vi.mock("@/lib/listing-peek-photo-bytes", () => ({ readListingPeekPhotoJpeg: vi.fn() }));

import { POST } from "@/app/api/admin/listing-peek-photo/route";

async function tinyJpegFile(): Promise<File> {
  const bytes = await sharp({
    create: { width: 48, height: 48, channels: 3, background: "#334155" },
  })
    .jpeg({ quality: 80 })
    .toBuffer();
  return new File([bytes], "peek.jpg", { type: "image/jpeg" });
}

function upload(file: File): Request {
  const form = new FormData();
  form.set("id", "00000000-0000-4000-8000-000000000099");
  form.set("file", file);
  return new Request("http://localhost/api/admin/listing-peek-photo", { method: "POST", body: form });
}

beforeEach(() => {
  addPhoto.mockClear();
});

describe("POST /api/admin/listing-peek-photo", () => {
  it("HTML kā fails -> 400 invalid_jpeg", async () => {
    const html = new File([new TextEncoder().encode("<html>x</html>")], "x.html", { type: "text/html" });
    const res = await POST(upload(html));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe("invalid_jpeg");
    expect(addPhoto).not.toHaveBeenCalled();
  });

  it("derīgs JPEG -> 200", async () => {
    const form = new FormData();
    form.set("id", "00000000-0000-4000-8000-000000000099");
    form.set("file", await tinyJpegFile());
    const res = await POST(new Request("http://localhost/api/admin/listing-peek-photo", { method: "POST", body: form }));
    expect(res.status).toBe(200);
    expect(addPhoto).toHaveBeenCalledTimes(1);
  });
});