import { describe, expect, it } from "vitest";
import { formatLvCount, lvPickNoun, lvPluralCategory, lvUsesSingularNoun } from "@/lib/lv-plural";

const CASES = [0, 1, 2, 11, 21, 101] as const;

describe("lvUsesSingularNoun", () => {
  it.each([
    [0, false],
    [1, true],
    [2, false],
    [11, false],
    [21, true],
    [101, true],
  ] as const)("n=%i → %s", (n, want) => {
    expect(lvUsesSingularNoun(n)).toBe(want);
    if (want) {
      expect(lvPluralCategory(n)).toBe("one");
    } else {
      expect(lvPluralCategory(n)).not.toBe("one");
    }
  });
});

describe("formatLvCount", () => {
  it.each(CASES)("diena formas n=%i", (n) => {
    const word = lvPickNoun(n, "diena", "dienas");
    expect(formatLvCount(n, "diena", "dienas")).toBe(`${n} ${word}`);
  });

  it.each(CASES)("pasūtījums formas n=%i", (n) => {
    const word = lvPickNoun(n, "pasūtījums", "pasūtījumi");
    expect(formatLvCount(n, "pasūtījums", "pasūtījumi")).toBe(`${n} ${word}`);
  });
});