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
  /(?:Cache-Control|cache-control)\s*[:=]\s*[`'"][^`'"]*\b(?:no-store|private)\b|NO_STORE|noStoreJson|http-private-cache|no-store|private,\s*no-store/i;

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
  const hasPublicResponseCache =
    kind === "private" && (CACHE_PUBLIC_RE.test(source) || CACHE_SMAXAGE_RE.test(source));
  return {
    rel,
    kind,
    declaresPrivateCache: PRIVATE_CACHE_RE.test(source),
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

export function extractNextConfigPublicCacheRules(repoRoot: string): PublicPageCacheRule[] {
  const src = readFileSync(join(repoRoot, "next.config.ts"), "utf8");
  const rules: PublicPageCacheRule[] = [];
  const blockRe = /source:\s*"([^"]+)"[\s\S]*?key:\s*"Cache-Control"[\s\S]*?value:\s*"([^"]+)"/g;
  for (const match of src.matchAll(blockRe)) {
    const value = match[2]!;
    if (/\bpublic\b/.test(value) || /s-maxage/.test(value)) {
      rules.push({ source: match[1]!, cacheControl: value });
    }
  }
  return rules;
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