/**
 * ReDoS audita statiskā inventarizācija (tikai testiem).
 * Neskenē testu failus; produkcijas kodu nemaina.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export type RegexRiskKind =
  | "nested_quantifier"
  | "unbounded_sstardot"
  | "greedy_dotstar"
  | "dynamic_regexp"
  | "alternation_under_star";

export type InputSurface =
  | "vin_plate"
  | "email_url"
  | "auction_html"
  | "pdf_text"
  | "csv_import"
  | "admin_search"
  | "listing_html"
  | "generic_external";

export type ScannedRegex = {
  id: string;
  file: string;
  line: number;
  source: string;
  flags: string;
  kind: "literal" | "new_regexp";
  risks: RegexRiskKind[];
  surfaces: InputSurface[];
  /** P1 = publisks maršruts vai tieša klienta ievade; P2 = admin / iekšējs */
  tier: "P1" | "P2";
  /** Vai šablons tiek lietots ar lielu ārēju tekstu (PDF, HTML, paste) */
  largeTextLikely: boolean;
};

const REPO = process.cwd();

const SCAN_DIRS = ["app/api", "lib"] as const;
const SCAN_FILES = ["middleware.ts"] as const;

const TEST_FILE_RE = /\.(test|integration\.test|fixtures)\.(ts|tsx)$/;
const SKIP_DIR_RE = /(^|\/)(ai-eval|vin-scan\/test-helpers)(\/|$)/;

const SURFACE_PATH_RULES: { surface: InputSurface; re: RegExp }[] = [
  { surface: "vin_plate", re: /order-field-validation|vin-decode|vin-dekoder|plate|numurz/i },
  { surface: "email_url", re: /order-field|email|listing-scrape|listing-url|canonicalize/i },
  { surface: "auction_html", re: /auction|openlane|autobid|auto1|mobile\.de|ecarstrade|bidcars/i },
  { surface: "listing_html", re: /listing-scrape|listing-peek|iriss-listings/i },
  { surface: "pdf_text", re: /pdf|csdd|carvertical|carfax|autodna|claim-rows|traficom|checkthisreg|auto-records-parse/i },
  { surface: "csv_import", re: /xlsx|csv|bulk-vin|import/i },
  { surface: "admin_search", re: /admin.*search|copilot|workspace.*filter/i },
];

const P1_PATH_RE =
  /^(?:middleware\.ts|app\/api\/(?!admin\/|cron\/|webhooks\/).*\.ts|lib\/(?:order-field-validation|vin-decode|rate-limit|checkout|listing-scrape-server)\.ts)$/;

const LARGE_TEXT_RE = /pdf|parse|html|paste|raw|scrape|sanitize|claim-rows|xlsx|xml/i;

function walkTsFiles(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    const rel = relative(REPO, abs).replace(/\\/g, "/");
    if (SKIP_DIR_RE.test(rel)) continue;
    const st = statSync(abs);
    if (st.isDirectory()) {
      walkTsFiles(abs, out);
      continue;
    }
    if (!name.endsWith(".ts") && !name.endsWith(".tsx")) continue;
    if (TEST_FILE_RE.test(name)) continue;
    out.push(rel);
  }
}

function collectScanFiles(): string[] {
  const files: string[] = [];
  for (const d of SCAN_DIRS) {
    walkTsFiles(join(REPO, d), files);
  }
  for (const f of SCAN_FILES) {
    if (statSync(join(REPO, f)).isFile()) files.push(f);
  }
  return files.sort();
}

function stripCommentsAndStringsForScan(line: string): string {
  let s = line;
  s = s.replace(/\/\/.*$/, "");
  s = s.replace(/\/\*[\s\S]*?\*\//g, "");
  return s;
}

function unescapePattern(raw: string): string {
  return raw
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "\t")
    .replace(/\\\\/g, "\\")
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"');
}

function parseStringOrTemplateLiteral(snippet: string): { source: string; dynamic: boolean } | null {
  const t = snippet.trim();
  if (t.startsWith("`")) {
    const dynamic = /\$\{/.test(t);
    const body = t.slice(1, t.lastIndexOf("`"));
    return { source: unescapePattern(body.replace(/\$\{[^}]+\}/g, "X")), dynamic };
  }
  const q = t[0];
  if (q === '"' || q === "'") {
    const end = t.lastIndexOf(q);
    if (end <= 0) return null;
    return { source: unescapePattern(t.slice(1, end)), dynamic: false };
  }
  return null;
}

function extractLiteralRegexes(line: string, lineNo: number, file: string, add: (r: Omit<ScannedRegex, "id" | "risks" | "surfaces" | "tier" | "largeTextLikely">) => void): void {
  const stripped = stripCommentsAndStringsForScan(line);
  const re = /\/((?:\\.|[^/\\])+)\/([dgimsuvy]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(stripped)) !== null) {
    const before = stripped.slice(Math.max(0, m.index - 24), m.index);
    if (/^\s*$/.test(before) && /^\s*\/\//.test(line.trim())) continue;
    if (/\d\s*$/.test(before.replace(/\s+$/, ""))) continue;
    add({
      file,
      line: lineNo,
      source: m[1],
      flags: m[2] ?? "",
      kind: "literal",
    });
  }
}

