import { describe, expect, it } from "vitest";
import {
  hashIrissOfferLinkToken,
  irissOfferLinkHashesEqual,
  irissOfferLinkTokensEqual,
  newIrissOfferLinkToken,
} from "@/lib/iriss-offer-client-link-token";

describe("iriss offer client link tokens", () => {
  it("generates base64url tokens with expected length", () => {
    const t = newIrissOfferLinkToken();
    expect(t.length).toBe(24);
    expect(t).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("hashes tokens to 64 hex chars and compares hashes in constant time", () => {
    const token = "demo-token-for-unit-test-only";
    const hash = hashIrissOfferLinkToken(token);
    expect(hash).toHaveLength(64);
    expect(irissOfferLinkHashesEqual(hash, hash)).toBe(true);
    expect(irissOfferLinkHashesEqual(hash, hashIrissOfferLinkToken("other"))).toBe(false);
    expect(irissOfferLinkHashesEqual("abc", hash)).toBe(false);
  });

  it("compares raw tokens only when same non-empty length", () => {
    expect(irissOfferLinkTokensEqual("alpha", "alpha")).toBe(true);
    expect(irissOfferLinkTokensEqual("alpha", "beta")).toBe(false);
    expect(irissOfferLinkTokensEqual("", "x")).toBe(false);
    expect(irissOfferLinkTokensEqual("short", "longer")).toBe(false);
  });
});