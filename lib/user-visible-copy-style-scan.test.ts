import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  type CopyStyleAllowlistEntry,
  collectUserVisibleScanFiles,
  formatHitLine,
  groupHitsByFile,
  scanSourceString,
  scanUserVisibleCopy,
} from "@/lib/user-visible-copy-style-scan";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Pilnībā izņemti faili vai konkrētas rindas (sākumā tukšs). */
export const USER_VISIBLE_COPY_STYLE_ALLOWLIST: CopyStyleAllowlistEntry[] = [];

/**
 * Fiksēts parāda skaits: jaunām garo svītru vietām pārkāpumu skaits nedrīkst pieaugt.
 * Samazini tikai pēc apzināta copy labojuma PR.
 */
export const KNOWN_UNICODE_DASH_DEBT = 159;

const unicodeDashHits = scanUserVisibleCopy({
  repoRoot: REPO_ROOT,
  kinds: ["unicode_dash"],
  allowlist: USER_VISIBLE_COPY_STYLE_ALLOWLIST,
});

const asciiEllipsisHits = scanUserVisibleCopy({
  repoRoot: REPO_ROOT,
  kinds: ["ascii_ellipsis"],
  allowlist: USER_VISIBLE_COPY_STYLE_ALLOWLIST,
});

const unicodeEllipsisHits = scanUserVisibleCopy({
  repoRoot: REPO_ROOT,
  kinds: ["unicode_ellipsis"],
  allowlist: USER_VISIBLE_COPY_STYLE_ALLOWLIST,
});

const doubleSpaceHits = scanUserVisibleCopy({
  repoRoot: REPO_ROOT,
  kinds: ["double_space"],
  allowlist: USER_VISIBLE_COPY_STYLE_ALLOWLIST,
});

function topFilesByHits(hits: ReturnType<typeof scanUserVisibleCopy>, limit = 12): string {
  const rows = [...groupHitsByFile(hits).entries()]
    .map(([file, list]) => ({ file, n: list.length }))
    .sort((a, b) => b.n - a.n || a.file.localeCompare(b.file))
    .slice(0, limit);
  return rows.map((r) => `${r.file} (${r.n})`).join("\n");
}

describe("user-visible copy style scan (scanner)", () => {
  it("collects app, messages, components and public targets", () => {
    const files = collectUserVisibleScanFiles(REPO_ROOT);
    expect(files.some((f) => f.startsWith("messages/lv/"))).toBe(true);
    expect(files.some((f) => f.startsWith("app/"))).toBe(true);
    expect(files).not.toContain("docs/foo.md");
    expect(files.every((f) => !f.endsWith(".test.ts") && !f.endsWith(".test.tsx"))).toBe(true);
  });

  it("ignores comments and finds unicode dashes only in string literals", () => {
    const src = [
      "// komentārs ar — em dash",
      'const a = "redzams — teksts";',
      "const b = 'en – dash';",
    ].join("\n");
    const hits = scanSourceString("components/Example.tsx", src, ["unicode_dash"]);
    expect(hits.map((h) => `${h.line}:${h.col}`)).toEqual(["2:21", "3:16"]);
  });
});

describe("garās svītras lietotāja tekstos (U+2013, U+2014)", () => {
  it("known debt: pārkāpumu skaits nedrīkst pieaugt", () => {
    const sample = unicodeDashHits.slice(0, 8).map(formatHitLine).join("\n");
    expect(
      unicodeDashHits.length,
      [
        `Known debt: ${KNOWN_UNICODE_DASH_DEBT}, tagad: ${unicodeDashHits.length}.`,
        "Jauns pārkāpums = CI kļūda. Formāts fails:rinda:kols.",
        sample,
        topFilesByHits(unicodeDashHits),
      ].join("\n"),
    ).toBe(KNOWN_UNICODE_DASH_DEBT);
  });

  for (const [file, hits] of groupHitsByFile(unicodeDashHits)) {
    const lines = [...new Set(hits.map((h) => h.line))].sort((a, b) => a - b);
    it.todo(`P2: garās svītras ${file} (${hits.length} sitieni, rindas: ${lines.join(", ")})`);
  }
});

describe("informatīvi: ... vs … (P2 todo, bez CI griestiem)", () => {
  it("ascii '...' lietotāja tekstos (informācija)", () => {
    expect(asciiEllipsisHits.length).toBeGreaterThan(0);
  });

  for (const [file, hits] of groupHitsByFile(asciiEllipsisHits)) {
    it.todo(`P2: ascii ... ${file} (${hits.length} sitieni)`);
  }

  it("unicode '…' lietotāja tekstos (informācija)", () => {
    expect(unicodeEllipsisHits.length).toBeGreaterThan(0);
  });

  for (const [file, hits] of groupHitsByFile(unicodeEllipsisHits)) {
    it.todo(`P2: unicode … ${file} (${hits.length} sitieni)`);
  }
});

describe("informatīvi: dubultās atstarpes (P2 todo, bez CI griestiem)", () => {
  for (const [file, hits] of groupHitsByFile(doubleSpaceHits)) {
    const lines = [...new Set(hits.map((h) => h.line))].sort((a, b) => a - b);
    it.todo(`P2: dubultā atstarpe ${file} (${hits.length} sitieni, rindas: ${lines.join(", ")})`);
  }
});