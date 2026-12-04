import { describe, expect, it } from "vitest";
import { contentDispositionHeader } from "@/lib/content-disposition";

describe("contentDispositionHeader", () => {
  it("Škoda nosaukums der HTTP galvenei un saglabā pilno nosaukumu", () => {
    const h = contentDispositionHeader("P02846 Škoda Superb.pdf", "inline", "pavadzime.pdf");
    expect(() => new Headers({ "Content-Disposition": h })).not.toThrow();
    expect(h).toContain('filename="P02846_Skoda_Superb.pdf"');
    expect(decodeURIComponent(h.split("UTF-8''")[1]!)).toBe("P02846 Škoda Superb.pdf");
  });

  it("tukšs nosaukums - rezerves nosaukums", () => {
    expect(contentDispositionHeader("", "attachment", "pavadzime.pdf")).toContain('attachment; filename="pavadzime.pdf"');
  });

  it("saglabā ASCII atstarpes un defises filename= daļā", () => {
    const h = contentDispositionHeader("Traficom FI.pdf", "inline", "avots.pdf");
    expect(h).toContain('filename="Traficom FI.pdf"');
    expect(() => new Headers({ "Content-Disposition": h })).not.toThrow();
  });

  it("pēdiņas un backslash ASCII nosaukumā aizvieto", () => {
    const h = contentDispositionHeader('a"b\\c.pdf', "attachment", "x.pdf");
    expect(h).toContain('filename="a_b_c.pdf"');
  });

  it("semikols un atstarpes quoted filename= iekšā ir derīgi", () => {
    const h = contentDispositionHeader("rinda; otra.pdf", "inline", "x.pdf");
    expect(h).toContain('filename="rinda; otra.pdf"');
    expect(() => new Headers({ "Content-Disposition": h })).not.toThrow();
  });

  it("latviešu burti - ASCII fallback ar _, pilns nosaukums filename*", () => {
    const h = contentDispositionHeader("Rēķins par servisu.pdf", "inline", "dokuments.pdf");
    expect(h).toMatch(/filename="Rekins_par_servisu\.pdf"/);
    expect(decodeURIComponent(h.split("UTF-8''")[1]!)).toBe("Rēķins par servisu.pdf");
  });

  it("garš nosaukums - nemeta Headers kļūdu", () => {
    const long = `${"A".repeat(200)}.pdf`;
    const h = contentDispositionHeader(long, "attachment", "x.pdf");
    expect(() => new Headers({ "Content-Disposition": h })).not.toThrow();
    expect(h).toContain("filename*=");
  });
});