function extractNewRegexps(line: string, lineNo: number, file: string, add: (r: Omit<ScannedRegex, "id" | "risks" | "surfaces" | "tier" | "largeTextLikely"> & { dynamic?: boolean }) => void): void {
  const stripped = stripCommentsAndStringsForScan(line);
  const idx = stripped.indexOf("new RegExp(");
  if (idx < 0) return;
  const after = stripped.slice(idx + "new RegExp(".length);
  const parsed = parseStringOrTemplateLiteral(after);
  if (!parsed) {
    add({ file, line: lineNo, source: "(?)", flags: "", kind: "new_regexp", dynamic: true });
    return;
  }
  let flags = "";
  const rest = after.slice(after.indexOf(parsed.source) + parsed.source.length + 2);
  const fm = /^\s*,\s*["'`]([dgimsuvy]*)["'`]/.exec(rest);
  if (fm) flags = fm[1];
  add({
    file,
    line: lineNo,
    source: parsed.source,
    flags,
    kind: "new_regexp",
    dynamic: parsed.dynamic,
  });
}

export function classifyRegexRisks(source: string, opts?: { dynamic?: boolean }): RegexRiskKind[] {
  const risks: RegexRiskKind[] = [];
  if (opts?.dynamic) risks.push("dynamic_regexp");
  if (/\(\?[^)]*[\*\+][^)]*\)[\*\+]/.test(source) || /\([^)]*[\*\+][^)]*\)[\*\+]/.test(source)) {
    risks.push("nested_quantifier");
  }
  const hasLazyBoundedSSTar = /\[\\s\\S\]\{0,\d+\}\?/.test(source);
  const hasGreedySSTar = /\[\\s\\S\]\*(?!\?)/.test(source);
  if (hasGreedySSTar && !hasLazyBoundedSSTar) {
    risks.push("unbounded_sstardot");
  }
  if (/(?:^|[^\\])\.\*[^?*+{]/.test(source) && !/\.\*\?/.test(source)) {
    risks.push("greedy_dotstar");
  }
  if (/\([^|)]+\|[^)]+\)[\*\+]/.test(source)) {
    risks.push("alternation_under_star");
  }
  return [...new Set(risks)];
}

function inferSurfaces(file: string, source: string): InputSurface[] {
  const surfaces = new Set<InputSurface>();
  for (const { surface, re } of SURFACE_PATH_RULES) {
    if (re.test(file)) surfaces.add(surface);
  }
  if (surfaces.size === 0 && LARGE_TEXT_RE.test(file)) surfaces.add("generic_external");
  if (/vin|plate|numurz/i.test(source)) surfaces.add("vin_plate");
  if (/@[\w-]|https?|listing/i.test(source)) surfaces.add("email_url");
  if (surfaces.size === 0) return [];
  return [...surfaces];
}

function inferTier(file: string): "P1" | "P2" {
  return P1_PATH_RE.test(file) ? "P1" : "P2";
}

function isInputRelevant(surfaces: InputSurface[]): boolean {
  return surfaces.length > 0;
}

export function scanServerRegexInventory(): ScannedRegex[] {
  const files = collectScanFiles();
  const raw: Omit<ScannedRegex, "id">[] = [];

  for (const file of files) {
    const content = readFileSync(join(REPO, file), "utf8");
    const lines = content.split(/\r?\n/);
    const add = (r: Omit<ScannedRegex, "id" | "risks" | "surfaces" | "tier" | "largeTextLikely"> & { dynamic?: boolean }) => {
      const surfaces = inferSurfaces(file, r.source);
      if (!isInputRelevant(surfaces)) return;
      const risks = classifyRegexRisks(r.source, { dynamic: r.dynamic });
      if (risks.length === 0 && r.kind === "literal" && !LARGE_TEXT_RE.test(file)) return;
      raw.push({
        file,
        line: r.line,
        source: r.source,
        flags: r.flags,
        kind: r.kind,
        risks,
        surfaces,
        tier: inferTier(file),
        largeTextLikely: LARGE_TEXT_RE.test(file),
      });
    };

    lines.forEach((line, i) => {
      const lineNo = i + 1;
      extractLiteralRegexes(line, lineNo, file, add);
      extractNewRegexps(line, lineNo, file, add);
    });
  }

  const seen = new Set<string>();
  const out: ScannedRegex[] = [];
  for (const r of raw) {
    const id = `${r.file}:${r.line}:${r.source.slice(0, 40)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ ...r, id });
  }
  return out;
}

export function inventoryRiskyRegexes(inventory: ScannedRegex[]): ScannedRegex[] {
  return inventory.filter((r) => r.risks.length > 0);
}