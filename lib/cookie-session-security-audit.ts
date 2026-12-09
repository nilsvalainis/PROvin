/**
 * Sīkfailu un sesiju drošības audita palīgfunkcijas (tikai testiem).
 * Kanons zināmajiem parādiem: `KNOWN_COOKIE_SESSION_DEBTS`.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export type CookieDebtPriority = "P1" | "P2";

export type CookieSessionSecurityDebt = {
  id: string;
  priority: CookieDebtPriority;
  summary: string;
};

/** Zināmi parādi, ko šajā auditā vēl nelabo. Jaunu ierakstu skaits jāsakrīt ar `it.todo` šajā failā. */
export const KNOWN_COOKIE_SESSION_DEBTS: readonly CookieSessionSecurityDebt[] = [
  {
    id: "env-admin-logout-stateless",
    priority: "P1",
    summary:
      "Env admin (parole) sesija pēc logout joprojām der līdz exp, ja nolaupītā sīkdatne saglabāta - nav servera atsaukšanas.",
  },
  {
    id: "env-admin-session-hijack-window",
    priority: "P1",
    summary:
      "Nolaupīta env admin HMAC sīkdatne der visā `maxAge` logā - nav sesiju saraksta / piespiedu logout_all.",
  },
  {
    id: "no-host-secure-prefix",
    priority: "P2",
    summary: "Sesiju sīkfailiem nav `__Host-` / `__Secure-` prefiksa (provin_admin_session u.c.).",
  },
  {
    id: "b2b-demo-token-email-pii",
    priority: "P2",
    summary: "B2B demo sesijas token base64 payload satur e-pastu atklātā tekstā.",
  },
  {
    id: "b2b-partner-token-email-pii",
    priority: "P2",
    summary: "B2B partnera sesijas token base64 payload satur e-pastu atklātā tekstā.",
  },
  {
    id: "b2b-partner-logout-stateless",
    priority: "P2",
    summary: "B2B partnera `clearB2bPartnerServerSession` tikai dzēš sīkdatni - parakstītais tokens paliek derīgs.",
  },
  {
    id: "client-admin-ws-cookie",
    priority: "P2",
    summary: "`admin_ws` iestatīts no `document.cookie` bez HttpOnly (tikai UI, ne auth).",
  },
  {
    id: "b2b-locale-middleware-no-httponly",
    priority: "P2",
    summary: "`provin-b2b-locale` middleware iestatījumā nav HttpOnly (apzināta valodas preference).",
  },
  {
    id: "site-theme-client-no-httponly",
    priority: "P2",
    summary: "`provin-site-theme` no klienta JS bez HttpOnly (apzināta preference).",
  },
];

export const KNOWN_COOKIE_SESSION_DEBT_COUNT = KNOWN_COOKIE_SESSION_DEBTS.length;

export type CookieSetSiteCategory =
  | "admin-session"
  | "staff-session"
  | "b2b-demo-session"
  | "b2b-partner-session"
  | "thanks-stripe-session"
  | "oauth-flow"
  | "partner-bind"
  | "locale-preference"
  | "theme-preference"
  | "consent-client"
  | "admin-ui-preference"
  | "redirect-copy";

export type CookieSetMechanism = "cookieStore.set" | "res.cookies.set" | "document.cookie";

export type CookieSetSite = {
  file: string;
  category: CookieSetSiteCategory;
  cookieRef: string;
  mechanism: CookieSetMechanism;
};

