import { describe, expect, it } from "vitest";
import { LISTING_PEEK_Q_MAX, parseListingPeekSearchQuery, parseListingPeekTab } from "@/lib/listing-peek-page-query";

describe("parseListingPeekTab", () => {
  it("nezināma cilne -> pending", () => {
    expect(parseListingPeekTab("evil")).toBe("pending");
    expect(parseListingPeekTab("completed")).toBe("completed");
  });
});

describe("parseListingPeekSearchQuery", () => {
  it("apgriež garumu", () => {
    const long = "a".repeat(LISTING_PEEK_Q_MAX + 50);
    expect(parseListingPeekSearchQuery(long).length).toBe(LISTING_PEEK_Q_MAX);
  });
});