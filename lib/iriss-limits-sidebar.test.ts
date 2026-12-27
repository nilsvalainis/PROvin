import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("IRISS limiti", () => {
  it("API un kartīte tikai adminam", () => {
    expect(readFileSync("app/api/admin/limits/route.ts", "utf8")).toContain('actor.kind !== "admin"');
    expect(readFileSync("components/admin/IrissLimitsSidebarCard.tsx", "utf8")).toContain("Tikai adminam");
  });
});
