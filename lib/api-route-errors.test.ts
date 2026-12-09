import { describe, expect, it } from "vitest";
import {
  allowlistedThrownCode,
  isLikelyJsonParseError,
  routeErrorMessage,
} from "@/lib/api-route-errors";

describe("api-route-errors", () => {
  it("routeErrorMessage", () => {
    expect(routeErrorMessage(new Error("x"))).toBe("x");
    expect(routeErrorMessage("y")).toBe("y");
  });

  it("isLikelyJsonParseError", () => {
    expect(isLikelyJsonParseError(new SyntaxError("Unexpected token"))).toBe(true);
    expect(isLikelyJsonParseError(new Error("Unexpected end of JSON input"))).toBe(true);
    expect(isLikelyJsonParseError(new Error("generation_failed"))).toBe(false);
  });

  it("allowlistedThrownCode", () => {
    const allowed = ["order_not_found", "save_failed"] as const;
    expect(allowlistedThrownCode("order_not_found", allowed, "save_failed")).toBe("order_not_found");
    expect(allowlistedThrownCode("relation \"orders\" does not exist", allowed, "save_failed")).toBe("save_failed");
  });
});