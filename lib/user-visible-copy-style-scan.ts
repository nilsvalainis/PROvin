import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/** En dash U+2013, em dash U+2014 (Nila noteikums: tikai ASCII `-`). */
export const UNICODE_LONG_DASH_RE = /[\u2013\u2014]/;
const ELLIPSIS_ASCII_RE = /\.\.\./;
const ELLIPSIS_UNICODE_RE = /\u2026/;
/** Divas atstarpes starp drukājamiem simboliem (ne ievilkums jaunā rindā). */
const DOUBLE_SPACE_IN_STRING_RE = /(?<=[^\s]) {2,}(?=[^\s])/;

export type CopyStyleIssueKind = "unicode_dash" | "ascii_ellipsis" | "unicode_ellipsis" | "double_space";

export type CopyStyleHit = {
  file: string;
  line: number;
  col: number;
  kind: CopyStyleIssueKind;
  /** Īss konteksts diagnostikai. */
  excerpt: string;
};

export type CopyStyleAllowlistEntry = {
  /** Repo-root relatīvs ceļš ar `/`. */
  file: string;
  /** Ja norādīts, tikai šīs rindas netiek skaitītas par parādu. */
  lines?: number[];
};

function normalizeRel(path: string): string {
  return path.replace(/\\/g, "/");
}

function walkFiles(root: string, opts: { extensions: string[]; skipDirNames: Set<string> }): string[] {
  const out: string[] = [];
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop()!;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (opts.skipDirNames.has(entry.name)) continue;
        stack.push(full);
        continue;
      }
      if (!opts.extensions.some((ext) => entry.name.endsWith(ext))) continue;
      out.push(full);
    }
  }
  return out;
}

/** PDF ģeneratora / izkārtojuma kods — nav šī skenera mērķis (tekstu labojumi citur). */
export function isPdfGeneratorPath(rel: string): boolean {
  const p = normalizeRel(rel);
  if (p.startsWith("lib/pdf-")) return true;
  if (p.startsWith("lib/kfzgutachten/pdf-")) return true;
  if (
    /^(lib\/client-report-html\.ts|lib\/client-report-print|lib\/generate-invoice-html\.ts|lib\/invoice-html\.ts|lib\/invoice-pdf\.ts|lib\/carvertical-report-html\.ts|lib\/select-consultation-report-html\.ts)$/.test(
      p,
    )
  ) {
    return true;
  }
  if (/-invoice-pdf\.ts$/.test(p) || /-offer-pdf\.ts$/.test(p)) return true;
  if (p === "lib/pkd-commission-invoice-pdf.ts" || p === "lib/iriss-logistics-transport-invoice-pdf.ts") return true;
  return false;
}

function isExcludedScanPath(rel: string): boolean {
  const p = normalizeRel(rel);
  if (p.startsWith("docs/")) return true;
  if (p.startsWith("node_modules/")) return true;
  if (p === "package-lock.json" || p === "CHANGELOG.md" || p.startsWith("CHANGELOG")) return true;
  if (/\.test\.(ts|tsx)$/.test(p)) return true;
  if (p.startsWith("public/vendor/")) return true;
  if (isPdfGeneratorPath(p)) return true;
  return false;
}

function isIncludedScanPath(rel: string): boolean {
  const p = normalizeRel(rel);
  if (isExcludedScanPath(p)) return false;

  if (p.startsWith("messages/") && p.endsWith(".json")) return true;

  if (p.startsWith("app/") && (p.endsWith(".tsx") || p.endsWith(".ts"))) return true;

  if (p.startsWith("components/") && (p.endsWith(".tsx") || p.endsWith(".ts"))) return true;

  if (p.startsWith("public/") && (p.endsWith(".json") || p.endsWith(".txt"))) return true;

  if (p.includes("/email/") || /email/i.test(p.split("/").pop() ?? "")) {
    if (p.endsWith(".ts") || p.endsWith(".tsx") || p.endsWith(".html") || p.endsWith(".mjml")) return true;
  }

  if (p.startsWith("lib/seo") || p.includes("json-ld")) return true;

  if (
    p.startsWith("lib/") &&
    (p.endsWith(".ts") || p.endsWith(".tsx")) &&
    (/offer|invoice|seo|json-ld|notify|copy|template/i.test(p) || p === "lib/provin-style-canon.ts")
  ) {
    return true;
  }

  return false;
}

function excerptAround(src: string, index: number, radius = 24): string {
  const start = Math.max(0, index - radius);
  const end = Math.min(src.length, index + radius);
  return src.slice(start, end).replace(/\s+/g, " ").trim();
}

type StringScanCb = (payload: { line: number; col: number; text: string; rawIndex: number }) => void;

