import { describe, expect, it } from "vitest";
import {
  auctionCardCount,
  auctionCardOrdinal,
  auctionCardPlatformTitle,
  auctionCardText,
  clientAuctionPlatformLabel,
  translateAuctionValueParts,
} from "@/lib/auction-lot-cards-i18n";

describe("auctionCardOrdinal", () => {
  it("formats ordinals per language", () => {
    expect(auctionCardOrdinal(2, "lv")).toBe("2. izsole");
    expect(auctionCardOrdinal(2, "en")).toBe("Auction 2");
    expect(auctionCardOrdinal(2, "ru")).toBe("Аукцион 2");
    expect(auctionCardOrdinal(2, "de")).toBe("2. Auktion");
  });
});

describe("clientAuctionPlatformLabel", () => {
  it("masks US auction vendor names", () => {
    expect(clientAuctionPlatformLabel("Copart", "lv")).toBe("Izsole (ASV)");
    expect(clientAuctionPlatformLabel("IAAI", "en")).toBe("Auction (USA)");
  });

  it("leaves other platforms unchanged", () => {
    expect(clientAuctionPlatformLabel("BCA", "lv")).toBe("BCA");
  });
});

describe("auctionCardPlatformTitle", () => {
  it("appends localized auction word for non-US platforms", () => {
    expect(auctionCardPlatformTitle("BCA", "lv")).toBe("BCA izsole");
    expect(auctionCardPlatformTitle("BCA", "en")).toBe("BCA auction");
  });

  it("uses US client label without duplicate suffix", () => {
    expect(auctionCardPlatformTitle("Copart", "de")).toBe("Auktion (USA)");
  });
});

describe("auctionCardText", () => {
  it("returns LV string when lang is lv or missing", () => {
    expect(auctionCardText("Krāsa", undefined)).toBe("Krāsa");
    expect(auctionCardText("Krāsa", "lv")).toBe("Krāsa");
  });
});

describe("auctionCardCount", () => {
  it("pluralizes photo count in English", () => {
    expect(auctionCardCount(1, "bilde", "en")).toBe("1 photo");
    expect(auctionCardCount(3, "bilde", "en")).toBe("3 photos");
  });

  it("pluralizes damage count in Latvian", () => {
    expect(auctionCardCount(1, "bojājums", "lv")).toBe("1 bojājums");
    expect(auctionCardCount(5, "bojājums", "lv")).toBe("5 bojājumi");
  });
});

describe("translateAuctionValueParts", () => {
  it("translates known gearbox phrases and gear counts", () => {
    expect(translateAuctionValueParts("Automātiskā, 7 pārnesumi", "en")).toContain("Automatic");
    expect(translateAuctionValueParts("Automātiskā, 7 pārnesumi", "en")).toContain("7 gears");
  });

  it("leaves unknown fragments as-is", () => {
    expect(translateAuctionValueParts("Speciāls aprīkojums", "en")).toBe("Speciāls aprīkojums");
  });
});