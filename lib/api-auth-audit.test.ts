/**
 * Statisks API autentifikācijas audits (failu lasīšana, bez tīkla).
 * Papildina `lib/admin-api-auth-guard.test.ts` un `lib/admin-access-matrix.test.ts`.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isAdminApiSessionExemptPath } from "@/lib/admin-api-gate";

const API_DIR = path.resolve(__dirname, "../app/api");

/** Publiski admin API: bez handler sesijas pārbaudes (middleware arī atbrīvo). */
const ADMIN_PUBLIC_ROUTE_SUFFIXES: { suffix: string; reason: string }[] = [
  { suffix: "admin/login/route.ts", reason: "admin parole / sesijas sākums" },
  { suffix: "admin/login/google/route.ts", reason: "Google OAuth sākums" },
  { suffix: "admin/login/google/callback/route.ts", reason: "Google OAuth callback" },
  { suffix: "admin/logout/route.ts", reason: "sesijas beigas" },
  { suffix: "admin/staff/accept-invite/route.ts", reason: "staff uzaicinājums ar tokenu" },
];

const ADMIN_HANDLER_AUTH_RE =
  /getAdminSession\(|getAdminOrStaffActor\(|requireLogisticsApi\(|requireIrissLogisticsApi\(|requireIrissSectionApi\(|requireAdminOnlyApi\(|requireB2bDemoPlatformAdmin\(|requireAdminPage\(|requireAutoparksV2Api\(/;

const CRON_AUTH_RE =
  /cronSecretGate\(|bearerMatchesAnySecret\(|authorize[A-Z][a-zA-Z]*Cron|[A-Za-z]+RouteGate\(|function isAuthorized\(|isAuthorized\(req\)/;

const IRISS_TOKEN_AUTH_RE = /verifyIrissAivarsApiToken\(|verifyCsddRegistrsToken\(|verifyIrissLogisticsUploadToken\(|verifyPavadzimesSyncSecret\(/;

const B2B_DEMO_PUBLIC_SUFFIXES = ["b2b-demo/login/route.ts", "b2b-demo/logout/route.ts", "b2b-demo/bootstrap/route.ts"];

/** Auth ir iekš `handle()`, bet POST vispirms nolasa JSON (zināms risks). */
const KNOWN_AUTH_AFTER_BODY_PARSE_SUFFIXES = ["api/admin/ecsdd/paid/sms-link/route.ts"];

const PARTNER_PUBLIC_SUFFIXES = [
  "partner/login/route.ts",
  "partner/register/route.ts",
  "partner/verify/route.ts",
  "partner/verify/resend/route.ts",
  "partner/password/forgot/route.ts",
  "partner/password/reset/route.ts",
  "partner/lead/route.ts",
  "partner/session/route.ts",
];

function listRoutes(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listRoutes(full);
    return entry.name === "route.ts" ? [full] : [];
  });
}

function relPath(file: string): string {
  return path.relative(path.join(API_DIR, ".."), file).replace(/\\/g, "/");
}

function adminApiPathname(file: string): string {
  const rel = path.relative(path.join(API_DIR, "admin"), file).replace(/\\/g, "/");
  return `/api/admin/${rel.replace(/\/route\.ts$/, "")}`.replace(/\/\[.+?\]/g, "/x");
}

function isAdminPublicRoute(file: string): boolean {
  const rel = relPath(file);
  if (ADMIN_PUBLIC_ROUTE_SUFFIXES.some((e) => rel.endsWith(e.suffix))) return true;
  const pathname = adminApiPathname(file);
  return isAdminApiSessionExemptPath(pathname) || isAdminApiSessionExemptPath(pathname.replace(/\/x$/, ""));
}

function routeHasModuleAuth(src: string): boolean {
  return ADMIN_HANDLER_AUTH_RE.test(src);
}

/** Handleris pats vai izsauc moduļa auth helperi pirms darba. */
function handlerHasAuthGate(src: string, body: string): boolean {
  if (ADMIN_HANDLER_AUTH_RE.test(body)) return true;
  if (/\bawait\s+requireHistoryAccess\(/.test(body)) return true;
  if (/\b(return\s+)?handle\(/.test(body) && /async function handle[\s\S]{0,400}getAdminSession/.test(src)) return true;
  if (/\bconst\s+gate\s*=\s*await\s+require/.test(body)) return true;
  return false;
}

function isReExportRoute(src: string): boolean {
  return /export\s+\{\s*GET\s*\}\s+from/.test(src) || /export\s+\{\s*POST\s*\}\s+from/.test(src);
}

function splitHandlerBodies(src: string): { method: string; body: string }[] {
  const out: { method: string; body: string }[] = [];
  const re = /export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s*\([^)]*\)\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    const method = m[1];
    let depth = 1;
    let i = re.lastIndex;
    while (i < src.length && depth > 0) {
      if (src[i] === "{") depth++;
      else if (src[i] === "}") depth--;
      i++;
    }
    out.push({ method, body: src.slice(re.lastIndex, i - 1) });
    re.lastIndex = i;
  }
  return out;
}

const adminRoutes = listRoutes(path.join(API_DIR, "admin"));

describe("admin API route.ts izsauc zināmu auth helper", () => {
  it("atrast admin maršrutus", () => {
    expect(adminRoutes.length).toBeGreaterThan(300);
  });

  it.each(adminRoutes.map((f) => [relPath(f), f]))("%s", (_rel, file) => {
    if (isAdminPublicRoute(file)) return;
    const src = fs.readFileSync(file, "utf8");
    expect(src).toMatch(ADMIN_HANDLER_AUTH_RE);
  });

  it.each(adminRoutes.map((f) => [relPath(f), f]))("%s katra metode", (_rel, file) => {
    if (isAdminPublicRoute(file)) return;
    const src = fs.readFileSync(file, "utf8");
    if (isReExportRoute(src)) return;
    const handlers = splitHandlerBodies(src);
    if (handlers.length === 0) {
      expect(src).toMatch(ADMIN_HANDLER_AUTH_RE);
      return;
    }
    expect(routeHasModuleAuth(src)).toBe(true);
    const rel = relPath(file);
    for (const h of handlers) {
      if (KNOWN_AUTH_AFTER_BODY_PARSE_SUFFIXES.some((s) => rel.endsWith(s)) && h.method === "POST") continue;
      expect(handlerHasAuthGate(src, h.body), `${h.method} bez auth vārtiem`).toBe(true);
    }
  });
});

describe("IRISS prefiksu API ar zināmiem getAdminSession atlikumiem", () => {
  const PREFIX =
    /^\/api\/admin\/(vin-scan|vin-sources|outvin|csdd-tech-data|iriss-pasutijumi|iriss-piedavajumi|iriss-listings|iriss-scan|iriss-marketplace|iriss-pavadzimes|iriss\/logistika|iriss-logistics|iriss-autoparks-v2|iriss\/waybill-requests|iriss-offer-seed)/;

  const KNOWN_GET_ADMIN_ONLY_ON_IRISS = [
    "api/admin/iriss-logistics/cabinet-access/route.ts",
    "api/admin/vin-scan/smartid/route.ts",
    "api/admin/vin-scan/traficom/route.ts",
  ].sort();

  it("saskaita IRISS prefiksu failus ar getAdminSession bez sadaļas helpera", () => {
    const found: string[] = [];
    for (const file of adminRoutes) {
      const pathname = adminApiPathname(file);
      if (!PREFIX.test(pathname)) continue;
      const src = fs.readFileSync(file, "utf8");
      if (
        /getAdminSession\(/.test(src) &&
        !/requireIrissSectionApi|requireLogisticsApi|requireIrissLogisticsApi|requireAutoparksV2Api|getAdminOrStaffActor/.test(src)
      ) {
        found.push(relPath(file));
      }
    }
    expect(found.sort()).toEqual(KNOWN_GET_ADMIN_ONLY_ON_IRISS);
  });
});

describe("/api/cron auth", () => {
  const cronRoutes = listRoutes(path.join(API_DIR, "cron"));
  it.each(cronRoutes.map((f) => [relPath(f), f]))("%s", (_rel, file) => {
    const src = fs.readFileSync(file, "utf8");
    expect(src).toMatch(CRON_AUTH_RE);
  });
});

describe("/api/iriss token auth", () => {
  const irissRoutes = listRoutes(path.join(API_DIR, "iriss"));
  it.each(irissRoutes.map((f) => [relPath(f), f]))("%s", (_rel, file) => {
    const src = fs.readFileSync(file, "utf8");
    if (isReExportRoute(src)) return;
    expect(src).toMatch(IRISS_TOKEN_AUTH_RE);
  });
});

describe("/api/b2b-demo sesija", () => {
  const routes = listRoutes(path.join(API_DIR, "b2b-demo"));
  it.each(routes.map((f) => [relPath(f), f]))("%s", (_rel, file) => {
    const rel = relPath(file);
    if (B2B_DEMO_PUBLIC_SUFFIXES.some((s) => rel.endsWith(s))) return;
    const src = fs.readFileSync(file, "utf8");
    expect(src).toMatch(/requireB2bDemoActor\(/);
  });
});

describe("/api/partner sesija", () => {
  const routes = listRoutes(path.join(API_DIR, "partner"));
  it.each(routes.map((f) => [relPath(f), f]))("%s", (_rel, file) => {
    const rel = relPath(file);
    if (PARTNER_PUBLIC_SUFFIXES.some((s) => rel.endsWith(s))) return;
    const src = fs.readFileSync(file, "utf8");
    expect(src).toMatch(/resolveActiveB2bPartner\(/);
  });
});

describe("admin ārpus /api/admin ar admin datiem", () => {
  it("/api/ai/analyze", () => {
    const src = fs.readFileSync(path.join(API_DIR, "ai/analyze/route.ts"), "utf8");
    expect(src).toMatch(/getAdminSession\(/);
  });
});