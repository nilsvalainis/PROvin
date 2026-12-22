import { describe, expect, it } from "vitest";
import { storedFileHeaders } from "@/lib/safe-file-headers";

describe("storedFileHeaders", () => {
  it("PDF un bildes pārlūkā atver kā līdz šim", () => {
    for (const t of ["application/pdf", "image/jpeg", "image/PNG; charset=x", "image/webp"]) {
      const h = storedFileHeaders({ contentType: t, fileName: "Rēķins 1.pdf" });
      expect(h["Content-Type"]).toBe(t.split(";")[0]!.toLowerCase());
      expect(h["Content-Disposition"]).toMatch(/^inline; /);
      expect(h["X-Content-Type-Options"]).toBe("nosniff");
    }
  });

  it("aktīvu saturu nekad nerāda mūsu domēnā", () => {
    for (const t of ["text/html", "image/svg+xml", "application/xhtml+xml", "text/xml", "", null, "text/html;application/pdf"]) {
      const h = storedFileHeaders({ contentType: t, fileName: "x.html" });
      expect(h["Content-Type"]).toBe("application/octet-stream");
      expect(h["Content-Disposition"]).toMatch(/^attachment; /);
    }
  });

  it("lejupielāde un nosaukums bez galvenes injekcijas", () => {
    const h = storedFileHeaders({ contentType: "application/pdf", fileName: 'a"\r\nX: 1.pdf', download: true });
    expect(h["Content-Disposition"]).toMatch(/^attachment; /);
    expect(h["Content-Disposition"]).not.toMatch(/[\r\n]/);
  });
});