/** Apstrādā string/template literālus un JSX tekstu mezglus; komentārus izlaiž. */
function scanTsxUserStrings(src: string, onSegment: StringScanCb, opts: { jsxText: boolean }): void {
  let i = 0;
  const n = src.length;
  let state: "code" | "s" | "d" | "t" | "jsx" = "code";
  let tmplExprDepth = 0;
  let line = 1;
  let col = 1;
  let segStart = 0;
  let segLine = 1;
  let segCol = 1;

  const bump = () => {
    if (src[i] === "\n") {
      line += 1;
      col = 1;
    } else {
      col += 1;
    }
    i += 1;
  };

  const peek = (k = 0) => (i + k < n ? src[i + k] : "");

  const flushSegment = (end: number) => {
    if (end <= segStart) return;
    const text = src.slice(segStart, end);
    if (text.length) onSegment({ line: segLine, col: segCol, text, rawIndex: segStart });
  };

  const beginSegment = () => {
    segStart = i;
    segLine = line;
    segCol = col;
  };

  while (i < n) {
    const c = src[i];
    const nxt = peek(1);

    if (state === "code") {
      if (c === "/" && nxt === "/") {
        while (i < n && src[i] !== "\n") bump();
        continue;
      }
      if (c === "/" && nxt === "*") {
        i += 2;
        col += 2;
        while (i < n && !(src[i] === "*" && peek(1) === "/")) bump();
        if (i < n) {
          bump();
          bump();
        }
        continue;
      }
      if (opts.jsxText && c === ">") {
        beginSegment();
        bump();
        state = "jsx";
        continue;
      }
      if (c === "'") {
        beginSegment();
        bump();
        state = "s";
        continue;
      }
      if (c === '"') {
        beginSegment();
        bump();
        state = "d";
        continue;
      }
      if (c === "`") {
        beginSegment();
        bump();
        state = "t";
        continue;
      }
      if (tmplExprDepth) {
        if (c === "{") tmplExprDepth += 1;
        else if (c === "}") {
          tmplExprDepth -= 1;
          if (tmplExprDepth === 0) state = "t";
        }
        bump();
        continue;
      }
      bump();
      continue;
    }

    if (state === "jsx") {
      if (c === "<" || c === "{") {
        flushSegment(i);
        state = "code";
        if (c === "{") {
          tmplExprDepth = 1;
          bump();
        }
        continue;
      }
      bump();
      continue;
    }

    if (c === "\\" && i + 1 < n) {
      bump();
      bump();
      continue;
    }
    if (state === "t" && c === "$" && nxt === "{") {
      flushSegment(i);
      bump();
      bump();
      state = "code";
      tmplExprDepth = 1;
      continue;
    }
    if ((state === "s" && c === "'") || (state === "d" && c === '"') || (state === "t" && c === "`")) {
      flushSegment(i);
      state = "code";
      bump();
      continue;
    }
    bump();
  }

  if (state === "jsx") flushSegment(i);
}

function scanTextSegment(
  file: string,
  segment: { line: number; col: number; text: string },
  kinds: Set<CopyStyleIssueKind>,
): CopyStyleHit[] {
  const hits: CopyStyleHit[] = [];
  const { text, line, col } = segment;

  if (kinds.has("unicode_dash")) {
    for (const match of text.matchAll(/[\u2013\u2014]/g)) {
      const idx = match.index ?? 0;
      hits.push({
        file,
        line,
        col: col + idx + 1,
        kind: "unicode_dash",
        excerpt: excerptAround(text, idx),
      });
    }
  }
  if (kinds.has("ascii_ellipsis") && ELLIPSIS_ASCII_RE.test(text)) {
    const idx = text.search(ELLIPSIS_ASCII_RE);
    hits.push({
      file,
      line,
      col: col + idx + 1,
      kind: "ascii_ellipsis",
      excerpt: excerptAround(text, idx),
    });
  }
  if (kinds.has("unicode_ellipsis") && ELLIPSIS_UNICODE_RE.test(text)) {
    const idx = text.search(ELLIPSIS_UNICODE_RE);
    hits.push({
      file,
      line,
      col: col + idx + 1,
      kind: "unicode_ellipsis",
      excerpt: excerptAround(text, idx),
    });
  }
  if (kinds.has("double_space") && DOUBLE_SPACE_IN_STRING_RE.test(text)) {
    const idx = text.search(DOUBLE_SPACE_IN_STRING_RE);
    hits.push({
      file,
      line,
      col: col + idx + 1,
      kind: "double_space",
      excerpt: excerptAround(text, idx),
    });
  }
  return hits;
}

