import { describe, expect, it } from "vitest";

import {
  contentLengthExceeds,
  decodeBase64PdfField,
  isPdfMagicBytes,
  jsonBodyMaxBytesForDecodedPdf,
} from "@/lib/api-json-base64-upload";

const MIN_PDF = `%PDF-1.4\n${"x".repeat(120)}`;

describe("api-json-base64-upload", () => {
  it("jsonBodyMaxBytesForDecodedPdf pārsniedz dekodēto izmēru", () => {
    expect(jsonBodyMaxBytesForDecodedPdf(12 * 1024 * 1024)).toBeGreaterThan(12 * 1024 * 1024);
  });

  it("contentLengthExceeds atpazīst pārsniegumu", () => {
    const under = new Request("http://localhost/", {
      method: "POST",
      headers: { "Content-Length": "100" },
    });
    const over = new Request("http://localhost/", {
      method: "POST",
      headers: { "Content-Length": "999999" },
    });
    expect(contentLengthExceeds(under, 500)).toBe(false);
    expect(contentLengthExceeds(over, 500)).toBe(true);
  });

  it("decodeBase64PdfField validē PDF", () => {
    const ok = decodeBase64PdfField(Buffer.from(MIN_PDF).toString("base64"), 1024 * 1024);
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(isPdfMagicBytes(ok.bytes)).toBe(true);

    const bad = decodeBase64PdfField(Buffer.from("<html>").toString("base64"), 1024 * 1024);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.reason).toBe("not_pdf");
  });
});