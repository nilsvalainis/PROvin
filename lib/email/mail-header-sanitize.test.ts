import { describe, expect, it } from "vitest";
import {
  InvalidMailAddressError,
  normalizeMailAddressValue,
  sanitizeMailSubject,
} from "@/lib/email/mail-header-sanitize";

describe("sanitizeMailSubject", () => {
  it("aizstāj \\r\\n ar atstarpi, saglabā vienkāršu tematu", () => {
    expect(sanitizeMailSubject("PROVIN tests")).toBe("PROVIN tests");
    expect(sanitizeMailSubject("Temats\r\nX-Injected: 1")).toBe("Temats X-Injected: 1");
  });
});

describe("normalizeMailAddressValue", () => {
  it("noraida CRLF", () => {
    expect(() => normalizeMailAddressValue("a@example.com\r\nBcc: x@evil.example", "to")).toThrow(
      InvalidMailAddressError,
    );
  });

  it("pieņem parastu un display adresi", () => {
    expect(normalizeMailAddressValue("klients@example.com", "to")).toBe("klients@example.com");
    expect(normalizeMailAddressValue("PROVIN.LV <info@provin.lv>", "from")).toBe("PROVIN.LV <info@provin.lv>");
  });
});