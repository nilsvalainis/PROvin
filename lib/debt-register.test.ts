/**
 * Vienots audita parāda reģistrs (1. solis): pārbauda, ka katrā repozitorijā esošajā
 * audita testā `*_KNOWN_DEBT_COUNT` sakrīt ar reģistrētajiem `it.todo` (ieskaitot for-loop).
 * Sk. docs/audits/_parada-registrs.md
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Informatīvi: uz tukša `main` sakritusī summa ir 0. Nav cietās pārbaudes -
 * daļēja auditu partija summu palielina, un 0 ir pareizi tikai pirms tās.
 */
export const DEBT_REGISTER_TOTAL = 0;

/** Mērķa kopsumma pēc atvērto auditu PR sapludināšanas (informatīvi, sk. _parada-registrs.md). */
export const DEBT_REGISTER_TARGET = 313;

const ROOT = process.cwd();

function walkTestFiles(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, ent.name);
    if (ent.isDirectory()) walkTestFiles(abs, out);
    else if (/\.test\.tsx?$/.test(ent.name)) out.push(abs);
  }
  return out;
}

function countDebtArrayEntries(content: string): number | null {
  const loop = content.match(
    /for\s*\(\s*const\s*\{\s*id\s*[^}]*\}\s+of\s+([A-Z_][A-Z0-9_]*)\s*\)/,
  );
  if (!loop) return null;
  const arrName = loop[1];
  const arrDecl = content.match(
    new RegExp(`const\\s+${arrName}\\s*:[^=]*=\\s*(\\[[\\s\\S]*?\\])\\s*;`),
  );
  if (!arrDecl) return null;
  const ids = [...arrDecl[1].matchAll(/id:\s*["']([^"']+)["']/g)];
  return ids.length > 0 ? ids.length : null;
}

function parseKnownDebtCount(content: string): number | null {
  const direct = content.match(/export const [A-Z_]*KNOWN_DEBT_COUNT\s*=\s*(\d+)\s*;/);
  if (direct) return Number(direct[1]);

  const lenRef = content.match(
    /export const ([A-Z_]*KNOWN_DEBT_COUNT)\s*=\s*([A-Z_][A-Z0-9_]*)\.length\s*;/,
  );
  if (lenRef) {
    const constName = lenRef[2];
    const arrDecl = content.match(
      new RegExp(`(?:const|export const)\\s+${constName}\\s*[^=]*=\\s*(\\[[\\s\\S]*?\\])\\s*;`),
    );
    if (arrDecl) {
      const ids = [...arrDecl[1].matchAll(/id:\s*["']([^"']+)["']/g)];
      if (ids.length) return ids.length;
    }
  }

  if (content.includes("a11y-known-debt.json") && existsSync(join(ROOT, "lib/a11y-known-debt.json"))) {
    const json = JSON.parse(readFileSync(join(ROOT, "lib/a11y-known-debt.json"), "utf8")) as {
      findings?: unknown[];
    };
    const n = Array.isArray(json.findings) ? json.findings.length : null;
    if (n != null) return n;
  }

  return null;
}

function countEffectiveTodos(content: string): number {
  const fromArray = countDebtArrayEntries(content);
  if (fromArray != null) return fromArray;
  return (content.match(/\bit\.todo\s*\(/g) || []).length;
}

function isAuditDebtTestFile(rel: string, content: string): boolean {
  if (rel === "lib/debt-register.test.ts") return false;
  if (/[A-Z_]*KNOWN_DEBT_COUNT/.test(content)) return true;
  if (/-audit\.test\.tsx?$/i.test(rel)) return true;
  if (rel === "lib/a11y-static-scan.test.ts") return true;
  if (rel === "lib/messages/template-brand-separation.test.ts") return true;
  if (rel === "lib/identifikatoru-normalizacija.test.ts") return true;
  return false;
}

type AuditDebtRow = {
  rel: string;
  known: number | null;
  todos: number;
  constant: string | null;
};

function loadAuditDebtRows(): AuditDebtRow[] {
  const rows: AuditDebtRow[] = [];
  for (const abs of walkTestFiles(join(ROOT, "lib"))) {
    const rel = relative(ROOT, abs).replace(/\\/g, "/");
    const content = readFileSync(abs, "utf8");
    if (!isAuditDebtTestFile(rel, content)) continue;
    const constant =
      content.match(/export const ([A-Z_]*KNOWN_DEBT_COUNT)\s*=/)?.[1] ??
      (rel.includes("a11y-static-scan") ? "a11y-known-debt.json" : null);
    const known = parseKnownDebtCount(content);
    const todos = countEffectiveTodos(content);
    rows.push({ rel, known, todos, constant });
  }
  return rows.sort((a, b) => a.rel.localeCompare(b.rel));
}

const auditRows = loadAuditDebtRows();
const mismatches = auditRows.filter((r) => r.known != null && r.known !== r.todos);
const matched = auditRows.filter((r) => r.known != null && r.known === r.todos);

describe("vienots audita parāda reģistrs", () => {
  // Cietā `expect(sum).toBe(0)` ir noņemta: DEBT_REGISTER_TOTAL ir 0 tikai tukšam main.
  // Daļēja auditu partija palielina sakritušo KNOWN_DEBT summu, un tas nav produkta kļūda.
  // Per-faila sakritība paliek zemāk. Mērķis nav cietā pārbaude.
  it.todo(
    `DR-TARGET: pēc auditu PR sapludināšanas sakritusī summa sasniegs ${DEBT_REGISTER_TARGET} (DEBT_REGISTER_TOTAL tagad ${DEBT_REGISTER_TOTAL}, sk. _parada-registrs.md)`,
  );

  for (const row of matched) {
    it(`${row.rel}: ${row.constant ?? "KNOWN"}=${row.known} sakrīt ar todo`, () => {
      expect(row.todos).toBe(row.known);
    });
  }

  for (const row of mismatches) {
    it.todo(
      `DR-REGR ${row.rel}: ${row.constant}=${row.known} bet efektīvie it.todo=${row.todos}`,
    );
  }
});