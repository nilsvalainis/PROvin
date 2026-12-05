import { readFileSync, globSync } from "node:fs";
import { describe, expect, it } from "vitest";

const LONG_DASH = /[\u2013\u2014]/;

/** PDF ģenerēšana / report render — skenēšanā izlaižam (kā uzdevumā). */
function isPdfOrReportExcluded(filePath: string): boolean {
  const f = filePath.replace(/\\/g, "/");
  if (f.startsWith("relay/")) return true;
  if (/userscript/i.test(f)) return true;
  if (/^lib\/pdf\//.test(f)) return true;
  if (/client-report-html|client-report-pdf|csdd-inspection-.*-html|generate-invoice-html/.test(f)) {
    return true;
  }
  if (/pkd-commission-invoice\/pdf/.test(f)) return true;
  return false;
}

function isCommentLine(line: string): boolean {
  const t = line.trim();
  return /^(\/\/|\/\*|\*|\{\/\*)/.test(t);
}

function stripTrailingLineComment(line: string): string {
  return line.replace(/\s\/\/.*$/, "");
}

function lineHasUserFacingLongDash(code: string): boolean {
  if (!LONG_DASH.test(code)) return false;
  return (
    /["'`][^"'`]*[\u2013\u2014]/.test(code) ||
    />[^<{]*[\u2013\u2014]/.test(code)
  );
}

function collectAdminScopeFiles(): string[] {
  const globs = [
    ...globSync("components/admin/**/*.{ts,tsx}"),
    ...globSync("components/iriss/**/*.{ts,tsx}"),
    ...globSync("lib/email/**/*.ts"),
    ...globSync("app/admin/**/*.{ts,tsx}"),
    ...globSync("app/api/**/*.{ts,tsx}"),
    "lib/admin-ai-client-errors.ts",
    "lib/admin-auth.ts",
    "lib/admin-gemini.ts",
    "lib/admin-ai-stream-client.ts",
    "lib/iriss-pasutijumi-store.ts",
    "lib/iriss-pavadzimes-match.ts",
  ];
  const unique = [...new Set(globs)];
  return unique.filter(
    (f) => !/\.test\.|fixture/i.test(f) && !isPdfOrReportExcluded(f),
  );
}

function scanLongDashInUserStrings(files: string[]): string[] {
  const hits: string[] = [];
  for (const f of files) {
    readFileSync(f, "utf8")
      .split("\n")
      .forEach((line, i) => {
        if (isCommentLine(line)) return;
        const code = stripTrailingLineComment(line);
        if (!lineHasUserFacingLongDash(code)) return;
        hits.push(`${f}:${i + 1}: ${code.trim().slice(0, 120)}`);
      });
  }
  return hits;
}

describe("admin / IRISS / e-pasts: bez garās domuzīmes virknēs", () => {
  it("nav en dash (–) vai em dash (—) lietotājam redzamās virknēs un JSX", () => {
    const hits = scanLongDashInUserStrings(collectAdminScopeFiles());
    expect(hits).toEqual([]);
  });
});