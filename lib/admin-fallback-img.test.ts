import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function readRepo(rel: string): string {
  return readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
}

describe("AdminFallbackImg", () => {
  it("resets failed state when src changes and uses onceImgOnError", () => {
    const src = readRepo("components/admin/AdminFallbackImg.tsx");
    expect(src).toMatch(/useEffect\(\(\) => setFailed\(false\), \[src\]\)/);
    expect(src).toMatch(/onceImgOnError\(setFailed\)/);
    expect(src).toMatch(/if \(failed\) return/);
  });
});