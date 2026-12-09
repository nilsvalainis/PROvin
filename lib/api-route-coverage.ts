import fs from "node:fs";
import path from "node:path";

function resolveRepoRoot(): string {
  const fromModule = path.resolve(__dirname, "..");
  if (fs.existsSync(path.join(fromModule, "app", "api"))) return fromModule;
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, "app", "api"))) return cwd;
  return fromModule;
}

const REPO_ROOT = resolveRepoRoot();
const API_ROOT = path.join(REPO_ROOT, "app", "api");

export type ApiRouteCategory =
  | "admin"
  | "cron"
  | "checkout"
  | "webhook"
  | "partner"
  | "public"
  | "other";

/** Visi app/api rekursīvie route.ts faili (repo relatīvie ceļi). */
export function listApiRouteFiles(): string[] {
  const out: string[] = [];
  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === "route.ts") out.push(full.replace(/\\/g, "/"));
    }
  }
  walk(API_ROOT);
  out.sort();
  return out.map((abs) => path.relative(REPO_ROOT, abs).replace(/\\/g, "/"));
}

export function categorizeApiRoute(relPath: string): ApiRouteCategory {
  const p = relPath.replace(/^app\/api\//, "");
  if (p.startsWith("admin/")) return "admin";
  if (p.startsWith("cron/")) return "cron";
  if (p.startsWith("checkout/")) return "checkout";
  if (p.startsWith("webhooks/") || p.includes("/webhook")) return "webhook";
  if (p.startsWith("partner/")) return "partner";
  if (p.startsWith("b2b-demo/") || p.startsWith("iriss/")) return "other";
  return "public";
}

function listVitestFiles(): string[] {
  const roots = ["lib", "components", "app"];
  const out: string[] = [];
  function walk(dir: string) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "node_modules") continue;
        walk(full);
      } else if (/\.test\.(ts|tsx)$/.test(entry.name)) {
        out.push(full.replace(/\\/g, "/"));
      }
    }
  }
  for (const r of roots) walk(path.join(REPO_ROOT, r));
  return out;
}

function routeImportPrefix(relRoute: string): string {
  return `@/app/api/${relRoute.replace(/^app\/api\//, "").replace(/\/route\.ts$/, "/route")}`;
}

/** Maršrutam ir kolokēts `route.test.ts` vai to importē kāds `*.test.ts`. */
export function routesWithVitestCoverage(routes?: string[]): Set<string> {
  const allRoutes = routes ?? listApiRouteFiles();
  const covered = new Set<string>();

  for (const rel of allRoutes) {
    const colocated = rel.replace(/route\.ts$/, "route.test.ts");
    if (fs.existsSync(path.join(REPO_ROOT, colocated))) covered.add(rel);
  }

  const tests = listVitestFiles();
  for (const testFile of tests) {
    const src = fs.readFileSync(testFile, "utf8");
    for (const rel of allRoutes) {
      if (src.includes(routeImportPrefix(rel))) covered.add(rel);
    }
  }

  return covered;
}

export type ApiRouteCoverageSummary = {
  total: number;
  withTests: number;
  withoutTests: number;
  byCategory: Record<ApiRouteCategory, { total: number; withTests: number }>;
  uncoveredPaths: string[];
};

export function summarizeApiRouteCoverage(): ApiRouteCoverageSummary {
  const routes = listApiRouteFiles();
  const covered = routesWithVitestCoverage(routes);
  const byCategory = {} as ApiRouteCoverageSummary["byCategory"];
  const cats: ApiRouteCategory[] = ["admin", "cron", "checkout", "webhook", "partner", "public", "other"];
  for (const c of cats) byCategory[c] = { total: 0, withTests: 0 };

  const uncovered: string[] = [];
  for (const rel of routes) {
    const cat = categorizeApiRoute(rel);
    byCategory[cat].total += 1;
    if (covered.has(rel)) byCategory[cat].withTests += 1;
    else uncovered.push(rel);
  }

  return {
    total: routes.length,
    withTests: covered.size,
    withoutTests: routes.length - covered.size,
    byCategory,
    uncoveredPaths: uncovered,
  };
}

/** Prioritārie maršruti drošības handler testiem (bez kolokēta route.test.ts, ja iespējams). */
export const PRIORITY_SECURITY_ROUTE_PREFIXES = [
  "app/api/admin/",
  "app/api/checkout/",
  "app/api/webhooks/",
  "app/api/cron/",
  "app/api/operator-order/",
  "app/api/listing-peek/",
  "app/api/blog-comments/",
  "app/api/provin-select-consultation/",
  "app/api/sample-report-click/",
  "app/api/ctr/ingest/",
] as const;