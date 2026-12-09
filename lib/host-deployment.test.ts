import { NextResponse } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyPreviewIndexingHeaders,
  isNonProductionVercelDeployment,
  isVercelAppHostname,
  PREVIEW_INDEXING_ROBOTS_TAG,
  shouldBlockPublicIndexing,
} from "@/lib/host-deployment";

describe("host-deployment preview indexing", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("atzīst vercel.app hostus", () => {
    expect(isVercelAppHostname("feat-xyz.vercel.app")).toBe(true);
    expect(isVercelAppHostname("www.provin.lv")).toBe(false);
  });

  it("bloķē indeksāciju preview deployment un vercel.app", () => {
    expect(shouldBlockPublicIndexing("www.provin.lv", { VERCEL_ENV: "production" })).toBe(false);
    expect(shouldBlockPublicIndexing("www.provin.lv", { VERCEL_ENV: "preview" })).toBe(true);
    expect(shouldBlockPublicIndexing("main-git-main.vercel.app", { VERCEL_ENV: "production" })).toBe(true);
    expect(shouldBlockPublicIndexing("localhost:3040", { VERCEL_ENV: undefined })).toBe(false);
  });

  it("isNonProductionVercelDeployment tikai ja VERCEL_ENV iestatīts", () => {
    expect(isNonProductionVercelDeployment({ VERCEL_ENV: undefined })).toBe(false);
    expect(isNonProductionVercelDeployment({ VERCEL_ENV: "production" })).toBe(false);
    expect(isNonProductionVercelDeployment({ VERCEL_ENV: "preview" })).toBe(true);
  });

  it("applyPreviewIndexingHeaders neaizstāj esošo X-Robots-Tag", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const plain = NextResponse.next();
    applyPreviewIndexingHeaders(plain, "www.provin.lv", { VERCEL_ENV: "preview" });
    expect(plain.headers.get("X-Robots-Tag")).toBe(PREVIEW_INDEXING_ROBOTS_TAG);

    const existing = NextResponse.next();
    existing.headers.set("X-Robots-Tag", "noindex, follow");
    applyPreviewIndexingHeaders(existing, "www.provin.lv", { VERCEL_ENV: "preview" });
    expect(existing.headers.get("X-Robots-Tag")).toBe("noindex, follow");
  });
});