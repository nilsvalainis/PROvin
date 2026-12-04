import { readFileSync, readdirSync } from "fs";
import { join } from "path";
import { INDEXABLE_PUBLIC_PATHS } from "@/lib/seo-public-paths";
import { buildSiteRailSections } from "@/lib/site-rail-sections";
import { proMenuCatalog, irissMenuCatalog } from "@/lib/admin-menu-catalog";
import { IRISS_MOBILE_MENU_ITEMS } from "@/lib/iriss-mobile-menu";
import { adminSearchSectionRecords } from "@/lib/admin-global-search";

const REPO_ROOT = join(__dirname, "..");

/** Ceļi, kas next.config `redirects` atrisina uz derīgu lapu (bez app/page.tsx saknes). */
export const KNOWN_CONFIG_REDIRECT_PATHS = new Set([
  "/faq",
  "/about",
  "/samples",
  "/paraugi",
  "/pakalpojumi",
  "/par-mums",
  "/blogs",
  "/biezi-jautajumi",
  "/vin-koda-parbaude",
  "/lietosanas-noteikumi",
  "/privatuma-politika",
  "/blog",
  "/kontakti",
]);

/** Publiskie ceļi ar middleware rewrite (nav tieša page.tsx zem prefiksa). */
export const KNOWN_LOCALE_REWRITE_PREFIXES = ["/izvele/", "/atskaite/"] as const;

function walkApp(dir: string, acc: string[] = []): string[] {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name);
    if (ent.isDirectory()) walkApp(p, acc);
    else if (/^page\.(tsx|ts|jsx|js)$/.test(ent.name) || /^route\.(tsx|ts|js)$/.test(ent.name)) acc.push(p);
  }
  return acc;
}

/** App Router lapu maršrutu paraugi (`:locale`, `:token`, …). */
export function collectAppPageRoutePatterns(root = join(REPO_ROOT, "app")): string[] {
  const patterns = new Set<string>();
  for (const file of walkApp(root)) {
    const rel = file.slice(root.length + 1).replace(/\\/g, "/");
    const isPage = /\/page\.(tsx|ts|jsx|js)$/.test(rel);
    if (!isPage) continue;
    const seg = rel.replace(/\/page\.(tsx|ts|jsx|js)$/, "");
    const parts = seg
      .split("/")
      .filter(Boolean)
      .map((p) => {
        if (p.startsWith("(") && p.endsWith(")")) return null;
        if (p === "[locale]") return ":locale";
        if (p.startsWith("[") && p.endsWith("]")) return `:${p.slice(1, -1)}`;
        return p;
      })
      .filter((p): p is string => Boolean(p));
    patterns.add(parts.length ? `/${parts.join("/")}` : "/");
  }
  return [...patterns].sort();
}

function compileRoutePattern(pattern: string): RegExp {
  const body = pattern
    .split("/")
    .filter((s) => s.length > 0)
    .map((seg) => (seg.startsWith(":") ? "[^/]+" : seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
    .join("/");
  return new RegExp(`^/${body}$`);
}

export function pathnameMatchesAppRoute(pathname: string, patterns: readonly string[]): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  return patterns.some((pat) => compileRoutePattern(pat).test(path));
}

export function stripLinkToPathname(href: string): string | null {
  const raw = href.trim();
  if (!raw || raw.startsWith("#") || raw.startsWith("mailto:") || raw.startsWith("tel:")) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return null;
  const noQuery = raw.split(/[?#]/)[0] ?? raw;
  if (!noQuery.startsWith("/")) return null;
  return noQuery.replace(/\/+$/, "") || "/";
}

/** Galvenā publiskā navigācija (sliede + kājene, bez lokales prefiksa - next-intl). */
export function collectMainPublicNavHrefs(): string[] {
  const rail = buildSiteRailSections("/").map((s) => s.href.split(/[?#]/)[0] ?? s.href);
  const footerOnly = [
    "/vin-koda-parbaude",
    "/lietosanas-noteikumi",
    "/privatuma-politika",
  ];
  const all = [...rail, ...footerOnly].map((h) => (h === "/" ? "/" : h.replace(/\/+$/, "") || "/"));
  return [...new Set(all)];
}

function hrefsFromAdminSidebarSource(): string[] {
  const src = readFileSync(join(REPO_ROOT, "components/admin/AdminSidebar.tsx"), "utf8");
  const hrefs = new Set<string>();
  const re = /href:\s*"(\/admin[^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) hrefs.add(m[1]!);
  hrefs.add("/admin/dashboard");
  hrefs.add("/admin/iriss/pasutijumi");
  return [...hrefs];
}

/** PRO + IRISS admin izvēlnes un meklēšanas href (bez query). */
export function collectAdminNavHrefs(): string[] {
  const set = new Set<string>();
  for (const h of hrefsFromAdminSidebarSource()) set.add(stripLinkToPathname(h) ?? h);
  for (const item of proMenuCatalog()) {
    if (item.href) set.add(stripLinkToPathname(item.href) ?? item.href);
  }
  for (const item of irissMenuCatalog([], true, { autoparksV2Visible: true })) {
    if (item.href) set.add(stripLinkToPathname(item.href) ?? item.href);
  }
  for (const item of IRISS_MOBILE_MENU_ITEMS) set.add(stripLinkToPathname(item.href) ?? item.href);
  for (const rec of adminSearchSectionRecords()) set.add(stripLinkToPathname(rec.href) ?? rec.href);
  return [...set].sort();
}

export function publicNavPathResolves(pathname: string, pagePatterns: readonly string[]): boolean {
  if (pathname === "/") return pagePatterns.includes("/:locale");
  if (KNOWN_CONFIG_REDIRECT_PATHS.has(pathname)) return true;
  for (const prefix of KNOWN_LOCALE_REWRITE_PREFIXES) {
    if (pathname.includes(prefix)) return true;
  }
  if (pathnameMatchesAppRoute(`/:locale${pathname}`, pagePatterns)) return true;
  return pathnameMatchesAppRoute(pathname, pagePatterns);
}

export function adminNavPathResolves(pathname: string, pagePatterns: readonly string[]): boolean {
  return pathnameMatchesAppRoute(pathname, pagePatterns);
}

export function sitemapPathsHaveLocalePages(pagePatterns: readonly string[]): { path: string; expected: string; ok: boolean }[] {
  return INDEXABLE_PUBLIC_PATHS.map(({ path }) => {
    const expected = path === "" ? "/:locale" : `/:locale${path}`;
    return { path, expected, ok: pagePatterns.includes(expected) };
  });
}