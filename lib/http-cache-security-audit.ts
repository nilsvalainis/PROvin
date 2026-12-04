import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/** Relatīvs ceļš no repo saknes, Unix stilā. */
export type RepoRelativePath = string;

export type ApiRouteKind = "private" | "public" | "cron" | "webhook" | "relay";

export type RouteCacheAnalysis = {
  rel: RepoRelativePath;
  kind: ApiRouteKind;
  declaresPrivateCache: boolean;
  hasPublicResponseCache: boolean;
};

export type MaxDurationAnalysis = {
  rel: RepoRelativePath;
  routeMaxDurationSec: number | null;
  vercelMaxDurationSec: number | null;
  effectiveMaxDurationSec: number | null;
  budgetMs: { name: string; ms: number }[];
  budgetExceedsEffective: { name: string; ms: number }[];
};

export type DownloadDispositionAnalysis = {
  rel: RepoRelativePath;
  hasContentDisposition: boolean;
  usesSharedHelper: boolean;
  riskyRawFilenameInterpolation: boolean;
};

export type PublicPageCacheRule = {
  source: string;
  cacheControl: string;
};

export type HttpCacheSecurityAudit = {
  apiRoutes: RepoRelativePath[];
  cacheByRoute: RouteCacheAnalysis[];
  publicCacheViolations: RouteCacheAnalysis[];
  missingExplicitPrivateCache: RouteCacheAnalysis[];
  criticalMissingCache: RepoRelativePath[];
  maxDurationByRoute: MaxDurationAnalysis[];
  vercelBelowRouteMaxDuration: MaxDurationAnalysis[];
  budgetOverruns: MaxDurationAnalysis[];
  downloadRoutes: DownloadDispositionAnalysis[];
  riskyDownloadDisposition: DownloadDispositionAnalysis[];
  publicPageCacheRules: PublicPageCacheRule[];
  isrPagesWithPersonalization: RepoRelativePath[];
};

const CRITICAL_PRIVATE_API_SUFFIXES: RepoRelativePath[] = [
  "app/api/partner/me/route.ts",
  "app/api/partner/session/route.ts",
  "app/api/partner/wallet/route.ts",
  "app/api/b2b-demo/me/route.ts",
  "app/api/admin/login/route.ts",
];

const PRIVATE_API_SEGMENTS = [
  "admin",
  "partner",
  "b2b-demo",
  "iriss",
  "atskaite",
  "izvele",
  "invoice",
  "operator-order",
  "ecsdd",
] as const;

