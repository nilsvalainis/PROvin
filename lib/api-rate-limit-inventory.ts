import fs from "node:fs";
import path from "node:path";

/** Pieņemtas kategorijas app/api maršrutiem (bez sesijas apakštipiem atsevišķi). */
export type ApiRouteCategory = "public" | "token-based" | "admin/staff" | "cron" | "webhook";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type ApiRouteHandler = {
  routePath: string;
  file: string;
  category: ApiRouteCategory;
  method: HttpMethod;
  sensitive: boolean;
  hasProjectRateLimit: boolean;
  debtPriority: "P1" | "P2" | null;
  debtReason: string | null;
};

/** Stabils atslēgas formāts trūkumiem (CI salīdzināšanai). */
export function rateLimitDebtKey(routePath: string, method: HttpMethod): string {
  return `${method} ${routePath}`;
}

/**
 * Zināmais parāds: skaits precīzi atbilst `KNOWN_RATE_LIMIT_DEBT` un `it.todo` rindām testā.
 * Palielināt tikai apzināti, kad jauns neaizsargāts endpoints ir dokumentēts kā parāds.
 */
export const API_RATE_LIMIT_KNOWN_DEBT_COUNT = 2;

export const KNOWN_RATE_LIMIT_DEBT: readonly { key: string; priority: "P1" | "P2"; reason: string }[] = [
  {
    key: rateLimitDebtKey("csp-report", "POST"),
    priority: "P2",
    reason: "POST: publisks CSP ziņojums raksta Redis/Blob bez route līmeņa checkRateLimit",
  },
  {
    key: rateLimitDebtKey("invoice/download", "GET"),
    priority: "P2",
    reason: "GET: PDF ģenerēšana/lejupielāde ar sīkdatni/saites tokenu bez IP rate limit",
  },
] as const;

const PARTNER_PUBLIC_AUTH = new Set([
  "partner/login",
  "partner/register",
  "partner/verify",
  "partner/verify/resend",
  "partner/password/forgot",
  "partner/password/reset",
  "partner/lead",
]);

const B2B_DEMO_PUBLIC = new Set(["b2b-demo/bootstrap", "b2b-demo/login"]);

const HTTP_EXPORT_RE = /export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE)\s*\(/g;

function walkRouteFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkRouteFiles(full, acc);
    else if (entry.name === "route.ts") acc.push(full);
  }
  return acc;
}

/** Visi app/api route.ts faili (absolūtie ceļi). */
export function listApiRouteFiles(repoRoot: string): string[] {
  const apiRoot = path.join(repoRoot, "app", "api");
  if (!fs.existsSync(apiRoot)) return [];
  return walkRouteFiles(apiRoot).sort();
}

/** API ceļš bez app/api prefiksa un route.ts sufiksa. */
export function routePathFromFile(repoRoot: string, absoluteFile: string): string {
  const rel = path.relative(path.join(repoRoot, "app", "api"), absoluteFile).replace(/\\/g, "/");
  return rel.replace(/\/route\.ts$/, "");
}

function usesBearerIngestAuth(source: string): boolean {
  return /verifyCtrIngestToken|verifyPdfInboxToken|verifyEcsddPaidApiToken|extractBearerToken/.test(source)
    && /authorization/i.test(source.slice(0, 2500));
}

/** Klasificē maršrutu pēc ceļa un avota satura. */
export function classifyApiRoute(routePath: string, source: string): ApiRouteCategory {
  if (routePath.startsWith("cron/")) return "cron";
  if (routePath.startsWith("webhooks/") || routePath.includes("relay-callback")) return "webhook";
  if (routePath.startsWith("admin/")) return "admin/staff";
  if (routePath.includes("[token]")) return "token-based";
  if (routePath.startsWith("ai/") && /getAdminSession/.test(source)) return "admin/staff";
  if (
    routePath.startsWith("iriss/")
    || routePath.startsWith("ecsdd/")
    || routePath.startsWith("carvertical/")
    || routePath.startsWith("carfax/")
    || routePath.startsWith("ctr/")
  ) {
    return "admin/staff";
  }
  if (usesBearerIngestAuth(source)) return "admin/staff";
  if (routePath.startsWith("partner/")) {
    if (PARTNER_PUBLIC_AUTH.has(routePath)) return "public";
    return "admin/staff";
  }
  if (routePath.startsWith("b2b-demo/")) {
    if (B2B_DEMO_PUBLIC.has(routePath)) return "public";
    return "admin/staff";
  }
  if (/resolveActiveB2bPartner/.test(source)) return "admin/staff";
  return "public";
}

function rateLimitHelperNames(source: string): string[] {
  const names: string[] = [];
  const re = /(?:async\s+)?function\s+(\w+)\s*\([^)]*\)\s*(?::[^{]+)?\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) {
    const name = m[1];
    const start = m.index;
    const nextFn = source.slice(start + 1).search(/(?:async\s+)?function\s+\w+\s*\(/);
    const chunk = source.slice(start, nextFn >= 0 ? start + 1 + nextFn : source.length);
    if (/checkRateLimit/.test(chunk)) names.push(name);
  }
  return names;
}

