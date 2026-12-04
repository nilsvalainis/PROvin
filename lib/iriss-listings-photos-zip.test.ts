import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { isAllowedListingPhotoUrl, zipListingPhotoUrls } from "@/lib/iriss-listings-photos-zip";

describe("isAllowedListingPhotoUrl", () => {
  it("allows auction CDNs and rejects other hosts, http, credentials and IPs", () => {
    expect(isAllowedListingPhotoUrl("https://cdn.autobid.de/data/cars/x.jpg")).toBe(true);
    expect(isAllowedListingPhotoUrl("https://images.openlane.eu/a.jpg")).toBe(true);
    expect(isAllowedListingPhotoUrl("https://img-pa.auto1.com/x.jpg")).toBe(true);
    expect(isAllowedListingPhotoUrl("https://cdn.auto1.eu/x.jpg")).toBe(true);
    expect(isAllowedListingPhotoUrl("https://images.ecarstrade.com/x.jpg")).toBe(true);
    expect(isAllowedListingPhotoUrl("https://evil.example/x.jpg")).toBe(false);
    expect(isAllowedListingPhotoUrl("http://cdn.autobid.de/x.jpg")).toBe(false);
    expect(isAllowedListingPhotoUrl("https://user:pass@cdn.autobid.de/x.jpg")).toBe(false);
    expect(isAllowedListingPhotoUrl("https://127.0.0.1/x.jpg")).toBe(false);
  });
});

describe("zipListingPhotoUrls pāradresācijas", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("302 uz evil hostu netiek sekots", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        calls.push(url);
        if (url.includes("autobid.de")) {
          return new Response(null, { status: 302, headers: { Location: "https://evil.example/x.jpg" } });
        }
        return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { "Content-Type": "image/jpeg" } });
      }),
    );
    await zipListingPhotoUrls(["https://cdn.autobid.de/data/cars/x.jpg"]).catch(() => undefined);
    expect(calls).toEqual(["https://cdn.autobid.de/data/cars/x.jpg"]);
    expect(calls.some((u) => u.includes("evil.example"))).toBe(false);
  });
});
