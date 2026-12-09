import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  PRINT_AUDIT_ALL,
  PRINT_AUDIT_DEBTS,
  PRINT_KNOWN_DEBT_COUNT,
} from "@/lib/print-audit-debts";

const repo = process.cwd();

function readRepo(rel: string): string {
  return readFileSync(path.join(repo, rel), "utf8");
}

describe("drukas audits", () => {
  it("PRINT_KNOWN_DEBT_COUNT atbilst atvērtajiem parādiem", () => {
    expect(PRINT_AUDIT_ALL.length).toBe(20);
    expect(PRINT_AUDIT_DEBTS.length).toBe(PRINT_KNOWN_DEBT_COUNT);
    expect(PRINT_KNOWN_DEBT_COUNT).toBe(10);
    expect(PRINT_AUDIT_DEBTS.every((d) => d.status === "open")).toBe(true);
    expect(PRINT_AUDIT_DEBTS.every((d) => d.decision === "Claude/Nils")).toBe(true);
  });

  it("docs/audits/print.md satur katru PRINT-ID", () => {
    const md = readRepo("docs/audits/print.md");
    for (const { id } of PRINT_AUDIT_ALL) {
      expect(md, `trūkst ${id} docs/audits/print.md`).toContain(`### ${id}`);
    }
  });

  it("2. solis: publiskā @media print overflow un peldošā UI", () => {
    const css = readRepo("app/globals.css");
    const block = css.slice(css.indexOf("@media print"));
    expect(block).toMatch(/overflow:\s*visible !important/);
    expect(block).toContain(".cookie-consent-panel");
    expect(block).toContain(".provin-order-bar");
    expect(block).toContain(".provin-whatsapp-fab2");
  });

  it("2. solis: admin-print.css slēpj fixed/sticky chrome", () => {
    const css = readRepo("app/admin/admin-print.css");
    expect(css).toMatch(/@media print/);
    expect(css).toContain("[data-admin-bg-jobs]");
    expect(css).toContain('[aria-label="Galvenā izvēlne"]');
    expect(css).toContain(".admin-m-tabbar-dock");
    expect(css).toContain('[aria-label="Soli pa solim"]');
    expect(css).toContain("[data-order-pdf-bar]");
    expect(css).toMatch(/overflow:\s*visible !important/);
  });

  it("2. solis: IRISS PD @media print slēpj preview un fixed joslas", () => {
    const css = readRepo("components/iriss-piedavajumi/piedavajumi.css");
    const prints = css.split("@media print").slice(1).join("\n");
    expect(prints).toContain(".pdv .pd-preview-bar");
    expect(prints).toContain(".pdv .pd-fab");
    expect(prints).toContain(".pdv .pd-bottom");
  });

  it("2. solis: rēķina HTML thead drukā", () => {
    const src = readRepo("lib/generate-invoice-html.ts");
    expect(src).toMatch(/@media print\{[\s\S]*thead\{display:table-header-group/);
  });

  for (const debt of PRINT_AUDIT_DEBTS) {
    it.todo(`${debt.id}: ${debt.scenario} (lēmums Claude/Nils)`);
  }
});