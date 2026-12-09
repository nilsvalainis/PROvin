import { afterEach, describe, expect, it, vi } from "vitest";
import { getSiteOrigin } from "@/lib/email/mail-config";
import { getPublicSiteOrigin, getTrustedAdminUiOrigin, getTrustedPaymentOrigin } from "@/lib/site-url";

describe("getPublicSiteOrigin", () => {
  const previous = process.env.NEXT_PUBLIC_SITE_URL;

  afterEach(() => {
    if (previous == null) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previous;
  });

  it("canonicalizes apex and www production hosts to https://www.provin.lv", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://provin.lv";
    expect(getPublicSiteOrigin()).toBe("https://www.provin.lv");
    process.env.NEXT_PUBLIC_SITE_URL = "http://www.provin.lv/";
    expect(getPublicSiteOrigin()).toBe("https://www.provin.lv");
    process.env.NEXT_PUBLIC_SITE_URL = "provin.lv";
    expect(getPublicSiteOrigin()).toBe("https://www.provin.lv");
  });

  it("keeps localhost and preview origins unchanged", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
    expect(getPublicSiteOrigin()).toBe("http://localhost:3000");
    delete process.env.NEXT_PUBLIC_SITE_URL;
    expect(getPublicSiteOrigin()).toBe("http://localhost:3000");
  });
});

describe("getTrustedPaymentOrigin", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("normalizē apex env un neizmanto VERCEL_URL", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://provin.lv");
    vi.stubEnv("VERCEL_URL", "evil-preview.vercel.app");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(getTrustedPaymentOrigin()).toBe("https://www.provin.lv");
  });

  it("bez SITE_URL preview dod localhost, ne vercel.app", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    vi.stubEnv("VERCEL_URL", "evil-preview.vercel.app");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("NODE_ENV", "development");
    expect(getTrustedPaymentOrigin()).toBe("http://localhost:3000");
  });
});

describe("getSiteOrigin (e-pasti)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sakrīt ar www kanonu", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://provin.lv");
    expect(getSiteOrigin()).toBe("https://www.provin.lv");
  });
});

describe("getTrustedAdminUiOrigin", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("atgriež env kanonu, kad SITE_URL ir aizpildīts", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://provin.lv");
    expect(getTrustedAdminUiOrigin()).toBe("https://www.provin.lv");
  });
});