/** Statiski zinātie `Set-Cookie` avoti (atjaunināt, ja repo parādās jauns). */
export const COOKIE_SET_SITE_CATALOG: readonly CookieSetSite[] = [
  { file: "lib/admin-auth.ts", category: "admin-session", cookieRef: "provin_admin_session", mechanism: "cookieStore.set" },
  { file: "lib/staff-auth.ts", category: "staff-session", cookieRef: "provin_staff_session", mechanism: "cookieStore.set" },
  { file: "lib/b2b-demo-auth.ts", category: "b2b-demo-session", cookieRef: "iriss_b2b_demo_session", mechanism: "cookieStore.set" },
  { file: "lib/b2b-partner-server-session.ts", category: "b2b-partner-session", cookieRef: "provin_b2b_partner", mechanism: "cookieStore.set" },
  { file: "app/[locale]/paldies/page.tsx", category: "thanks-stripe-session", cookieRef: "provin_thanks_session", mechanism: "cookieStore.set" },
  { file: "middleware.ts", category: "thanks-stripe-session", cookieRef: "provin_thanks_session", mechanism: "res.cookies.set" },
  { file: "middleware.ts", category: "locale-preference", cookieRef: "provin-b2b-locale", mechanism: "res.cookies.set" },
  { file: "middleware.ts", category: "theme-preference", cookieRef: "provin-site-theme", mechanism: "res.cookies.set" },
  { file: "app/b/p/[partnerId]/route.ts", category: "partner-bind", cookieRef: "pvb_*", mechanism: "res.cookies.set" },
  { file: "app/api/admin/login/google/route.ts", category: "oauth-flow", cookieRef: "provin_admin_google_oauth", mechanism: "res.cookies.set" },
  {
    file: "app/api/admin/login/google/callback/route.ts",
    category: "oauth-flow",
    cookieRef: "provin_admin_google_oauth",
    mechanism: "res.cookies.set",
  },
  { file: "app/api/admin/google-contacts/oauth/route.ts", category: "oauth-flow", cookieRef: "iriss_gcontacts_oauth", mechanism: "res.cookies.set" },
  { file: "lib/seo-redirects.ts", category: "redirect-copy", cookieRef: "(copy)", mechanism: "res.cookies.set" },
  { file: "components/b2b/B2bLocaleSwitcher.tsx", category: "locale-preference", cookieRef: "provin-b2b-locale", mechanism: "document.cookie" },
  { file: "components/b2b/B2bLocaleSwitcher.tsx", category: "locale-preference", cookieRef: "NEXT_LOCALE", mechanism: "document.cookie" },
  { file: "components/CookieConsent.tsx", category: "consent-client", cookieRef: "provin_attr / provin_consent", mechanism: "document.cookie" },
  { file: "components/admin/AdminSidebar.tsx", category: "admin-ui-preference", cookieRef: "admin_ws", mechanism: "document.cookie" },
  { file: "components/admin/mobile/AdminWorkspaceSwitch.tsx", category: "admin-ui-preference", cookieRef: "admin_ws", mechanism: "document.cookie" },
  { file: "components/RootHtml.tsx", category: "theme-preference", cookieRef: "provin-site-theme", mechanism: "document.cookie" },
  { file: "lib/site-theme.ts", category: "theme-preference", cookieRef: "provin-site-theme", mechanism: "document.cookie" },
];

const SERVER_SESSION_CATEGORIES = new Set<CookieSetSiteCategory>([
  "admin-session",
  "staff-session",
  "b2b-demo-session",
  "b2b-partner-session",
  "thanks-stripe-session",
  "oauth-flow",
  "partner-bind",
]);

export function isServerSessionCategory(category: CookieSetSiteCategory): boolean {
  return SERVER_SESSION_CATEGORIES.has(category);
}

export function isClientPreferenceCategory(category: CookieSetSiteCategory): boolean {
  return (
    category === "locale-preference" ||
    category === "theme-preference" ||
    category === "consent-client" ||
    category === "admin-ui-preference"
  );
}

function walkSourceFiles(dir: string, root: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      walkSourceFiles(p, root, out);
      continue;
    }
    if (!/\.(ts|tsx)$/.test(name) || /\.test\.tsx?$/.test(name)) continue;
    const rel = relative(root, p);
    if (rel === "lib/cookie-session-security-audit.ts") continue;
    out.push(rel);
  }
  return out;
}

