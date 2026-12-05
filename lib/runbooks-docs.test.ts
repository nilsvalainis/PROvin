import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const REPO = join(import.meta.dirname, "..");
const RUNBOOKS_DIR = join(REPO, "docs", "runbooks");

const RUNBOOK_FILES = [
  "README.md",
  "stripe-webhook-fail.md",
  "csdd-down.md",
  "paid-source-cost-spike.md",
  "blob-storage-issues.md",
  "email-delivery-fail.md",
  "deploy-rollback.md",
] as const;

/** Repo-relative paths cited in backticks in runbooks (optional :line suffix). */
const PATH_IN_BACKTICK_RE =
  /`((?:lib|app|components|scripts|relay|docs|\.cursor)\/[a-zA-Z0-9_./-]+\.(?:ts|tsx|mjs|mdc|md|sh))(?::\d+(?:-\d+)?)?`/g;

const SECRET_PATTERNS: { name: string; re: RegExp }[] = [
  { name: "sk_live", re: /\bsk_live_[a-zA-Z0-9]+\b/ },
  { name: "sk_test", re: /\bsk_test_[a-zA-Z0-9]+\b/ },
  { name: "whsec", re: /\bwhsec_[a-zA-Z0-9]+\b/ },
  { name: "pk_live", re: /\bpk_live_[a-zA-Z0-9]+\b/ },
  { name: "stripe_refund_id", re: /\bre_[a-zA-Z0-9]{8,}\b/ },
  { name: "bearer_token", re: /Bearer\s+[a-zA-Z0-9._-]{12,}/ },
];

const FORBIDDEN_DASHES = ["\u2014", "\u2013"];

function readRunbook(name: string): string {
  return readFileSync(join(RUNBOOKS_DIR, name), "utf8");
}

function extractRepoPaths(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(PATH_IN_BACKTICK_RE)) {
    const p = m[1];
    if (p) out.add(p);
  }
  return [...out].sort();
}

describe("docs/runbooks", () => {
  it("visi indeksa faili eksistē", () => {
    for (const f of RUNBOOK_FILES) {
      expect(existsSync(join(RUNBOOKS_DIR, f)), f).toBe(true);
    }
  });

  it("minētie repo ceļi eksistē", () => {
    const missing: string[] = [];
    for (const f of RUNBOOK_FILES) {
      const text = readRunbook(f);
      for (const p of extractRepoPaths(text)) {
        if (!existsSync(join(REPO, p))) missing.push(`${f}: ${p}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("nav garo Unicode svītru", () => {
    for (const f of RUNBOOK_FILES) {
      const text = readRunbook(f);
      for (const d of FORBIDDEN_DASHES) {
        expect(text.includes(d), `${f} contains forbidden dash`).toBe(false);
      }
    }
  });

  it("nav noslēpumu līdzīgu vērtību", () => {
    for (const f of RUNBOOK_FILES) {
      const text = readRunbook(f);
      for (const { name, re } of SECRET_PATTERNS) {
        expect(re.test(text), `${f} matched ${name}`).toBe(false);
        re.lastIndex = 0;
      }
      // Atļauts tikai @example.com / @example.lv
      const emails = text.match(/@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [];
      for (const e of emails) {
        expect(e.includes("example."), `${f} real-looking email ${e}`).toBe(true);
      }
    }
  });
});