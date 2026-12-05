/**
 * Statiska pieejamības pārbaude TSX/TS avotam (tikai testiem).
 * Neietver PDF UI un lib/client-report-html.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

export const A11Y_SCAN_RULES = [
  "img-missing-alt",
  "next-image-missing-alt",
  "button-missing-accessible-name",
  "field-missing-label",
  "clickable-noninteractive",
  "anchor-empty-href",
  "blank-target-noopener",
  "public-page-missing-h1",
  "public-page-multiple-h1",
  "locale-layout-lang",
] as const;

export type A11yRule = (typeof A11Y_SCAN_RULES)[number];

export type A11yPriority = "P1" | "P2";

export type A11yFinding = {
  file: string;
  line: number;
  rule: A11yRule;
  priority: A11yPriority;
  note: string;
};

export function a11yFindingKey(f: A11yFinding): string {
  return `${f.file}:${f.line}:${f.rule}`;
}

const SCAN_EXT = new Set([".tsx", ".ts"]);

/** PDF un klienta PDF atskaites kods netiek skenēts. */
export function isExcludedFromA11yScan(relPath: string): boolean {
  const p = relPath.replace(/\\/g, "/");
  if (p.includes("/pdf/") || p.includes("/pdf.")) return true;
  if (/\/[^/]*Pdf[^/]*\.tsx$/.test(p)) return true;
  if (/\/[^/]*-pdf[^/]*\.tsx$/i.test(p)) return true;
  if (p.endsWith(".test.tsx") || p.endsWith(".test.ts")) return true;
  return false;
}

export function a11yPriorityForFile(relPath: string): A11yPriority {
  const p = relPath.replace(/\\/g, "/");
  if (p.startsWith("app/admin/") || p.startsWith("components/admin/")) return "P2";
  if (p.startsWith("app/b2b-demo/") || p.startsWith("components/b2b-demo/")) return "P2";
  if (p.startsWith("app/dev/") || p.startsWith("components/dev/")) return "P2";
  if (p.startsWith("app/[locale]/dev/")) return "P2";
  return "P1";
}

export function listA11yScanFiles(rootDir: string): string[] {
  const out: string[] = [];
  const walk = (absDir: string, relPrefix: string) => {
    for (const name of readdirSync(absDir)) {
      const abs = path.join(absDir, name);
      const rel = relPrefix ? `${relPrefix}/${name}` : name;
      if (name === "node_modules" || name === ".next") continue;
      const st = statSync(abs);
      if (st.isDirectory()) {
        walk(abs, rel);
        continue;
      }
      const ext = path.extname(name);
      if (!SCAN_EXT.has(ext)) continue;
      if (!rel.startsWith("components/") && !rel.startsWith("app/")) continue;
      if (rel.startsWith("app/api/")) continue;
      if (isExcludedFromA11yScan(rel)) continue;
      out.push(rel);
    }
  };
  walk(path.join(rootDir, "components"), "components");
  walk(path.join(rootDir, "app"), "app");
  return out.sort();
}

function lineNumberAt(source: string, index: number): number {
  return source.slice(0, index).split("\n").length;
}

function findJsxTagEnd(source: string, openBracketAt: number): number {
  let brace = 0;
  let quote: "'" | '"' | "`" | null = null;
  for (let i = openBracketAt + 1; i < source.length; i++) {
    const c = source[i]!;
    if (quote) {
      if (c === quote && source[i - 1] !== "\\") quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      quote = c;
      continue;
    }
    if (c === "{") {
      brace++;
      continue;
    }
    if (c === "}") {
      brace = Math.max(0, brace - 1);
      continue;
    }
    if (c === ">" && brace === 0) {
      if (source[i - 1] === "=") continue;
      return i;
    }
  }
  return -1;
}

/** Atrod JSX atvēršanas tagus (vairākrindu; neapstājas pie `=>`). */
function* jsxOpenTags(source: string): Generator<{ name: string; raw: string; index: number }> {
  const re = /<([A-Za-z][\w.]*)\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) {
    const name = m[1]!;
    if (name === "Fragment") continue;
    const start = m.index;
    const end = findJsxTagEnd(source, start);
    if (end < 0) continue;
    const raw = source.slice(start, end + 1);
    if (raw.startsWith("</")) continue;
    yield { name, raw, index: start };
    re.lastIndex = end + 1;
  }
}