const COOKIE_MECHANISM_RE =
  /\.cookies\.set\s*\(|cookieStore\.set\s*\(|document\.cookie\s*=/;

/** Atrod visus avotfailus, kas iestata sīkdatnes. */
export function discoverCookieSetSourceFiles(root: string): string[] {
  const hits = new Set<string>();
  for (const dir of ["app", "lib", "components"] as const) {
    const base = join(root, dir);
    try {
      for (const rel of walkSourceFiles(base, root)) {
        const src = readFileSync(join(root, rel), "utf8");
        if (COOKIE_MECHANISM_RE.test(src)) hits.add(rel);
      }
    } catch {
      /* ignore missing */
    }
  }
  const mw = join(root, "middleware.ts");
  try {
    const src = readFileSync(mw, "utf8");
    if (COOKIE_MECHANISM_RE.test(src)) hits.add("middleware.ts");
  } catch {
    /* ignore */
  }
  return [...hits].sort();
}

/** Kataloga faili (unikāli) jāsakrīt ar atklātajiem. */
export function catalogUniqueFiles(): string[] {
  return [...new Set(COOKIE_SET_SITE_CATALOG.map((s) => s.file))].sort();
}

export function sourceHasMechanism(src: string, mechanism: CookieSetMechanism): boolean {
  if (mechanism === "cookieStore.set") return /cookieStore\.set\s*\(/.test(src);
  if (mechanism === "res.cookies.set") return /\.cookies\.set\s*\(/.test(src);
  return /document\.cookie\s*=/.test(src);
}

export type ParsedCookieOptions = {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: string;
  path?: string;
  maxAge?: number;
};

/** Heuristika: pirmā `{ ... }` bloka lasīšana pēc `cookies.set(` / `cookieStore.set(`. */
export function parseFirstCookieOptionsObject(src: string, fromIndex: number): ParsedCookieOptions | null {
  const slice = src.slice(fromIndex);
  const brace = slice.indexOf("{");
  if (brace < 0) return null;
  let depth = 0;
  let end = -1;
  for (let i = brace; i < slice.length; i += 1) {
    const ch = slice[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end < 0) return null;
  const block = slice.slice(brace + 1, end);
  const opts: ParsedCookieOptions = {};
  const httpOnly = /httpOnly\s*:\s*true/.test(block);
  const httpOnlyFalse = /httpOnly\s*:\s*false/.test(block);
  if (httpOnly) opts.httpOnly = true;
  if (httpOnlyFalse) opts.httpOnly = false;
  const secureTrue = /secure\s*:\s*true/.test(block);
  const secureExpr = /secure\s*:\s*process\.env\.NODE_ENV\s*===\s*["']production["']/.test(block);
  const secureHelper = /secure\s*:\s*cookieSecure\s*\(\)/.test(block);
  if (secureTrue || secureExpr || secureHelper) opts.secure = true;
  const sameM = /sameSite\s*:\s*["'](\w+)["']/.exec(block);
  if (sameM) opts.sameSite = sameM[1]!.toLowerCase();
  const pathM = /path\s*:\s*["']([^"']+)["']/.exec(block);
  if (pathM) opts.path = pathM[1];
  else if (/path\s*:\s*[A-Z_][A-Z0-9_]*/.test(block)) opts.path = "/";
  const maxM = /maxAge\s*:\s*(\d+)/.exec(block);
  if (maxM) opts.maxAge = Number(maxM[1]);
  else if (/maxAge\s*:\s*Math\.floor\s*\(/.test(block)) opts.maxAge = 600;
  return opts;
}

/** Konkrētam kataloga ierakstam atrod atbilstošo `set` opciju bloku (vairāki `set` vienā failā). */
export function cookieSetOptionsForCatalogSite(src: string, site: CookieSetSite): ParsedCookieOptions | null {
  if (site.mechanism === "document.cookie") return null;
  const needles: string[] = [];
  switch (site.cookieRef) {
    case "provin-b2b-locale":
      needles.push("B2B_LOCALE_COOKIE", "withB2bLocaleCookie");
      break;
    case "provin-site-theme":
      needles.push("SITE_THEME_COOKIE_KEY");
      break;
    case "provin_thanks_session":
      needles.push("THANKS_SESSION_COOKIE_NAME", "thanksSessionCookieOptions");
      break;
    case "provin_admin_google_oauth":
      needles.push("ADMIN_GOOGLE_FLOW_COOKIE_NAME");
      break;
    case "iriss_gcontacts_oauth":
      needles.push("GOOGLE_CONTACTS_OAUTH_COOKIE");
      break;
    case "pvb_*":
      needles.push("businessPartnerCookieName");
      break;
    case "(copy)":
      needles.push("to.cookies.set(cookie)");
      break;
    case "provin_staff_session":
      needles.push("STAFF_SESSION_COOKIE_NAME");
      break;
    case "provin_b2b_partner":
      needles.push("COOKIE_NAME");
      break;
    case "iriss_b2b_demo_session":
      needles.push("B2B_DEMO_SESSION_COOKIE");
      break;
    case "provin_admin_session":
      needles.push("COOKIE_NAME", "ADMIN_SESSION_COOKIE_NAME");
      break;
    default:
      needles.push(site.cookieRef);
      break;
  }
  const re =
    site.mechanism === "cookieStore.set"
      ? /cookieStore\.set\s*\(/g
      : /\.cookies\.set\s*\(/g;
  let best: { dist: number; opts: ParsedCookieOptions } | null = null;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    const before = src.slice(Math.max(0, m.index - 400), m.index);
  const after = src.slice(m.index, m.index + 400);
  const context = before + after;
    if (!needles.some((n) => context.includes(n))) continue;
    const opts = parseFirstCookieOptionsObject(src, m.index);
    if (!opts) continue;
    const dist = Math.min(...needles.map((n) => context.lastIndexOf(n)).filter((x) => x >= 0));
    if (!best || dist < best.dist) best = { dist, opts };
  }
  return best?.opts ?? null;
}

export function findCookieSetOptionBlocks(src: string, mechanism: CookieSetMechanism): ParsedCookieOptions[] {
  const re =
    mechanism === "cookieStore.set"
      ? /cookieStore\.set\s*\(/g
      : mechanism === "res.cookies.set"
        ? /\.cookies\.set\s*\(/g
        : null;
  if (!re) return [];
  const out: ParsedCookieOptions[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    const opts = parseFirstCookieOptionsObject(src, m.index);
    if (opts) out.push(opts);
  }
  return out;
}

export function evaluateServerSessionCookieOptions(
  opts: ParsedCookieOptions,
  ctx: { oauthFlow?: boolean },
): string[] {
  const violations: string[] = [];
  if (opts.httpOnly !== true) violations.push("httpOnly nav true");
  if (opts.secure !== true) violations.push("secure nav true vai production izteiksme");
  const ss = opts.sameSite ?? "";
  if (ss !== "lax" && ss !== "strict") violations.push(`sameSite ir "${ss}", gaidīts lax vai strict`);
  if (opts.path === undefined || opts.path === "") violations.push("trūkst path");
  if (opts.maxAge !== undefined) {
    const max = opts.maxAge;
    if (max === 0) return violations;
    const limit = ctx.oauthFlow ? 86_400 : 60 * 60 * 24 * 400;
    if (max < 0 || max > limit) violations.push(`maxAge ${max} ārpus saprātīga intervāla`);
  }
  return violations;
}

export function decodeSignedTokenPayloadB64(token: string): unknown | null {
  const part = token.split(".")[0];
  if (!part) return null;
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

const EMAIL_IN_PAYLOAD_RE = /@[a-z0-9.-]+\.[a-z]{2,}/i;

export function payloadContainsPlainEmail(payload: unknown): boolean {
  if (payload === null || typeof payload !== "object") return false;
  return Object.values(payload as Record<string, unknown>).some(
    (v) => typeof v === "string" && EMAIL_IN_PAYLOAD_RE.test(v),
  );
}

export function sessionCookieNamesLackHostPrefix(names: string[]): string[] {
  return names.filter((n) => !n.startsWith("__Host-") && !n.startsWith("__Secure-"));
}