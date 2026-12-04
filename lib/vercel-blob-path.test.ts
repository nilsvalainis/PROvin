import { describe, expect, it } from "vitest";

import { vercelBlobPathHasPrefix, vercelBlobPathnameSegments } from "@/lib/vercel-blob-path";

describe("vercelBlobPath", () => {
  it("segmentu normalizācija un .. noraidīšana", () => {
    expect(vercelBlobPathnameSegments("/admin-source-pdf/cs_test/a.pdf")).toEqual([
      "admin-source-pdf",
      "cs_test",
      "a.pdf",
    ]);
    expect(vercelBlobPathnameSegments("/admin-source-pdf/cs_test/%2e%2e/x.pdf")).toBeNull();
    expect(vercelBlobPathHasPrefix("/admin-source-pdf/cs_test/file.pdf", ["admin-source-pdf", "cs_test"])).toBe(true);
    expect(
      vercelBlobPathHasPrefix("/zz/admin-source-pdf/cs_test/file.pdf", ["admin-source-pdf", "cs_test"]),
    ).toBe(false);
  });
});