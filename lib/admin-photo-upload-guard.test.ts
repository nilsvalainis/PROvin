import { describe, expect, it } from "vitest";

import { rejectAdminPhotoUpload } from "@/lib/admin-photo-upload-guard";
import { tinyJpegBytes } from "@/lib/test-api-upload-helpers";

describe("rejectAdminPhotoUpload", () => {
  it("pieņem derīgu JPEG MIME un parakstu", async () => {
    const jpeg = await tinyJpegBytes();
    expect(rejectAdminPhotoUpload({ type: "image/jpeg", name: "foto.jpg" }, jpeg)).toBe(false);
  });

  it("noraida PDF MIME pat ar JPEG paplašinājumu", async () => {
    const jpeg = await tinyJpegBytes();
    expect(rejectAdminPhotoUpload({ type: "application/pdf", name: "x.jpg" }, jpeg)).toBe(true);
  });

  it("noraida SVG MIME un saturu", () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(rejectAdminPhotoUpload({ type: "image/svg+xml", name: "x.svg" }, svg)).toBe(true);
  });
});