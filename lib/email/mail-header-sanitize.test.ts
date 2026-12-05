import { describe, expect, it } from "vitest";
import {
  InvalidMailAddressError,
  normalizeMailAddressField,
  normalizeMailAddressValue,
  sanitizeMailSubject,
  splitMailAddressList,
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

  it("pieņem parastu, display un lielos burtus", () => {
    expect(normalizeMailAddressValue("klients@example.com", "to")).toBe("klients@example.com");
    expect(normalizeMailAddressValue("PROVIN.LV <Info@Provin.LV>", "to")).toBe("PROVIN.LV <Info@Provin.LV>");
    expect(normalizeMailAddressValue("Klients@Example.COM", "to")).toBe("Klients@Example.COM");
  });

  it("pieņem IDN domēnu punycode formātā", () => {
    expect(normalizeMailAddressValue("tests@xn--provin-9jb.lv", "to")).toBe("tests@xn--provin-9jb.lv");
  });

  it("replyTo noraida vairākas adreses ar komatu", () => {
    expect(() => normalizeMailAddressValue("a@b.lv, c@d.lv", "replyTo")).toThrow(InvalidMailAddressError);
  });

  it("noraida pēdiņas display vārdā", () => {
    expect(() => normalizeMailAddressValue('"Evil" <a@b.lv>', "to")).toThrow(InvalidMailAddressError);
  });
});

describe("normalizeMailAddressField", () => {
  it("komatu liste -> masīvs", () => {
    expect(normalizeMailAddressField("nils@example.lv, extra@provin.lv", "to")).toEqual([
      "nils@example.lv",
      "extra@provin.lv",
    ]);
  });

  it("masīvs (rīta kopsavilkums) saglabājas", () => {
    expect(normalizeMailAddressField(["ops@example.lv", "Nils <Nils@Example.LV>"], "to")).toEqual([
      "ops@example.lv",
      "Nils <Nils@Example.LV>",
    ]);
  });
});

describe("splitMailAddressList", () => {
  it("atbilst MORNING_SUMMARY_TO parsera formātam", () => {
    expect(splitMailAddressList("nils@example.lv, extra@provin.lv")).toEqual(["nils@example.lv", "extra@provin.lv"]);
  });
});