function handlerUsesProjectRateLimit(handlerBody: string, fileSource: string): boolean {
  if (/checkRateLimit\s*\(/.test(handlerBody)) return true;
  if (/await\s+limited\s*\(/.test(handlerBody)) return true;
  for (const name of rateLimitHelperNames(fileSource)) {
    const safe = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp("await\\s+" + safe + "\\s*\\(").test(handlerBody)) return true;
  }
  return false;
}

export function parseExportedHandlers(source: string): { method: HttpMethod; body: string }[] {
  const handlers: { method: HttpMethod; body: string }[] = [];
  const starts: { method: HttpMethod; idx: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = HTTP_EXPORT_RE.exec(source))) {
    starts.push({ method: m[1] as HttpMethod, idx: m.index });
  }
  for (let i = 0; i < starts.length; i++) {
    const end = starts[i + 1]?.idx ?? source.length;
    handlers.push({ method: starts[i].method, body: source.slice(starts[i].idx, end) });
  }
  return handlers;
}

/** Vai šim handlerim jābūt aizsargātam (publisks / token-based utt.). */
export function isRateLimitAuditScope(category: ApiRouteCategory, routePath: string): boolean {
  if (category === "public" || category === "token-based") return true;
  if (category === "admin/staff" && /^admin\/login/.test(routePath)) return true;
  return false;
}

function isHttpMethodStub(handlerBody: string): boolean {
  return /status:\s*405/.test(handlerBody) && !/checkRateLimit/.test(handlerBody);
}

function isExpensiveGet(routePath: string, handlerBody: string): boolean {
  if (isHttpMethodStub(handlerBody)) return false;
  if (/pdf|\/download|invoice\/download|atskaite|\/foto\/|listing-peek|vin-dekoders/i.test(routePath)) {
    return true;
  }
  const s = handlerBody.toLowerCase();
  if (
    /application\/pdf|getorbuild.*pdf|sendmail|sendemail|resend|getstripe|groq|nodemailer|upload|blob\.put|writeautosms|requestecsdd|fetchcsdd|recordcspreport/.test(
      s,
    )
  ) {
    return true;
  }
  return false;
}

/** Sensitīvs mutācijas vai dārgs GET (pēc uzdevuma kritērijiem). */
export function isSensitiveHandler(method: HttpMethod, routePath: string, handlerBody: string): boolean {
  if (isHttpMethodStub(handlerBody)) return false;
  if (method !== "GET") return true;
  return isExpensiveGet(routePath, handlerBody);
}

function debtPriorityFor(routePath: string, method: HttpMethod, handlerBody: string): "P1" | "P2" {
  if (/login|password\/forgot|password\/reset|verify|otp|resend/i.test(routePath)) {
    return "P1";
  }
  if (
    /checkout|topup|purchase|wallet|mini-csdd|upsell|business-link|client-link|operator-order|paid-sms|ecsdd/i.test(
      routePath,
    )
  ) {
    return "P1";
  }
  if (/sendmail|sendemail|resend/i.test(handlerBody)) return "P1";
  return "P2";
}

export type ApiRateLimitInventory = {
  routes: number;
  handlers: ApiRouteHandler[];
  byCategory: Record<ApiRouteCategory, number>;
  gaps: ApiRouteHandler[];
};

export function buildApiRateLimitInventory(repoRoot: string): ApiRateLimitInventory {
  const files = listApiRouteFiles(repoRoot);
  const handlers: ApiRouteHandler[] = [];
  const byCategory: Record<ApiRouteCategory, number> = {
    public: 0,
    "token-based": 0,
    "admin/staff": 0,
    cron: 0,
    webhook: 0,
  };

  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    const routePath = routePathFromFile(repoRoot, file);
    const category = classifyApiRoute(routePath, source);
    byCategory[category] += 1;
    const relFile = path.relative(repoRoot, file).replace(/\\/g, "/");

    for (const h of parseExportedHandlers(source)) {
      const sensitive = isSensitiveHandler(h.method, routePath, h.body);
      const hasProjectRateLimit = handlerUsesProjectRateLimit(h.body, source);
      const inScope = isRateLimitAuditScope(category, routePath);
      const missing = inScope && sensitive && !hasProjectRateLimit;
      handlers.push({
        routePath,
        file: relFile,
        category,
        method: h.method,
        sensitive,
        hasProjectRateLimit,
        debtPriority: missing ? debtPriorityFor(routePath, h.method, h.body) : null,
        debtReason: missing
          ? `${h.method} ${routePath}: nav @/lib/rate-limit vai rate-limit-memory checkRateLimit šajā handlerī`
          : null,
      });
    }
  }

  const gaps = handlers.filter((h) => h.debtPriority !== null);
  return { routes: files.length, handlers, byCategory, gaps };
}

export function gapKeys(gaps: ApiRouteHandler[]): string[] {
  return gaps.map((g) => rateLimitDebtKey(g.routePath, g.method)).sort();
}