function scanJsonLinesSimple(file: string, src: string, kinds: Set<CopyStyleIssueKind>): CopyStyleHit[] {
  const hits: CopyStyleHit[] = [];
  const lines = src.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const lineNo = i + 1;
    if (kinds.has("unicode_dash")) {
      for (const match of line.matchAll(/[\u2013\u2014]/g)) {
        const idx = match.index ?? 0;
        hits.push({
          file,
          line: lineNo,
          col: idx + 1,
          kind: "unicode_dash",
          excerpt: excerptAround(line, idx),
        });
      }
    }
    if (kinds.has("ascii_ellipsis") && ELLIPSIS_ASCII_RE.test(line)) {
      const idx = line.search(ELLIPSIS_ASCII_RE);
      hits.push({ file, line: lineNo, col: idx + 1, kind: "ascii_ellipsis", excerpt: excerptAround(line, idx) });
    }
    if (kinds.has("unicode_ellipsis") && ELLIPSIS_UNICODE_RE.test(line)) {
      const idx = line.search(ELLIPSIS_UNICODE_RE);
      hits.push({ file, line: lineNo, col: idx + 1, kind: "unicode_ellipsis", excerpt: excerptAround(line, idx) });
    }
    if (kinds.has("double_space") && DOUBLE_SPACE_IN_STRING_RE.test(line)) {
      const idx = line.search(DOUBLE_SPACE_IN_STRING_RE);
      hits.push({ file, line: lineNo, col: idx + 1, kind: "double_space", excerpt: excerptAround(line, idx) });
    }
  }
  return hits;
}

function applyAllowlist(hits: CopyStyleHit[], allowlist: CopyStyleAllowlistEntry[]): CopyStyleHit[] {
  if (!allowlist.length) return hits;
  return hits.filter((hit) => {
    const rule = allowlist.find((e) => e.file === hit.file);
    if (!rule) return true;
    if (!rule.lines?.length) return false;
    return !rule.lines.includes(hit.line);
  });
}

export function collectUserVisibleScanFiles(repoRoot: string): string[] {
  const skipDirNames = new Set(["node_modules", ".git", ".next", "dist", "coverage"]);
  const roots = [
    join(repoRoot, "messages"),
    join(repoRoot, "app"),
    join(repoRoot, "components"),
    join(repoRoot, "lib"),
    join(repoRoot, "public"),
  ].filter((p) => {
    try {
      return statSync(p).isDirectory();
    } catch {
      return false;
    }
  });

  const files = new Set<string>();
  for (const root of roots) {
    const exts =
      root.endsWith("messages") || root.endsWith("public")
        ? [".json", ".txt", ".tsx", ".ts", ".html", ".mjml"]
        : [".tsx", ".ts", ".html", ".mjml", ".json", ".txt"];
    for (const abs of walkFiles(root, { extensions: exts, skipDirNames })) {
      const rel = normalizeRel(relative(repoRoot, abs));
      if (isIncludedScanPath(rel)) files.add(rel);
    }
  }
  return [...files].sort();
}

export type ScanUserVisibleCopyOptions = {
  repoRoot: string;
  kinds?: CopyStyleIssueKind[];
  allowlist?: CopyStyleAllowlistEntry[];
};

/** Vienam avota virknei (unit testiem un rīkiem). */
export function scanSourceString(
  file: string,
  src: string,
  kinds: CopyStyleIssueKind[] = ["unicode_dash"],
): CopyStyleHit[] {
  const kindSet = new Set(kinds);
  if (file.endsWith(".json") || file.endsWith(".txt")) {
    return scanJsonLinesSimple(file, src, kindSet);
  }
  const hits: CopyStyleHit[] = [];
  const jsxText = file.endsWith(".tsx") || file.endsWith(".jsx");
  scanTsxUserStrings(
    src,
    (segment) => {
      hits.push(...scanTextSegment(file, segment, kindSet));
    },
    { jsxText },
  );
  return hits;
}

export function scanUserVisibleCopy(opts: ScanUserVisibleCopyOptions): CopyStyleHit[] {
  const kinds = new Set(opts.kinds ?? (["unicode_dash", "ascii_ellipsis", "unicode_ellipsis", "double_space"] as const));
  const allowlist = opts.allowlist ?? [];
  const hits: CopyStyleHit[] = [];

  const kindList = [...kinds];
  for (const rel of collectUserVisibleScanFiles(opts.repoRoot)) {
    const abs = join(opts.repoRoot, rel);
    let src: string;
    try {
      src = readFileSync(abs, "utf8");
    } catch {
      continue;
    }
    hits.push(...scanSourceString(rel, src, kindList));
  }

  return applyAllowlist(hits, allowlist);
}

export function groupHitsByFile(hits: CopyStyleHit[]): Map<string, CopyStyleHit[]> {
  const map = new Map<string, CopyStyleHit[]>();
  for (const hit of hits) {
    const list = map.get(hit.file) ?? [];
    list.push(hit);
    map.set(hit.file, list);
  }
  return map;
}

export function formatHitLine(hit: CopyStyleHit): string {
  return `${hit.file}:${hit.line}:${hit.col}`;
}