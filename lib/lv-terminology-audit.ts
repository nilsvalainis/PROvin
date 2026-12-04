import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/** Pasta saknes terminoloģijas skenēšanai (bez PDF un testu failiem). */
export const LV_TERM_SCAN_ROOTS = ["messages", "components", "app"] as const;

/** E-pastu šabloni un kopijas teksti. */
export const LV_TERM_EMAIL_ROOTS = ["lib/messages", "lib/email"] as const;

const REPO_ROOT = join(import.meta.dirname, "..");

const UNICODE_DASH = /[—–]/;

/** Ceļa segmenti, ko izlaist (PDF kods un testi). */
const SKIP_PATH_RE = /(^|\/)(.*\.test\.(ts|tsx)|.*\.integration\.test\.(ts|tsx)|.*pdf.*)/i;

export type LvTermFindingKind = "unicode_dash" | "forbidden_term";

export type LvTermFinding = {
  kind: LvTermFindingKind;
  ruleId: string;
  file: string;
  line: number;
  excerpt: string;
};

export type ForbiddenTermRule = {
  id: string;
  label: string;
  pattern: RegExp;
  /** Tikai šie ceļi (repo relatīvi, prefiksi). */
  pathPrefixes: readonly string[];
};

/**
 * Aizliegtie termini jaunā LV UI (zināmais parāds jau baseline).
 * Produkta saīsinājumi B2B (partner.json) un koda identifikatori nav šeit.
 */
export const LV_TERM_FORBIDDEN_RULES: readonly ForbiddenTermRule[] = [
  {
    id: "en_dealer_data",
    label: "angļu «dealer data» LV tekstos",
    pattern: /\bdealer data\b/i,
    pathPrefixes: ["messages/lv"],
  },
  {
    id: "en_official_dealer",
    label: "angļu «Official dealer» LV tekstos",
    pattern: /\bOfficial dealer\b/i,
    pathPrefixes: ["messages/lv", "components", "app"],
  },
] as const;

function shouldSkipPath(rel: string): boolean {
  if (SKIP_PATH_RE.test(rel)) return true;
  if (rel.includes("node_modules")) return true;
  return false;
}

function isScannableFile(rel: string): boolean {
  return /\.(json|tsx?|jsx?)$/.test(rel);
}

function walkDir(absDir: string, relPrefix: string, out: string[]): void {
  for (const name of readdirSync(absDir)) {
    const rel = relPrefix ? `${relPrefix}/${name}` : name;
    const abs = join(absDir, name);
    if (shouldSkipPath(rel)) continue;
    const st = statSync(abs);
    if (st.isDirectory()) walkDir(abs, rel, out);
    else if (isScannableFile(rel)) out.push(rel);
  }
}

export function listLvTerminologyScanFiles(roots: readonly string[] = [...LV_TERM_SCAN_ROOTS, ...LV_TERM_EMAIL_ROOTS]): string[] {
  const files: string[] = [];
  for (const root of roots) {
    const abs = join(REPO_ROOT, root);
    try {
      walkDir(abs, root.replace(/\\/g, "/"), files);
    } catch {
      /* mapa var neeksistēt CI */
    }
  }
  return files.sort();
}

/** Vai rinda ir komentārs (ne klienta teksts). */
export function isLikelySourceCommentLine(line: string): boolean {
  const t = line.trimStart();
  if (t.startsWith("//")) return true;
  if (t.startsWith("/*") || t.startsWith("*/")) return true;
  if (t.startsWith("*") && !t.startsWith("*.")) return true;
  if (/\{\s*\/\*/.test(line)) return true;
  return false;
}

/** Garā svītra ārpus komentāriem (TS/TSX saturs). */
export function lineHasUnicodeDashDebt(line: string): boolean {
  if (!UNICODE_DASH.test(line)) return false;
  return !isLikelySourceCommentLine(line);
}

function scanFileForUnicodeDash(rel: string, text: string): LvTermFinding[] {
  const findings: LvTermFinding[] = [];
  const lines = text.split(/\r?\n/);
  const isJson = rel.endsWith(".json");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const hit = isJson ? UNICODE_DASH.test(line) : lineHasUnicodeDashDebt(line);
    if (!hit) continue;
    findings.push({
      kind: "unicode_dash",
      ruleId: "unicode_dash",
      file: rel,
      line: i + 1,
      excerpt: line.trim().slice(0, 160),
    });
  }
  return findings;
}

function scanFileForForbidden(rel: string, text: string): LvTermFinding[] {
  const findings: LvTermFinding[] = [];
  const rules = LV_TERM_FORBIDDEN_RULES.filter((r) => r.pathPrefixes.some((p) => rel.startsWith(p)));
  if (rules.length === 0) return findings;
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (!rel.endsWith(".json") && isLikelySourceCommentLine(line)) continue;
    for (const rule of rules) {
      if (rule.pattern.test(line)) {
        findings.push({
          kind: "forbidden_term",
          ruleId: rule.id,
          file: rel,
          line: i + 1,
          excerpt: line.trim().slice(0, 160),
        });
      }
    }
  }
  return findings;
}

export function scanLvTerminologyDebt(files?: string[]): LvTermFinding[] {
  const paths = files ?? listLvTerminologyScanFiles();
  const all: LvTermFinding[] = [];
  for (const rel of paths) {
    const abs = join(REPO_ROOT, rel);
    let text: string;
    try {
      text = readFileSync(abs, "utf8");
    } catch {
      continue;
    }
    all.push(...scanFileForUnicodeDash(rel, text));
    all.push(...scanFileForForbidden(rel, text));
  }
  return all;
}

export function findingKey(f: LvTermFinding): string {
  return `${f.kind}:${f.ruleId}:${f.file}:${f.line}`;
}

/** Automātiski konstatētais parāds (garās svītras / aizliegtie termini skenējumā). */
export const LV_TERMS_KNOWN_DEBT_COUNT = 15;

export const LV_TERMS_BASELINE_KEYS: readonly string[] = [
  "unicode_dash:unicode_dash:app/api/admin/audit-deadline-complete/route.ts:52",
  "unicode_dash:unicode_dash:app/api/admin/audit-result-color/route.ts:54",
  "unicode_dash:unicode_dash:app/api/admin/copilot/route.ts:192",
  "unicode_dash:unicode_dash:app/api/admin/copilot/route.ts:195",
  "unicode_dash:unicode_dash:app/api/admin/copilot/route.ts:199",
  "unicode_dash:unicode_dash:app/api/admin/copilot/route.ts:207",
  "unicode_dash:unicode_dash:app/api/admin/copilot/route.ts:424",
  "unicode_dash:unicode_dash:app/api/admin/copilot/route.ts:570",
  "unicode_dash:unicode_dash:app/api/admin/copilot/route.ts:708",
  "unicode_dash:unicode_dash:app/api/admin/notify-blob-upload/route.ts:45",
  "unicode_dash:unicode_dash:app/api/admin/reports/ai-extract/route.ts:181",
  "unicode_dash:unicode_dash:app/api/admin/reports/ai-extract/route.ts:185",
  "unicode_dash:unicode_dash:app/api/admin/reports/ai-extract/route.ts:290",
  "unicode_dash:unicode_dash:app/api/listing-peek/route.ts:130",
  "unicode_dash:unicode_dash:app/dev/pro-order-rail-preview/page.tsx:26",
] as const;