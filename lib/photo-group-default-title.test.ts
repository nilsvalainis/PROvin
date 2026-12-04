import { describe, expect, it } from "vitest";
import { defaultArchivePhotoGroupTitle } from "@/lib/photo-group-default-title";

describe("defaultArchivePhotoGroupTitle", () => {
  it("uses Arhīva fotogrāfijas + Europe/Riga YYYY-MM-DD", () => {
    expect(defaultArchivePhotoGroupTitle(new Date("2026-10-19T22:30:00.000Z"))).toBe("Arhīva fotogrāfijas 2026-10-20");
    expect(defaultArchivePhotoGroupTitle(new Date("2024-01-04T22:00:00.000Z"))).toBe("Arhīva fotogrāfijas 2024-01-05");
  });
});
