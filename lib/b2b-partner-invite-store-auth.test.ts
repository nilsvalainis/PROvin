import { describe, expect, it } from "vitest";

import { timingSafeEqualUtf8 } from "@/lib/timing-safe-equal";

const STORED = "inv_aabbccddaabbccddaabbccddaabbccdd";

describe("B2B invite token lookup (timing-safe)", () => {
  it("atrasta tikai precīza atbilstība", () => {
    const matches = (stored: string, presented: string) => timingSafeEqualUtf8(stored, presented.trim());
    expect(matches(STORED, STORED)).toBe(true);
    expect(matches(STORED, `${STORED}x`)).toBe(false);
    expect(matches(STORED, ` ${STORED} `)).toBe(true);
  });
});