function hasAttr(tag: string, name: string): boolean {
  return new RegExp(`\\b${name}\\s*=`).test(tag);
}

function attrValue(tag: string, name: string): string | null {
  const m =
    new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`).exec(tag) ??
    new RegExp(`\\b${name}\\s*=\\s*'([^']*)'`).exec(tag) ??
    new RegExp(`\\b${name}\\s*=\\s*\\{([^}]+)\\}`).exec(tag);
  return m ? m[1]!.trim() : null;
}

function stripJsxText(body: string): string {
  return body
    .replace(/<[^>]+>/g, " ")
    .replace(/\{[^}]+\}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function findMatchingCloseTag(source: string, fromIndex: number, tagName: string): string | null {
  const openRe = new RegExp(`<${tagName}(?:\\s|>|/)`, "g");
  const closeRe = new RegExp(`</${tagName}>`, "g");
  openRe.lastIndex = fromIndex;
  const first = openRe.exec(source);
  if (!first || first.index !== fromIndex) return null;
  let depth = 1;
  let pos = openRe.lastIndex;
  while (depth > 0 && pos < source.length) {
    openRe.lastIndex = pos;
    closeRe.lastIndex = pos;
    const nextOpen = openRe.exec(source);
    const nextClose = closeRe.exec(source);
    if (!nextClose) return null;
    if (nextOpen && nextOpen.index < nextClose.index) {
      depth++;
      pos = openRe.lastIndex;
    } else {
      depth--;
      pos = nextClose.index + nextClose[0].length;
      if (depth === 0) {
        return source.slice(first.index + first[0].length, nextClose.index);
      }
    }
  }
  return null;
}

function collectLabelIds(source: string): Set<string> {
  const ids = new Set<string>();
  for (const id of source.matchAll(/htmlFor\s*=\s*(?:\{[`'"]([^`'"]+)[`'"]\}|"([^"]+)"|'([^']+)')/g)) {
    const v = id[1] ?? id[2] ?? id[3];
    if (v) ids.add(v);
  }
  return ids;
}

function isWrappedInLabel(source: string, tagIndex: number): boolean {
  const before = source.slice(0, tagIndex);
  const lastOpen = before.lastIndexOf("<label");
  const lastClose = before.lastIndexOf("</label>");
  if (lastOpen < 0 || lastOpen <= lastClose) return false;
  return source.slice(tagIndex).includes("</label>");
}

function fieldHasLabel(tag: string, source: string, labelIds: Set<string>, tagIndex: number): boolean {
  if (hasAttr(tag, "aria-label") || hasAttr(tag, "aria-labelledby")) return true;
  if (isWrappedInLabel(source, tagIndex)) return true;
  if (hasAttr(tag, "id")) {
    const id = attrValue(tag, "id");
    if (id && labelIds.has(id)) return true;
  }
  if (hasAttr(tag, "aria-hidden")) return true;
  const type = attrValue(tag, "type")?.toLowerCase();
  if (type === "hidden" || type === "submit" || type === "button") return true;
  return false;
}

export function scanSourceFile(relPath: string, source: string): A11yFinding[] {
  const priority = a11yPriorityForFile(relPath);
  const findings: A11yFinding[] = [];
  const push = (line: number, rule: A11yRule, note: string) => {
    findings.push({ file: relPath, line, rule, priority, note });
  };

  const labelIds = collectLabelIds(source);

  for (const { name, raw, index } of jsxOpenTags(source)) {
    const line = lineNumberAt(source, index);
    const lower = name.toLowerCase();

    if (lower === "img") {
      if (!hasAttr(raw, "alt")) {
        push(line, "img-missing-alt", "<img> bez alt");
      }
    }

    if (name === "Image" || name === "NextImage") {
      if (!hasAttr(raw, "alt")) {
        push(line, "next-image-missing-alt", "next/image bez alt");
      }
    }

    if (lower === "button") {
      const named =
        hasAttr(raw, "aria-label") ||
        hasAttr(raw, "aria-labelledby") ||
        hasAttr(raw, "title");
      if (!named) {
        const body = findMatchingCloseTag(source, index, "button");
        const text = body ? stripJsxText(body) : "";
        if (text.length === 0) {
          push(line, "button-missing-accessible-name", "<button> bez redzama teksta vai aria-label");
        }
      }
    }

    if (lower === "input" || lower === "select" || lower === "textarea") {
      if (!fieldHasLabel(raw, source, labelIds, index)) {
        push(line, "field-missing-label", `<${lower}> bez saistīta label vai aria-*`);
      }
    }

    if (lower === "motion.button") {
      // framer-motion - treated as button
      const named = hasAttr(raw, "aria-label") || hasAttr(raw, "aria-labelledby");
      if (!named) {
        push(line, "button-missing-accessible-name", "motion.button bez aria-label");
      }
    }

    if (lower === "div" || lower === "span") {
      if (/\bonClick\b/.test(raw)) {
        const role = attrValue(raw, "role");
        const tab = hasAttr(raw, "tabIndex");
        const key = /\bonKeyDown\b/.test(raw) || /\bonKeyUp\b/.test(raw);
        if (role !== "button" && role !== "link" && (!tab || !key)) {
          push(
            line,
            "clickable-noninteractive",
            `<${lower}> ar onClick bez role/tabIndex/onKeyDown`,
          );
        }
      }
    }

    if (lower === "a") {
      if (!hasAttr(raw, "href")) {
        if (hasAttr(raw, "onClick")) push(line, "anchor-empty-href", "<a> ar onClick bez href");
      } else {
        const href = attrValue(raw, "href");
        if (href === "#" || href === "{'#'}" || href === '{"#"}' || href === "`#`") {
          push(line, "anchor-empty-href", "<a href=\"#\">");
        }
      }
      const target = attrValue(raw, "target");
      if (target === "_blank" && !/noopener/.test(raw)) {
        push(line, "blank-target-noopener", 'target="_blank" bez rel="noopener"');
      }
    }
  }

  // Next.js <Link target="_blank"
  for (const m of source.matchAll(/<Link\b[^>]*target\s*=\s*(?:"_blank"|'\_blank'|\{\s*['"]_blank['"]\s*\})[^>]*>/g)) {
    const tag = m[0];
    if (!/noopener/.test(tag)) {
      push(lineNumberAt(source, m.index!), "blank-target-noopener", "Link ar target _blank bez noopener");
    }
  }

  return findings;
}

export function isPublicLocalePage(relPath: string): boolean {
  const p = relPath.replace(/\\/g, "/");
  return (
    p.startsWith("app/[locale]/") &&
    p.endsWith("/page.tsx") &&
    !p.includes("/dev/") &&
    !p.includes("[...rest]")
  );
}

function publicRouteDirs(rootDir: string): string[] {
  const base = path.join(rootDir, "app/[locale]");
  const dirs: string[] = [];
  const walk = (abs: string, rel: string) => {
    if (!statSync(abs).isDirectory()) return;
    const pagePath = path.join(abs, "page.tsx");
    try {
      if (statSync(pagePath).isFile() && !rel.includes("/dev/") && rel !== "[...rest]") {
        dirs.push(rel ? `app/[locale]/${rel}` : "app/[locale]");
      }
    } catch {
      /* nav page.tsx */
    }
    for (const name of readdirSync(abs)) {
      if (name === "dev") continue;
      walk(path.join(abs, name), rel ? `${rel}/${name}` : name);
    }
  };
  walk(base, "");
  return dirs.sort();
}

function resolveComponentImport(rootDir: string, importPath: string): string | null {
  const base = importPath.replace(/\.tsx$/, "");
  for (const rel of [`${base}.tsx`, `${base}/index.tsx`]) {
    try {
      if (statSync(path.join(rootDir, rel)).isFile()) return rel;
    } catch {
      /* continue */
    }
  }
  return null;
}

function importedPageComponentSources(rootDir: string, pageSource: string): { file: string; source: string }[] {
  const out: { file: string; source: string }[] = [];
  const seen = new Set<string>();
  for (const m of pageSource.matchAll(/from\s+["']@\/([^"']+)["']/g)) {
    const rel = resolveComponentImport(rootDir, m[1]!);
    if (!rel || !rel.startsWith("components/") || seen.has(rel) || isExcludedFromA11yScan(rel)) continue;
    seen.add(rel);
    out.push({ file: rel, source: readFileSync(path.join(rootDir, rel), "utf8") });
  }
  return out;
}

function tsxSourcesInDir(rootDir: string, relDir: string): { file: string; source: string }[] {
  const absDir = path.join(rootDir, relDir);
  const out: { file: string; source: string }[] = [];
  for (const name of readdirSync(absDir)) {
    if (!name.endsWith(".tsx") || name === "layout.tsx") continue;
    const rel = `${relDir}/${name}`;
    out.push({ file: rel, source: readFileSync(path.join(rootDir, rel), "utf8") });
  }
  const page = out.find((f) => f.file.endsWith("/page.tsx"));
  if (page) out.push(...importedPageComponentSources(rootDir, page.source));
  return out;
}

export function scanPublicRouteH1(rootDir: string, relDir: string): A11yFinding[] {
  const pageFile = `${relDir}/page.tsx`;
  const sources = tsxSourcesInDir(rootDir, relDir);
  const combined = sources.map((s) => s.source).join("\n");
  const h1Tags = [...combined.matchAll(/<h1\b/g)];
  const findings: A11yFinding[] = [];
  const lineInPage = (idx: number) => {
    const prefix = combined.slice(0, idx);
    const fileIdx = prefix.split("\n").length - 1;
    let offset = 0;
    for (const s of sources) {
      const lines = s.source.split("\n").length;
      if (fileIdx < offset + lines) {
        return { file: s.file, line: fileIdx - offset + 1 };
      }
      offset += lines;
    }
    return { file: pageFile, line: 1 };
  };

  if (h1Tags.length === 0) {
    findings.push({
      file: pageFile,
      line: 1,
      rule: "public-page-missing-h1",
      priority: "P1",
      note: "publiskā maršruta mapē nav <h1>",
    });
  } else if (h1Tags.length > 1) {
    for (const m of h1Tags) {
      const loc = lineInPage(m.index!);
      findings.push({
        file: loc.file,
        line: loc.line,
        rule: "public-page-multiple-h1",
        priority: "P1",
        note: "vairāki <h1> publiskajā lapā",
      });
    }
  }
  return findings;
}

/** Publiskais layout: lang jābūt caur LocaleHtmlLang / RootHtml, ne statiskam hardcode bez locale. */
export function scanLocaleLayoutLang(relPath: string, source: string): A11yFinding[] {
  if (relPath.replace(/\\/g, "/") !== "app/[locale]/layout.tsx") return [];
  const findings: A11yFinding[] = [];
  if (!source.includes("LocaleHtmlLang") && !source.includes('<html lang=')) {
    findings.push({
      file: relPath,
      line: 1,
      rule: "locale-layout-lang",
      priority: "P1",
      note: "layout bez LocaleHtmlLang vai html lang",
    });
  }
  if (/<html\s+lang\s*=\s*"(?:lv|en)"/.test(source)) {
    findings.push({
      file: relPath,
      line: lineNumberAt(source, source.search(/<html\s+lang/)),
      rule: "locale-layout-lang",
      priority: "P1",
      note: "fiksēts html lang (jābūt dinamiskam)",
    });
  }
  return findings;
}

export function scanLocaleHtmlLangComponent(rootDir: string): A11yFinding[] {
  const rel = "components/LocaleHtmlLang.tsx";
  const source = readFileSync(path.join(rootDir, rel), "utf8");
  if (!source.includes("document.documentElement.lang")) {
    return [
      {
        file: rel,
        line: 1,
        rule: "locale-layout-lang",
        priority: "P1",
        note: "LocaleHtmlLang nedefinē document.documentElement.lang",
      },
    ];
  }
  return [];
}

export function scanAllA11y(rootDir: string): A11yFinding[] {
  const files = listA11yScanFiles(rootDir);
  const all: A11yFinding[] = [];
  for (const file of files) {
    const source = readFileSync(path.join(rootDir, file), "utf8");
    all.push(...scanSourceFile(file, source));
    all.push(...scanLocaleLayoutLang(file, source));
  }
  for (const dir of publicRouteDirs(rootDir)) {
    all.push(...scanPublicRouteH1(rootDir, dir));
  }
  all.push(...scanLocaleHtmlLangComponent(rootDir));
  return all.sort((a, b) =>
    a.file === b.file ? a.line - b.line || a.rule.localeCompare(b.rule) : a.file.localeCompare(b.file),
  );
}

export function groupFindingsByRule(findings: A11yFinding[]): Record<A11yRule, number> {
  const counts = Object.fromEntries(A11Y_SCAN_RULES.map((r) => [r, 0])) as Record<A11yRule, number>;
  for (const f of findings) counts[f.rule]++;
  return counts;
}