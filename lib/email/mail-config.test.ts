import { afterEach, describe, expect, it } from "vitest";
import {
  EMAIL_LINK_FALLBACK_ORIGIN,
  getEmailLinkOrigin,
  getSiteOrigin,
  isDisallowedEmailLinkOrigin,
} from "@/lib/email/mail-config";

describe("getEmailLinkOrigin", () => {
  const env = { ...process.env };

  afterEach(() => {
    process.env = { ...env };
  });

  it("atgriež publisko URL, ja env ir provin.lv", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://www.provin.lv";
    delete process.env.VERCEL_URL;
    expect(getEmailLinkOrigin()).toBe("https://www.provin.lv");
  });

  it("fallback uz provin.lv bez env un bez preview", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.VERCEL_URL;
    expect(getEmailLinkOrigin()).toBe(EMAIL_LINK_FALLBACK_ORIGIN);
  });

  it("ignorē localhost un Vercel preview pat ja iestatīts env", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
    expect(getEmailLinkOrigin()).toBe(EMAIL_LINK_FALLBACK_ORIGIN);
    process.env.NEXT_PUBLIC_SITE_URL = "https://provin-git-feat-x.vercel.app";
    expect(getEmailLinkOrigin()).toBe(EMAIL_LINK_FALLBACK_ORIGIN);
  });

  it("getSiteOrigin joprojām atbalsta preview iekšējiem izsaukumiem", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    process.env.VERCEL_URL = "preview-branch.vercel.app";
    expect(getSiteOrigin()).toBe("https://preview-branch.vercel.app");
    expect(getEmailLinkOrigin()).toBe(EMAIL_LINK_FALLBACK_ORIGIN);
  });
});

describe("isDisallowedEmailLinkOrigin", () => {
  it("atzīst aizliegtos hostus", () => {
    expect(isDisallowedEmailLinkOrigin("http://localhost:3000")).toBe(true);
    expect(isDisallowedEmailLinkOrigin("https://x.vercel.app")).toBe(true);
    expect(isDisallowedEmailLinkOrigin("https://provin.lv")).toBe(false);
  });
});