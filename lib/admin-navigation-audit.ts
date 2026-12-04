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

/** Reģistrs NAV-001.. NAV-020 (saskaņā ar docs/audits/admin-navigacija.md). */
export const ADMIN_NAVIGATION_DEBT: readonly AdminNavigationDebtItem[] = [
  {
    id: "NAV-001",
    file: "app/admin/(dashboard)/dashboard/page.tsx",
    line: 1,
    problem: "Nav lapas metadata.title; manto saknes «Administrēšana | PROVIN».",
    impact: "PRO pasūtījumu saraksts cilnē nav atšķirams no citām PRO lapām bez zīmola precizējuma.",
    recommendation: "Pievienot title, piem. «Pasūtījumi | PROVIN».",
    resolution: "drošs",
    summary: "dashboard cilnes virsraksts",
  },
  {
    id: "NAV-002",
    file: "app/admin/(dashboard)/orders/[sessionId]/page.tsx",
    line: 1,
    problem: "Nav generateMetadata ar sesijas/VIN identifikatoru.",
    impact: "Vairāki atvērti PRO pasūtījumi ir vienādi cilnēs.",
    recommendation: "generateMetadata: īss ID (Stripe sesijas beigas, VIN pēdējie simboli) + «PROVIN».",
    resolution: "drošs",
    summary: "PRO pasūtījuma detaļu cilnes virsraksts",
  },
  {
    id: "NAV-003",
    file: "app/admin/iriss/pasutijumi/page.tsx",
    line: 1,
    problem: "Nav lapas metadata; manto «IRISS | Administrēšana».",
    impact: "IRISS pasūtījumu saraksts nav unikāli identificējams cilnē.",
    recommendation: "title «Pasūtījumi | IRISS».",
    resolution: "drošs",
    summary: "IRISS pasūtījumu saraksta cilne",
  },
  {
    id: "NAV-004",
    file: "app/admin/iriss/pasutijumi/[id]/page.tsx",
    line: 1,
    problem: "Nav generateMetadata (marka, klients vai iekšējais ID).",
    impact: "Vairāki redaktori vienlaikus ir vienādas cilnēs.",
    recommendation: "Dinamisks title no pasūtījuma pamata datiem.",
    resolution: "drošs",
    summary: "IRISS pasūtījuma redaktora cilne",
  },
  {
    id: "NAV-005",
    file: "app/admin/iriss/scan/page.tsx",
    line: 1,
    problem: "Radara maršruti (/scan, /scan/new, /scan/[id]) bez atsevišķa metadata.title.",
    impact: "Radara cilnes nav atšķiramas; manto vispārējo IRISS layout title.",
    recommendation: "«Radars | IRISS» sarakstam; detaļai + identifikators.",
    resolution: "drošs",
    summary: "IRISS Radara cilnes virsraksti",
  },
  {
    id: "NAV-006",
    file: "app/admin/iriss/sludinajumi/page.tsx",
    line: 1,
    problem: "Nav metadata.title.",
    impact: "Sludinājumu saraksts cilnē nav nosaukts.",
    recommendation: "«Sludinājumi | IRISS».",
    resolution: "drošs",
    summary: "IRISS sludinājumu cilne",
  },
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
    id: "NAV-009",
    file: "app/admin/iriss/pavadzimes/page.tsx",
    line: 8,
    problem: "title «Pavadzīmes» bez «| IRISS».",
    impact: "Nekonsekvents ar pārējām IRISS lapām.",
    recommendation: "«Pavadzīmes | IRISS».",
    resolution: "drošs",
    summary: "Pavadzīmju cilnes formats",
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
    id: "NAV-011",
    file: "app/admin/iriss/piedavajumi/[id]/page.tsx",
    line: 13,
    problem: "Statisks «Piedāvājums | IRISS» bez PD numura.",
    impact: "Vairāki PD redaktori vienādas cilnēs.",
    recommendation: "generateMetadata ar PD numuru vai auto etiķeti.",
    resolution: "drošs",
    summary: "Piedāvājuma detaļas cilne",
  },
  {
    id: "NAV-012",
    file: "app/admin/iriss/autoparks-v2/[id]/page.tsx",
    line: 18,
    problem: "«Auto kabinets | IRISS» bez numurzīmes vai VIN.",
    impact: "Vairāki autoparka kabineti nav atšķirami cilnēs.",
    recommendation: "Title ar reģistrācijas numuru (piem. ZZ999-9) vai VIN fragmentu.",
    resolution: "drošs",
    summary: "Autoparks v2 kabineta cilne",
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
    id: "NAV-014",
    file: "components/admin/IrissRouteLoadingBack.tsx",
    line: 13,
    problem: "Ielādes skeletā atpakaļ vienmēr uz /admin/iriss.",
    impact: "Tā pati kā NAV-013, kamēr serveris renderē lapu.",
    recommendation: "irissLoadingBackHref atvasīt vecāku sarakstu no pathname.",
    resolution: "drošs",
    summary: "IRISS loading atpakaļ",
  },
  {
    id: "NAV-015",
    file: "components/admin/mobile/AdminMobileChrome.tsx",
    line: 160,
    problem: "AdminMobileBackRow izmanto router.back() ja history.length > 1.",
    impact: "Jauna cilne bez vēstures var aizvērt admin vai aizvest ārā; atkarīgs no pārlūka.",
    recommendation: "Prioritāte fallbackHref (kā jau ja nav vēstures); apsvērt vienmēr saiti uz PRO_MOBILE_BACK parent.",
    resolution: "lēmums Claude/Nils",
    summary: "PRO Vairāk atpakaļ ar history.back",
  },
  {
    id: "NAV-016",
    file: "lib/admin-mobile-shell.ts",
    line: 93,
    problem: "PRO_MOBILE_BACK_PATHS nav /admin/izsolu-arhivs un /admin/atras-vertesanas.",
    impact: "Telefonā PRO šīm lapām nav «‹ Atpakaļ» rindas no čaulas (atšķirībā no partneri, statistika).",
    recommendation: "Pievienot sarakstam vai lapām savu AdminDashboardHeaderWithMenu ar mobileBackHref.",
    resolution: "drošs",
    summary: "PRO mobilā atpakaļ trūkstošie maršruti",
  },
  {
    id: "NAV-017",
    file: "app/admin/(dashboard)/pretrunu-statistika/page.tsx",
    line: 7,
    problem: "Maršruts /admin/pretrunu-statistika neatbilst nevienam AdminSidebar match.",
    impact: "Desktop sānjoslā nekas nav aktīvs; operators nezin, kurā sadaļā ir.",
    recommendation: "Paplašināt Statistika match vai atsevišķs izvēlnes punkts.",
    resolution: "lēmums Claude/Nils",
    summary: "Pretrunu statistika aktīvā izvēlne",
  },
  {
    id: "NAV-018",
    file: "components/admin/IrissAdminSidebarNav.tsx",
    line: 38,
    problem: "Novecojis komponents ar saiti uz /admin/iriss/autoparks; UI vairs nelieto.",
    impact: "Ja atgrieztos lietojumā, ved uz redirect uz v2; mulsina auditu.",
    recommendation: "Dzēst vai atjaunināt uz autoparks-v2; testā fiksēt «nav importēts».",
    resolution: "drošs",
    summary: "Miris IrissAdminSidebarNav",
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
  {
    id: "NAV-020",
    file: "app/admin/(dashboard)/atras-vertesanas/[id]/page.tsx",
    line: 1,
    problem: "Ātrā vērtējuma detaļa bez metadata ar peek ID/VIN.",
    impact: "Vairāki ātrās pārbaudes cilnes vienādas.",
    recommendation: "generateMetadata ar VIN fragmentu vai ieraksta ID.",
    resolution: "drošs",
    summary: "Ātrās vērtēšanas detaļas cilne",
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