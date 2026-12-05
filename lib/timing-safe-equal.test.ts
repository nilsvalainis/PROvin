import { describe, expect, it } from "vitest";

import { timingSafeEqualUtf8 } from "@/lib/timing-safe-equal";

describe("timingSafeEqualUtf8", () => {
  it("pieņem vienādas virknes", () => {
    expect(timingSafeEqualUtf8("alpha-bravo-secret", "alpha-bravo-secret")).toBe(true);
  });

  it("noraida atšķirības", () => {
    expect(timingSafeEqualUtf8("alpha-bravo-secret", "alpha-bravo-secretx")).toBe(false);
    expect(timingSafeEqualUtf8("short", "much-longer-value")).toBe(false);
  });
});