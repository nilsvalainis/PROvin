import { describe, expect, it } from "vitest";
import knownDebt from "@/lib/a11y-known-debt.json";
import {
  A11Y_SCAN_RULES,
  a11yFindingKey,
  groupFindingsByRule,
  isExcludedFromA11yScan,
  listA11yScanFiles,
  scanAllA11y,
} from "@/lib/a11y-static-scan";

const ROOT = process.cwd();

describe("a11y statiskais skeneris", () => {
  it("neskenē PDF UI un *.test failus", () => {
    expect(isExcludedFromA11yScan("app/admin/iriss/piedavajumi/x/pdf/page.tsx")).toBe(true);
    expect(isExcludedFromA11yScan("components/admin/AdminCsddPdfUpload.tsx")).toBe(true);
    expect(isExcludedFromA11yScan("components/Foo.test.tsx")).toBe(true);
    expect(isExcludedFromA11yScan("components/Foo.tsx")).toBe(false);
    const files = listA11yScanFiles(ROOT);
    expect(files.some((f) => f.includes("/pdf/"))).toBe(false);
    expect(files.some((f) => /Pdf/.test(f))).toBe(false);
  });

  it("known-debt reģistrs: jauni vai pazuduši trūkumi met CI", () => {
    const live = scanAllA11y(ROOT);
    const liveKeys = live.map(a11yFindingKey);
    const knownKeys = knownDebt.findings.map((f) => f.key);
    const extra = liveKeys.filter((k) => !knownKeys.includes(k));
    const missing = knownKeys.filter((k) => !liveKeys.includes(k));
    expect(extra, `Jauni trūkumi:\n${extra.join("\n")}`).toEqual([]);
    expect(missing, `Noņemti bez reģistra atjaunināšanas:\n${missing.join("\n")}`).toEqual([]);
    expect(live.length).toBe(knownDebt.total);
    expect(groupFindingsByRule(live)).toEqual(knownDebt.byRule);
  });

  it("katrai kategorijai ir stabils skaits", () => {
    for (const rule of A11Y_SCAN_RULES) {
      expect(knownDebt.byRule[rule], rule).toBeTypeOf("number");
    }
  });
});

describe("a11y parāda trūkumus kā it.todo (nelabo produkciju)", () => {
  for (const item of knownDebt.findings) {
    it.todo(`${item.priority}: ${item.file}:${item.line} [${item.rule}] ${item.note}`);
  }
});