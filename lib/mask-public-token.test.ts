import { describe, expect, it } from "vitest";
import {
  formatPublicTokenLogValue,
  maskPublicTokenPath,
  maskPublicTokensInText,
  maskPublicTokenSegment,
  maskPublicTokenUrl,
} from "@/lib/mask-public-token";

const SECRET = "abcdefghijklmnopqrstuvwxyz012345";

describe("mask-public-token", () => {
  it("maskē ceļa segmentu, atstājot prefiksu un pirmās zīmes", () => {
    expect(maskPublicTokenPath(`/s/${SECRET}`)).toBe(`/s/${maskPublicTokenSegment(SECRET)}`);
    expect(maskPublicTokenPath(`/lv/atskaite/${SECRET}`)).toContain("...");
    expect(maskPublicTokenPath(`/p/d/${SECRET}/foto/1`)).toBe(`/p/d/${maskPublicTokenSegment(SECRET)}/foto/1`);
    expect(maskPublicTokenPath("/lv/pakalpojumi")).toBe("/lv/pakalpojumi");
  });

  it("maskē absolūtos URL un token query", () => {
    const url = `https://www.provin.lv/partneriem/registracija?token=${encodeURIComponent(SECRET)}`;
    const masked = maskPublicTokenUrl(url);
    expect(masked).not.toContain(SECRET);
    expect(masked).toContain("token=");
    expect(masked).toContain("...");
  });

  it("formatPublicTokenLogValue nesatur pilnu tokenu no kļūdas teksta", () => {
    const err = new Error(`fetch failed for https://www.provin.lv/b/${SECRET}`);
    expect(formatPublicTokenLogValue(err)).not.toContain(SECRET);
    expect(formatPublicTokenLogValue(err)).toContain("/b/");
  });

  it("maskPublicTokensInText darbojas relatīvam CSP blocked-uri", () => {
    const raw = `/s/${SECRET}/extra`;
    expect(maskPublicTokensInText(raw)).not.toContain(SECRET);
  });
});