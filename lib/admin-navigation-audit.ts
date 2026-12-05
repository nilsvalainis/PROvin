/**
 * Admin navigācijas un cilnes virsrakstu audits (dokuments: docs/audits/admin-navigacija.md).
 * Tikai lasīšana un guard testi - produkta uzvedību nemaina.
 */
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { ADMIN_NAV_GROUPS } from "@/components/admin/AdminSidebar";

export type AdminNavDebtResolution = "drošs" | "lēmums Claude/Nils";

export type AdminNavigationDebtItem = {
  id: string;
  file: string;
  line: number;
  problem: string;
  impact: string;
  recommendation: string;
  resolution: AdminNavDebtResolution;
  /** Īss apakšvirsraksts vitest it.todo */
  summary: string;
};

/** Atvērtie parādi (docs/audits/admin-navigacija.md). NAV-001..006, 009, 011, 012, 014..016, 018, 020 salaboti 2. solī. */
export const ADMIN_NAVIGATION_DEBT: readonly AdminNavigationDebtItem[] = [
  {
    id: "NAV-007",
    file: "app/admin/(dashboard)/izmaksas/page.tsx",
    line: 6,
    problem: "PRO WEB/B2B lapās title bieži bez «| PROVIN» (piem. «Izmaksas», «Statistika», «Partneri»).",
    impact: "Neatbilst audits kritērijam PRO zonai; grūtāk atšķirt no citām cilnēm.",
    recommendation: "Vienots PRO šablons «{Lapa} | PROVIN» (izņemot apzinātu PRO apakšbrandu).",
    resolution: "lēmums Claude/Nils",
    summary: "PRO lapu zīmola suffikss",
  },
  {
    id: "NAV-008",
    file: "app/admin/(dashboard)/partneri/page.tsx",
    line: 10,
    problem: "B2B sadaļas title bez «PROVIN» (Partneri, Rēķini, B2B statistika, Demo dīleri).",
    impact: "B2B audit prasa tikai «PROVIN», ne «B2B» atsevišķi.",
    recommendation: "«Partneri | PROVIN» u.c.; partnera detaļā - uzņēmuma nosaukums + PROVIN.",
    resolution: "lēmums Claude/Nils",
    summary: "B2B cilņu zīmols PROVIN",
  },
  {
    id: "NAV-010",
    file: "app/admin/iriss/layout.tsx",
    line: 19,
    problem: "Layout title «IRISS | Administrēšana», bet lapas lieto «{Nosaukums} | IRISS».",
    impact: "Vienots pārlūka title šablons IRISS nav skaidrs (secība un vārds Administrēšana).",
    recommendation: "Saskaņot layout noklusējumu ar lapu šablonu vai dokumentēt izņēmumus.",
    resolution: "lēmums Claude/Nils",
    summary: "IRISS title secība",
  },
  {
    id: "NAV-013",
    file: "components/admin/mobile/AdminMobileChrome.tsx",
    line: 52,
    problem: "IRISS AdminMobileTopBar noklusējuma backHref ir /admin/iriss, ne sadaļas saraksts.",
    impact: "No detaļas (piem. piedāvājums, iestatījumi) atpakaļ ved uz izvēlni, ne uz Pasūtījumi/Piedāvājumi sarakstu.",
    recommendation: "backHref pēc maršruta prefiksa vai obligāti norādīt katrā ekrānā (kā pasūtījumu redaktorā).",
    resolution: "lēmums Claude/Nils",
    summary: "IRISS mobilā atpakaļ noklusējums",
  },
  {
    id: "NAV-019",
    file: "app/admin/(dashboard)/konsultacijas/page.tsx",
    line: 1,
    problem: "Maršruts nav AdminSidebar, bet ir ProMobileMenuHome un pasūtījumu tabula (PROVIN SELECT).",
    impact: "Navigācija tikai caur saiti/ meklēšanu; bez metadata un bez mobilā back saraksta (ir PRO_MOBILE_BACK_PATHS).",
    recommendation: "Apzināts - vai atgriezt izvēlnē, vai metadata + virsraksta konsekvence.",
    resolution: "lēmums Claude/Nils",
    summary: "Konsultācijas ārpus sānjoslas",
  },
] as const;

export const ADMIN_NAVIGATION_KNOWN_DEBT_COUNT = ADMIN_NAVIGATION_DEBT.length;

/** Zināmi admin redirecti next.config (nav page.tsx avota maršrutam). */
export const ADMIN_NAV_KNOWN_REDIRECTS: readonly { source: string; destination: string }[] = [
  { source: "/admin/pkd-rekins", destination: "/admin/commission-invoice" },
];

export function normalizeAdminHref(href: string): string {
  const t = href.trim().replace(/\/+$/, "");
  return t || "/";
}

/** No app/admin lapas page.tsx ceļa uz publisko /admin/... href. */
export function adminPageFileToHref(pageFilePath: string, adminAppDir = path.join(process.cwd(), "app/admin")): string {
  const dir = path.dirname(pageFilePath);
  const rel = path.relative(adminAppDir, dir);
  const segments = rel.split(path.sep).filter((seg) => !(seg.startsWith("(") && seg.endsWith(")")));
  if (segments.length === 0 || segments[0] === ".") return "/admin";
  return `/admin/${segments.join("/")}`.replace(/\/+$/, "");
}

/** Visi admin lapu href no failu sistēmas (bez API). */
export function listAdminAppPageHrefs(adminAppDir = path.join(process.cwd(), "app/admin")): string[] {
  const files: string[] = [];
  function walk(d: string) {
    if (!existsSync(d)) return;
    for (const ent of readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.name === "page.tsx") files.push(full);
    }
  }
  walk(adminAppDir);
  return [...new Set(files.map((f) => adminPageFileToHref(f, adminAppDir)))].sort();
}

/** Sānjoslas (un tikai tur definēto) item href no ADMIN_NAV_GROUPS. */
export function collectAdminSidebarNavHrefs(
  groups: ReadonlyArray<{ items: ReadonlyArray<{ href: string }> }> = ADMIN_NAV_GROUPS,
): string[] {
  const set = new Set<string>();
  for (const g of groups) {
    for (const it of g.items) set.add(normalizeAdminHref(it.href));
  }
  return [...set].sort();
}

/** Sidebar href, kam nav tieša page.tsx (izņemot zināmos redirect avotus). */
export function sidebarHrefsMissingAdminPage(
  sidebarHrefs: readonly string[],
  pageHrefs: readonly string[],
  knownRedirectSources: readonly string[] = ADMIN_NAV_KNOWN_REDIRECTS.map((r) => r.source),
): string[] {
  const pages = new Set(pageHrefs.map(normalizeAdminHref));
  const redirects = new Set(knownRedirectSources.map(normalizeAdminHref));
  return sidebarHrefs.filter((h) => !pages.has(h) && !redirects.has(h));
}