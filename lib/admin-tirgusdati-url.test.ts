import { describe, expect, it } from "vitest";
import {
  buildTirgusDatiHistoryUrlWithListing,
  buildTirgusDatiOpenUrl,
  TIRGUS_DATI_HOME_URL,
  TIRGUS_DATI_LISTINGS_HISTORY_URL,
} from "@/lib/admin-tirgusdati-url";

const SAMPLE_LISTING = "https://www.example.test/auto/listing-abc";

describe("buildTirgusDatiOpenUrl", () => {
  it("returns home URL when listing url is non-empty after trim", () => {
    expect(buildTirgusDatiOpenUrl(SAMPLE_LISTING)).toBe(TIRGUS_DATI_HOME_URL);
    expect(buildTirgusDatiOpenUrl(`  ${SAMPLE_LISTING}  `)).toBe(TIRGUS_DATI_HOME_URL);
  });

  it("returns null for blank input", () => {
    expect(buildTirgusDatiOpenUrl("")).toBeNull();
    expect(buildTirgusDatiOpenUrl("   ")).toBeNull();
  });
});

describe("buildTirgusDatiHistoryUrlWithListing", () => {
  it("encodes listing url in history query", () => {
    const url = buildTirgusDatiHistoryUrlWithListing(SAMPLE_LISTING);
    expect(url).toBe(`${TIRGUS_DATI_LISTINGS_HISTORY_URL}?url=${encodeURIComponent(SAMPLE_LISTING)}`);
  });

  it("returns null for blank listing", () => {
    expect(buildTirgusDatiHistoryUrlWithListing("")).toBeNull();
  });
});