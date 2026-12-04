import { describe, expect, it } from "vitest";
import {
  isSafeInternalReturnPath,
  loginUrlWithNext,
  resolveSafePrefixedReturnPath,
} from "@/lib/safe-internal-return-path";

describe("isSafeInternalReturnPath", () => {
  it("pieņem iekšēju ceļu", () => {
    expect(isSafeInternalReturnPath("/partneriem/konts")).toBe(true);
    expect(isSafeInternalReturnPath("/b2b-demo/pasutijumi")).toBe(true);
  });

  it("noraida protokolu un //", () => {
    expect(isSafeInternalReturnPath("//evil.example.com")).toBe(false);
    expect(isSafeInternalReturnPath("https://evil.example.com")).toBe(false);
    expect(isSafeInternalReturnPath("/https://evil.example.com")).toBe(false);
    expect(isSafeInternalReturnPath("partneriem")).toBe(false);
  });
});

describe("resolveSafePrefixedReturnPath", () => {
  const fallback = "/partneriem/konts";
  it("atgriež fallback, ja next nav drošs", () => {
    expect(resolveSafePrefixedReturnPath("//evil.example.com", "/partneriem", fallback)).toBe(fallback);
    expect(resolveSafePrefixedReturnPath("https://evil.example.com", "/partneriem", fallback)).toBe(fallback);
  });
});

describe("loginUrlWithNext", () => {
  it("iekodē drošu next", () => {
    expect(loginUrlWithNext("/partneriem", "/partneriem/konts")).toBe(
      "/partneriem?next=%2Fpartneriem%2Fkonts",
    );
    expect(loginUrlWithNext("/b2b-demo/login", "//evil.example.com")).toBe("/b2b-demo/login");
  });
});