const CACHE_PUBLIC_RE =
  /(?:Cache-Control|cache-control)\s*[:=]\s*[`'"][^`'"]*\bpublic\b|`[^`]*\bpublic\s*,\s*max-age/i;
const CACHE_SMAXAGE_RE = /(?:Cache-Control|cache-control)\s*[:=]\s*[`'"][^`'"]*s-maxage/i;

const PRIVATE_CACHE_RE =
  /(?:["']Cache-Control["']\s*:\s*(?:[^,\n;}]*\?\s*)?[`'"][^`'"]*\b(?:no-store|private)\b|\.(?:set|append)\s*\(\s*["']Cache-Control["']\s*,\s*[`'"][^`'"]*\b(?:no-store|private)\b|\b(?:NO_STORE|PRIVATE_NO_STORE_HEADERS|CLIENT_REPORT_LINK_HEADERS)\b|\b(?:noStoreJson|mergePrivateNoStoreHeaders)\s*\()/i;

const CACHE_CONTROL_IDENT_RE = /["']Cache-Control["']\s*:\s*([A-Za-z_$][\w$]*)\b/gi;

function stripJsComments(source: string): string {
  let out = "";
  let i = 0;
  let quote: string | null = null;
  while (i < source.length) {
    const ch = source[i]!;
    const next = source[i + 1];
    if (quote) {
      out += ch;
      if (ch === "\\" && next !== undefined) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < source.length && source[i] !== "\n") i += 1;
      out += " ";
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) i += 1;
      i += 2;
      out += " ";
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function stripImportStatements(code: string): string {
  return code.replace(/^\s*import\b[\s\S]*?(?:from\s+["'][^"']+["']|["'][^"']+["'])\s*;?/gm, "");
}

function hasIndirectPrivateCacheControl(code: string): boolean {
  for (const match of code.matchAll(CACHE_CONTROL_IDENT_RE)) {
    const ident = match[1];
    if (!ident) continue;
    const escaped = ident.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const declRe = new RegExp(
      `\\b(?:const|let|var)\\s+${escaped}\\b[^=]*=\\s*[\`'"][^\`'"]*\\b(?:no-store|private)\\b`,
      "i",
    );
    if (declRe.test(code)) return true;
  }
  return false;
}

function declaresPrivateResponseCache(source: string): boolean {
  const code = stripImportStatements(stripJsComments(source));
  return PRIVATE_CACHE_RE.test(code) || hasIndirectPrivateCacheControl(code);
}

const BUDGET_MS_RE = /(?:const|export const)\s+(\w*(?:BUDGET|TIMEOUT)_MS)\s*=\s*([\d_]+)/g;

const ROUTE_MAX_DURATION_RE = /export const maxDuration\s*=\s*(\d+)/;

const CONTENT_DISPOSITION_RE = /Content-Disposition|content-disposition/;
const CONTENT_DISPOSITION_HELPER_RE = /contentDispositionHeader\s*\(/;
/** Maršruti, kur ASCII `filename=` var saturēt ne-ASCII, ja nav `filename*` vai kopīgā helpera. */
function hasRiskyContentDispositionFilename(source: string): boolean {
  if (CONTENT_DISPOSITION_HELPER_RE.test(source)) return false;
  if (/filename\*=UTF-8''\$\{encodeURIComponent/.test(source)) return false;
  const assignsSanitizedName = /\.replace\([^)]*name|safeName|listingOfferSlug|auctionArchivePdfFilename/.test(source);
  if (assignsSanitizedName) return false;
  return /Content-Disposition[\s\S]{0,120}\$\{(?:name|fileName|filename)\}/.test(source);
}

function toRepoPath(absPath: string, repoRoot: string): RepoRelativePath {
  return relative(repoRoot, absPath).split("\\").join("/");
}

export function walkFiles(
  dir: string,
  predicate: (abs: string, name: string) => boolean,
  repoRoot: string,
): RepoRelativePath[] {
  const out: RepoRelativePath[] = [];
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const name of readdirSync(current)) {
      const abs = join(current, name);
      if (statSync(abs).isDirectory()) {
        stack.push(abs);
      } else if (predicate(abs, name)) {
        out.push(toRepoPath(abs, repoRoot));
      }
    }
  }
  return out.sort();
}

export function listApiRouteFiles(repoRoot: string): RepoRelativePath[] {
  return walkFiles(
    join(repoRoot, "app/api"),
    (_abs, name) => name === "route.ts",
    repoRoot,
  );
}

export function classifyApiRoute(rel: RepoRelativePath): ApiRouteKind {
  const norm = rel.replace(/\\/g, "/");
  if (norm.includes("/api/cron/")) return "cron";
  if (norm.includes("/api/webhooks/")) return "webhook";
  if (norm.includes("relay-callback")) return "relay";
  const m = norm.match(/^app\/api\/([^/]+)/);
  const seg = m?.[1] ?? "";
  if ((PRIVATE_API_SEGMENTS as readonly string[]).includes(seg)) return "private";
  return "public";
}

export function analyzeRouteCachePolicy(rel: RepoRelativePath, source: string, kind: ApiRouteKind): RouteCacheAnalysis {
  const code = stripJsComments(source);
  const hasPublicResponseCache =
    kind === "private" && (CACHE_PUBLIC_RE.test(code) || CACHE_SMAXAGE_RE.test(code));
  return {
    rel,
    kind,
    declaresPrivateCache: declaresPrivateResponseCache(source),
    hasPublicResponseCache,
  };
}

function vercelPatternToRegExp(pattern: string): RegExp {
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, ".*")
    .replace(/\*/g, "[^/]*");
  return new RegExp(`^${escaped}$`);
}

export function parseVercelFunctionMaxDurations(repoRoot: string): Map<string, number> {
  const raw = JSON.parse(readFileSync(join(repoRoot, "vercel.json"), "utf8")) as {
    functions?: Record<string, { maxDuration?: number }>;
  };
  const map = new Map<string, number>();
  for (const [key, cfg] of Object.entries(raw.functions ?? {})) {
    if (typeof cfg.maxDuration === "number") map.set(key.replace(/\\/g, "/"), cfg.maxDuration);
  }
  return map;
}

export function resolveVercelMaxDuration(rel: RepoRelativePath, vercel: Map<string, number>): number | null {
  if (vercel.has(rel)) return vercel.get(rel)!;
  for (const [pattern, sec] of vercel.entries()) {
    if (pattern.includes("**") && vercelPatternToRegExp(pattern).test(rel)) return sec;
  }
  return null;
}

const MAX_DURATION_RESERVE_MS = 5_000;

export function analyzeRouteMaxDuration(
  rel: RepoRelativePath,
  source: string,
  vercel: Map<string, number>,
): MaxDurationAnalysis {
  const routeMatch = source.match(ROUTE_MAX_DURATION_RE);
  const routeMaxDurationSec = routeMatch ? Number(routeMatch[1]) : null;
  const vercelMaxDurationSec = resolveVercelMaxDuration(rel, vercel);
  const effectiveMaxDurationSec =
    routeMaxDurationSec == null && vercelMaxDurationSec == null
      ? null
      : Math.min(routeMaxDurationSec ?? Number.POSITIVE_INFINITY, vercelMaxDurationSec ?? Number.POSITIVE_INFINITY);

  const budgetMs: { name: string; ms: number }[] = [];
  for (const match of source.matchAll(BUDGET_MS_RE)) {
    budgetMs.push({ name: match[1]!, ms: Number(match[2]!.replace(/_/g, "")) });
  }

  const budgetExceedsEffective =
    effectiveMaxDurationSec == null
      ? []
      : budgetMs.filter((b) => b.ms > effectiveMaxDurationSec * 1000 - MAX_DURATION_RESERVE_MS);

  return {
    rel,
    routeMaxDurationSec,
    vercelMaxDurationSec,
    effectiveMaxDurationSec: Number.isFinite(effectiveMaxDurationSec) ? effectiveMaxDurationSec : null,
    budgetMs,
    budgetExceedsEffective,
  };
}

export function analyzeDownloadDisposition(rel: RepoRelativePath, source: string): DownloadDispositionAnalysis {
  const hasContentDisposition = CONTENT_DISPOSITION_RE.test(source);
  return {
    rel,
    hasContentDisposition,
    usesSharedHelper: CONTENT_DISPOSITION_HELPER_RE.test(source),
    riskyRawFilenameInterpolation: hasContentDisposition && hasRiskyContentDispositionFilename(source),
  };
}

function extractBalancedBlock(src: string, openIdx: number, openChar: "{" | "[", closeChar: "}" | "]"): string | null {
  if (openIdx < 0 || src[openIdx] !== openChar) return null;
  let depth = 0;
  let quote: string | null = null;
  for (let i = openIdx; i < src.length; i += 1) {
    const ch = src[i]!;
    if (quote) {
      if (ch === "\\" && i + 1 < src.length) {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === openChar) {
      depth += 1;
    } else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) return src.slice(openIdx + 1, i);
    }
  }
  return null;
}

function splitTopLevelObjects(arrInner: string): string[] {
  const objects: string[] = [];
  let depth = 0;
  let objStart = -1;
  let quote: string | null = null;
  for (let i = 0; i < arrInner.length; i += 1) {
    const ch = arrInner[i]!;
    if (quote) {
      if (ch === "\\" && i + 1 < arrInner.length) {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "{") {
      if (depth === 0) objStart = i;
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0 && objStart >= 0) {
        objects.push(arrInner.slice(objStart + 1, i));
        objStart = -1;
      }
    }
  }
  return objects;
}

function extractCacheControlFromHeaderObject(objInner: string): string | null {
  const keyMatch = objInner.match(/\bkey\s*:\s*(["'])([^"']+)\1/);
  if (!keyMatch || keyMatch[2]!.toLowerCase() !== "cache-control") return null;
  const valueMatch = objInner.match(/\bvalue\s*:\s*(["'`])([^"'`]+)\1/);
  return valueMatch ? valueMatch[2]! : null;
}

function extractTopLevelSpreads(arrInner: string): string[] {
  let stripped = "";
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < arrInner.length; i += 1) {
    const ch = arrInner[i]!;
    if (quote) {
      if (ch === "\\" && i + 1 < arrInner.length) {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "{" || ch === "[") {
      depth += 1;
      continue;
    }
    if (ch === "}" || ch === "]") {
      depth -= 1;
      continue;
    }
    if (depth === 0) stripped += ch;
  }
  const spreads: string[] = [];
  for (const m of stripped.matchAll(/\.\.\.([A-Za-z_$][\w$]*)/g)) {
    if (m[1]) spreads.push(m[1]);
  }
  return spreads;
}

function collectNamedCacheControlArrays(cleanSrc: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const declRe = /\bconst\s+([A-Za-z_$][\w$]*)(?:\s*:[^=\n]+)?\s*=\s*\[/g;
  for (const match of cleanSrc.matchAll(declRe)) {
    const ident = match[1];
    if (!ident || match.index === undefined) continue;
    const openIdx = match.index + match[0].length - 1;
    const arrInner = extractBalancedBlock(cleanSrc, openIdx, "[", "]");
    if (arrInner == null) continue;
    const values: string[] = [];
    for (const obj of splitTopLevelObjects(arrInner)) {
      const cc = extractCacheControlFromHeaderObject(obj);
      if (cc) values.push(cc);
    }
    if (values.length > 0) map.set(ident, values);
  }
  return map;
}

export function extractNextConfigPublicCacheRulesFromSource(src: string): PublicPageCacheRule[] {
  const clean = stripJsComments(src);
  const namedArrays = collectNamedCacheControlArrays(clean);

  const headersFnMatch = clean.match(/\b(?:async\s+)?headers\s*\(\s*\)\s*\{/);
  let searchScope = clean;
  if (headersFnMatch && headersFnMatch.index !== undefined) {
    const openBrace = headersFnMatch.index + headersFnMatch[0].length - 1;
    const fnBody = extractBalancedBlock(clean, openBrace, "{", "}");
    if (fnBody != null) searchScope = fnBody;
  }

  const returnArrMatch = searchScope.match(/\breturn\s*\[/);
  const openBracket =
    returnArrMatch && returnArrMatch.index !== undefined
      ? returnArrMatch.index + returnArrMatch[0].length - 1
      : searchScope.indexOf("[");
  const ruleArrayInner = openBracket >= 0 ? extractBalancedBlock(searchScope, openBracket, "[", "]") : null;
  if (ruleArrayInner == null) return [];

  const rules: PublicPageCacheRule[] = [];
  for (const ruleObj of splitTopLevelObjects(ruleArrayInner)) {
    const sourceMatch = ruleObj.match(/\bsource\s*:\s*(["'])([^"']+)\1/);
    if (!sourceMatch) continue;
    const source = sourceMatch[2]!;

    const headersPropMatch = ruleObj.match(/\bheaders\s*:\s*/);
    if (!headersPropMatch || headersPropMatch.index === undefined) continue;
    const afterHeadersIdx = headersPropMatch.index + headersPropMatch[0].length;
    const values: string[] = [];

    if (ruleObj[afterHeadersIdx] === "[") {
      const headersArrInner = extractBalancedBlock(ruleObj, afterHeadersIdx, "[", "]");
      if (headersArrInner != null) {
        for (const hdrObj of splitTopLevelObjects(headersArrInner)) {
          const cc = extractCacheControlFromHeaderObject(hdrObj);
          if (cc) values.push(cc);
        }
        for (const spreadIdent of extractTopLevelSpreads(headersArrInner)) {
          const fromSpread = namedArrays.get(spreadIdent);
          if (fromSpread) values.push(...fromSpread);
        }
      }
    } else {
      const identMatch = ruleObj.slice(afterHeadersIdx).match(/^([A-Za-z_$][\w$]*)/);
      if (identMatch?.[1]) {
        const fromIdent = namedArrays.get(identMatch[1]);
        if (fromIdent) values.push(...fromIdent);
      }
    }

    for (const value of values) {
      if (/\bpublic\b/i.test(value) || /\bs-maxage\b/i.test(value)) {
        rules.push({ source, cacheControl: value });
      }
    }
  }
  return rules;
}

export function extractNextConfigPublicCacheRules(repoRoot: string): PublicPageCacheRule[] {
  const src = readFileSync(join(repoRoot, "next.config.ts"), "utf8");
  return extractNextConfigPublicCacheRulesFromSource(src);
}

export function findIsrPagesWithPersonalization(repoRoot: string): RepoRelativePath[] {
  const pages = walkFiles(
    join(repoRoot, "app"),
    (_abs, name) => name === "page.tsx" || name === "page.ts",
    repoRoot,
  );
  const flagged: RepoRelativePath[] = [];
  for (const rel of pages) {
    const source = readFileSync(join(repoRoot, rel), "utf8");
    if (!/export const revalidate\s*=\s*(?!0\b)\d+/.test(source)) continue;
    if (/\bcookies\s*\(|\bheaders\s*\(/.test(source)) flagged.push(rel);
  }
  return flagged;
}

export function readRepoFile(repoRoot: string, rel: RepoRelativePath): string {
  return readFileSync(join(repoRoot, rel), "utf8");
}

export function runHttpCacheSecurityAudit(repoRoot: string): HttpCacheSecurityAudit {
  const apiRoutes = listApiRouteFiles(repoRoot);
  const vercel = parseVercelFunctionMaxDurations(repoRoot);

  const cacheByRoute: RouteCacheAnalysis[] = [];
  const maxDurationByRoute: MaxDurationAnalysis[] = [];
  const downloadRoutes: DownloadDispositionAnalysis[] = [];

  for (const rel of apiRoutes) {
    const source = readRepoFile(repoRoot, rel);
    const kind = classifyApiRoute(rel);
    cacheByRoute.push(analyzeRouteCachePolicy(rel, source, kind));
    maxDurationByRoute.push(analyzeRouteMaxDuration(rel, source, vercel));
    if (CONTENT_DISPOSITION_RE.test(source)) {
      downloadRoutes.push(analyzeDownloadDisposition(rel, source));
    }
  }

  const publicCacheViolations = cacheByRoute.filter((r) => r.hasPublicResponseCache);
  const missingExplicitPrivateCache = cacheByRoute.filter(
    (r) => r.kind === "private" && !r.declaresPrivateCache,
  );
  const criticalMissingCache = CRITICAL_PRIVATE_API_SUFFIXES.filter((rel) => {
    const hit = cacheByRoute.find((r) => r.rel === rel);
    return hit != null && !hit.declaresPrivateCache;
  });

  const vercelBelowRouteMaxDuration = maxDurationByRoute.filter(
    (r) =>
      r.routeMaxDurationSec != null &&
      r.vercelMaxDurationSec != null &&
      r.vercelMaxDurationSec < r.routeMaxDurationSec,
  );

  const budgetOverruns = maxDurationByRoute.filter((r) => r.budgetExceedsEffective.length > 0);

  const riskyDownloadDisposition = downloadRoutes.filter((r) => r.riskyRawFilenameInterpolation);

  return {
    apiRoutes,
    cacheByRoute,
    publicCacheViolations,
    missingExplicitPrivateCache,
    criticalMissingCache,
    maxDurationByRoute,
    vercelBelowRouteMaxDuration,
    budgetOverruns,
    downloadRoutes,
    riskyDownloadDisposition,
    publicPageCacheRules: extractNextConfigPublicCacheRules(repoRoot),
    isrPagesWithPersonalization: findIsrPagesWithPersonalization(repoRoot),
  };
}

/** Globālo drošības galveņu atslēgas no next.config.ts `securityHeaders` masīva. */
export function expectedGlobalSecurityHeaderKeys(): string[] {
  return [
    "X-Content-Type-Options",
    "Referrer-Policy",
    "X-Frame-Options",
    "Permissions-Policy",
    "Strict-Transport-Security",
  ];
}

export function readNextConfigSecurityHeaderValues(repoRoot: string): Record<string, string> {
  const src = readFileSync(join(repoRoot, "next.config.ts"), "utf8");
  const out: Record<string, string> = {};
  const re = /key:\s*"([^"]+)"\s*,\s*value:\s*"([^"]*)"/g;
  for (const match of src.matchAll(re)) {
    const key = match[1]!;
    if (expectedGlobalSecurityHeaderKeys().includes(key) || key === "X-Frame-Options") {
      out[key] = match[2]!;
    }
  }
  return out;
}

export function middlewareSetsPrivateCacheForClientPaths(repoRoot: string): boolean {
  const src = readFileSync(join(repoRoot, "middleware.ts"), "utf8");
  return (
    src.includes('res.headers.set("Cache-Control", "private, no-store")') &&
    src.includes("CLIENT_REPORT_LINK_HEADERS")
  );
}

export function vercelJsonListsCronPaths(repoRoot: string): string[] {
  const raw = JSON.parse(readFileSync(join(repoRoot, "vercel.json"), "utf8")) as {
    crons?: { path?: string }[];
  };
  return (raw.crons ?? []).map((c) => c.path).filter((p): p is string => typeof p === "string");
}

/** Publiskie API maršruti ar CDN kešu next.config — nedrīkst būt šajā sarakstā. */
export function publicApiPathsWithNextConfigCache(repoRoot: string): RepoRelativePath[] {
  const src = readFileSync(join(repoRoot, "next.config.ts"), "utf8");
  const paths: RepoRelativePath[] = [];
  const re = /source:\s*"(\/api\/[^"]+)"/g;
  for (const match of src.matchAll(re)) {
    const source = match[1]!;
    const slice = src.slice(match.index ?? 0, (match.index ?? 0) + 800);
    if (/private,\s*no-store|no-store/.test(slice)) {
      paths.push(`app${source.replace(/:path\*/g, "")}/route.ts`.replace(/\/+/g, "/"));
    }
  }
  return paths;
}