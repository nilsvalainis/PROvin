/**
 * Krāsu kontrasta audits (WCAG 2.x). Nav jaunu atkarību; izmanto contrast-on-black.ts.
 * 1. solis: tikai dokumentācija un it.todo parādi, UI nemaina.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { contrastRatio, BRAND_ACCENT_HEX, ACCENT_ON_BLACK_HEX } from "./contrast-on-black";

export type ContrastArea = "publiska" | "pro-admin" | "iriss" | "b2b";
export type ContrastRole =
  | "text"
  | "large"
  | "ui"
  | "placeholder"
  | "disabled"
  | "focus"
  | "status"
  | "token-dup";

export type ContrastStatus = "droši" | "lēmums Claude/Nils";

export interface ColorContrastFinding {
  id: string;
  area: ContrastArea;
  file: string;
  line: number;
  foreground: string;
  background: string;
  ratio: number;
  minRatio: number;
  role: ContrastRole;
  problem: string;
  recommendation: string;
  status: ContrastStatus;
}

const ROOT = process.cwd();

export function thresholdForRole(role: ContrastRole): number {
  if (role === "large") return 3;
  if (role === "text" || role === "placeholder") return 4.5;
  return 3;
}

function expandHex(hex: string): string {
  const h = hex.replace("#", "").trim();
  if (h.length === 3) return `#${[...h].map((c) => c + c).join("")}`;
  return `#${h}`;
}

function parseRgbAlpha(raw: string): { r: number; g: number; b: number; a: number } | null {
  const m = raw
    .trim()
    .match(
      /^rgba?\(\s*([\d.]+)(?:[,\s]+)([\d.]+)(?:[,\s]+)([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i,
    );
  if (!m) return null;
  return {
    r: Number(m[1]),
    g: Number(m[2]),
    b: Number(m[3]),
    a: m[4] === undefined ? 1 : Number(m[4]),
  };
}

/** Daļēji caurspīdīga priekšplāna krāsa uz necaurspīdīga fona (vienkāršots stacks). */
export function compositeForegroundOnBg(fg: string, bg: string): string {
  const fgRgb = parseRgbAlpha(fg);
  if (!fgRgb) return expandHex(fg);
  const bgHex = expandHex(bg);
  const br = parseInt(bgHex.slice(1, 3), 16);
  const bgG = parseInt(bgHex.slice(3, 5), 16);
  const bb = parseInt(bgHex.slice(5, 7), 16);
  const a = fgRgb.a;
  const r = Math.round(fgRgb.r * a + br * (1 - a));
  const g = Math.round(fgRgb.g * a + bgG * (1 - a));
  const b = Math.round(fgRgb.b * a + bb * (1 - a));
  return `#${[r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}

/** Stikla virsma: RGBA slānis uz bāzes krāsas (bez blur). */
export function glassEffectiveBg(glassRgba: string, baseHex: string): string {
  const layer = parseRgbAlpha(glassRgba);
  if (!layer) return expandHex(baseHex);
  return compositeForegroundOnBg(glassRgba, baseHex);
}

/** Elements ar opacity pret lapas fonu (disabled CTA lasāmība pret fona). */
export function compositeElementOnPage(
  fg: string,
  elementBg: string,
  elementOpacity: number,
  pageBg: string,
): { textOnPage: string; elementOnPage: string } {
  const blend = (top: string, bottom: string, a: number) => {
    const f = hexToTuple(expandHex(top));
    const b = hexToTuple(expandHex(bottom));
    return `#${f.map((v, i) => Math.round(v * a + b[i]! * (1 - a)).toString(16).padStart(2, "0")).join("")}`;
  };
  const elementOnPage = blend(elementBg, pageBg, elementOpacity);
  const textOnElement = expandHex(fg);
  const textOnPage = blend(textOnElement, elementOnPage, elementOpacity);
  return { textOnPage, elementOnPage };
}

function hexToTuple(hex: string): [number, number, number] {
  const h = expandHex(hex).slice(1);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function measurePair(foreground: string, background: string): number {
  const fg =
    foreground.includes("rgb") ? compositeForegroundOnBg(foreground, background) : expandHex(foreground);
  const bg = expandHex(background);
  return Math.round(contrastRatio(fg, bg) * 100) / 100;
}

type RawFinding = Omit<ColorContrastFinding, "ratio" | "minRatio">;

function finalize(raw: RawFinding): ColorContrastFinding {
  const minRatio = raw.role === "token-dup" ? 0 : thresholdForRole(raw.role);
  const ratio =
    raw.role === "token-dup" ? 0 : measurePair(raw.foreground, raw.background);
  return {
    ...raw,
    minRatio,
    ratio,
  };
}

/** Rokas kurēti pāri + kompozīti (stikls, placeholder). */
const RAW_FINDINGS: RawFinding[] = [
  {
    id: "CON-001",
    area: "publiska",
    file: "lib/contrast-on-black.ts",
    line: 2,
    foreground: BRAND_ACCENT_HEX,
    background: "#121418",
    role: "text",
    problem: "Zīmola akcents #0066FF kā parasts teksts uz --site-body-bg (#121418) ir <4,5:1 (auditā ~3,81:1).",
    recommendation:
      "Turēt public-a11y.css (#3d8bff) tumšajā tēmā; jaunām accent teksta vietām lietot ACCENT_ON_BLACK_HEX vai baltu/pilnu ink.",
    status: "droši",
  },
  {
    id: "CON-002",
    area: "publiska",
    file: "app/[locale]/public-a11y.css",
    line: 38,
    foreground: ACCENT_ON_BLACK_HEX,
    background: "#121418",
    role: "text",
    problem: "Kompensācijas akcents tumšajā tēmā.",
    recommendation: "Neatgriezeniski mainīt --color-provin-accent (#0066FF) aizpildījumam; tikai teksta override.",
    status: "droši",
  },
  {
    id: "CON-003",
    area: "publiska",
    file: "app/globals.css",
    line: 20,
    foreground: "#86868b",
    background: "#121418",
    role: "text",
    problem: "Token --color-provin-muted / --color-apple-subtle sekundārajam tekstam tumšajā tēmā (šobrīd ≥4,5:1).",
    recommendation: "Jaunām sekundārām rindkopām lietot tokenu, ne jaunu pelēku hex.",
    status: "droši",
  },
  {
    id: "CON-004",
    area: "publiska",
    file: "app/[locale]/design-direction-theme.css",
    line: 353,
    foreground: "rgb(255 255 255 / 0.38)",
    background: glassEffectiveBg("rgb(255 255 255 / 0.035)", "#030304"),
    role: "text",
    problem:
      "Kicker (.demo-design-dir__kicker) 38 % baltais uz --dd-surface virs #030304 (~3,5:1, <4,5:1).",
    recommendation: "Pacelt kicker opacity (≥0,55) vai tumšāku virsmu; 10px uppercase joprojām prasa 4,5:1.",
    status: "lēmums Claude/Nils",
  },
  {
    id: "CON-005",
    area: "publiska",
    file: "app/globals.css",
    line: 426,
    foreground: "rgb(226 232 240 / 0.36)",
    background: "#0a0a0c",
    role: "placeholder",
    problem: "Hero pasūtījuma placeholder focus režīmā uz tumša kartes fona.",
    recommendation: "Placeholder ≥4,5:1 pret lauka fonu vai ≥3:1 ja eksplicīti large; pacelt alpha uz ~0,5+.",
    status: "lēmums Claude/Nils",
  },
  {
    id: "CON-006",
    area: "publiska",
    file: "app/globals.css",
    line: 420,
    foreground: "rgb(229 231 235 / 0.7)",
    background: "#0a0a0c",
    role: "text",
    problem: "Hero ievades teksts focus-within režīmā (70 % gaišums) uz tumša fona (auditā ≥4,5:1).",
    recommendation: "Regression: nevērtēt alpha zem 0,7 bez pārbaudes.",
    status: "droši",
  },
  {
    id: "CON-007",
    area: "publiska",
    file: "app/globals.css",
    line: 524,
    foreground: compositeElementOnPage("#ffffff", BRAND_ACCENT_HEX, 0.6, "#121418").textOnPage,
    background: compositeElementOnPage("#ffffff", BRAND_ACCENT_HEX, 0.6, "#121418").elementOnPage,
    role: "disabled",
    problem: "CTA disabled ar opacity 0,6 pret lapas fonu (#121418); UI komponentei ≥3:1.",
    recommendation: "WCAG disabled izņēmums; vizuāli atšķir disabled no aktīvā (ne tikai opacity).",
    status: "droši",
  },
  {
    id: "CON-008",
    area: "pro-admin",
    file: "app/admin/admin-ios-theme.css",
    line: 53,
    foreground: "#8e8e93",
    background: "#ffffff",
    role: "text",
    problem: "--admin-ios-gray sekundāram tekstam uz balta (tipiski ~3,9:1).",
    recommendation: "Admin sekundāram tekstam #6b7280 vai #636366; saskaņot ar --admin-field-placeholder.",
    status: "lēmums Claude/Nils",
  },
  {
    id: "CON-009",
    area: "pro-admin",
    file: "app/admin/admin-ios-theme.css",
    line: 113,
    foreground: "#6b7280",
    background: "#ffffff",
    role: "placeholder",
    problem: "--admin-field-placeholder gaišajā PRO tēmā.",
    recommendation: "Ja ≥4,5:1, atzīmēt kā paraugu; citādi #64748b.",
    status: "droši",
  },
  {
    id: "CON-010",
    area: "pro-admin",
    file: "app/globals.css",
    line: 1291,
    foreground: "#94a3b8",
    background: "#ffffff",
    role: "placeholder",
    problem: ":root --admin-field-placeholder admin pasūtījuma lapā (ārpus ios-theme override).",
    recommendation: "Vienot ar ios-theme #6b7280 vai pacelt kontrastu.",
    status: "lēmums Claude/Nils",
  },
  {
    id: "CON-011",
    area: "pro-admin",
    file: "app/globals.css",
    line: 1306,
    foreground: "#a1a1aa",
    background: "#3f3f46",
    role: "placeholder",
    problem: ".admin-order-page.dark placeholder uz --admin-field-bg.",
    recommendation: "Tumšajā režīmā placeholder #d4d4d8 vai ≥4,5:1 pret #3f3f46.",
    status: "lēmums Claude/Nils",
  },
  {
    id: "CON-012",
    area: "pro-admin",
    file: "app/admin/mobile/pages-glass.css",
    line: 117,
    foreground: "#a2a6ad",
    background: glassEffectiveBg("rgba(255, 255, 255, 0.34)", "#eef0f3"),
    role: "placeholder",
    problem: "PRO telefons: --amx-soft placeholder uz --amx-glass2 (aprēķināts fons bez blur).",
    recommendation: "Gaišā stiklā placeholder #6b6f77 vai tumšāks soft tokens.",
    status: "lēmums Claude/Nils",
  },
  {
    id: "CON-013",
    area: "pro-admin",
    file: "app/admin/mobile/pages-glass.css",
    line: 117,
    foreground: "#62646b",
    background: glassEffectiveBg("rgba(255, 255, 255, 0.04)", "#0c0c0e"),
    role: "placeholder",
    problem: "PRO telefons tumšais: --amx-soft placeholder uz --amx-glass2.",
    recommendation: "Pacelt --amx-soft tumšajā režīmā uz ~#9b9da4 līmeni vai placeholder atsevišķu tokenu.",
    status: "lēmums Claude/Nils",
  },
  {
    id: "CON-014",
    area: "pro-admin",
    file: "app/admin/mobile/glass.css",
    line: 118,
    foreground: compositeElementOnPage(
      "#16171a",
      glassEffectiveBg("rgba(255, 255, 255, 0.52)", "#eef0f3"),
      0.45,
      "#eef0f3",
    ).textOnPage,
    background: compositeElementOnPage(
      "#16171a",
      glassEffectiveBg("rgba(255, 255, 255, 0.52)", "#eef0f3"),
      0.45,
      "#eef0f3",
    ).elementOnPage,
    role: "disabled",
    problem: ".amx-btn disabled opacity 0,45 pret amx-surface fonu.",
    recommendation: "Disabled: fiksētas krāsas vai opacity ≥0,55; atsevišķs --amx-disabled-* tokens.",
    status: "lēmums Claude/Nils",
  },
  {
    id: "CON-015",
    area: "pro-admin",
    file: "app/admin/mobile/menu-grid.css",
    line: 273,
    foreground: compositeElementOnPage("#000000", "#ffffff", 0.4, "#ffffff").textOnPage,
    background: compositeElementOnPage("#000000", "#ffffff", 0.4, "#ffffff").elementOnPage,
    role: "disabled",
    problem: ".menu-edit-btn:disabled opacity 0,4 (pret balto lapas fonu).",
    recommendation: "Ja kontrasts <3:1 pret fonu, izmantot pelēku tekstu bez ekstremas opacity.",
    status: "lēmums Claude/Nils",
  },
  {
    id: "CON-016",
    area: "iriss",
    file: "app/admin/iriss-tokens.css",
    line: 16,
    foreground: "#8e8e93",
    background: "#ffffff",
    role: "text",
    problem: "--iriss-ink-3 / --iriss-mute uz --iriss-surface (gaišais).",
    recommendation: "IRISS admin: sekundāram tekstam #636366+; jau daļēji labots admin-iriss --ink3.",
    status: "lēmums Claude/Nils",
  },
  {
    id: "CON-017",
    area: "iriss",
    file: "app/admin/admin-iriss-theme.css",
    line: 18,
    foreground: "#63686f",
    background: "#f4f5f8",
    role: "text",
    problem: "--ink3 pēc j68 labojuma uz --s2 (gaišais).",
    recommendation: "Regression: turēt ≥4,5:1; neatgriezt #9a9faa.",
    status: "droši",
  },
  {
    id: "CON-018",
    area: "iriss",
    file: "app/admin/admin-iriss-theme.css",
    line: 133,
    foreground: "#8b8c95",
    background: "#1f1f24",
    role: "text",
    problem: "--ink3 tumšajā IRISS tēmā uz --s2.",
    recommendation: "Regression tests j68; nevērtēt --ink3 leju.",
    status: "droši",
  },
  {
    id: "CON-019",
    area: "iriss",
    file: "app/admin/iriss-tokens.css",
    line: 102,
    foreground: "#1c1c1e",
    background: "#ffffff",
    role: "status",
    problem: ".iriss-pill: nozīme puntī, teksts --iriss-ink (ne tikai krāsā).",
    recommendation: "Saglabāt šo paraugu statusiem; semantiskās krāsas tikai --iriss-dot.",
    status: "droši",
  },
  {
    id: "CON-020",
    area: "iriss",
    file: "app/admin/admin-iriss-theme.css",
    line: 46,
    foreground: "#a86400",
    background: "#fffbeb",
    role: "ui",
    problem: "--warn uz --warn-soft (chip/brīdinājums), UI robeža 3:1.",
    recommendation: "Regression ≥3:1; ja teksts chip iekšā parastā izmērā, lietot tumšāku --warn.",
    status: "droši",
  },
  {
    id: "CON-021",
    area: "b2b",
    file: "app/globals.css",
    line: 2866,
    foreground: "#a1a1aa",
    background: "#121418",
    role: "large",
    problem: "Partneru hero (.b2b-h1 .is-grey) pelēkais akcents uz tumša fona (liels teksts ≥3:1).",
    recommendation: "Regression; B2B fona gradienta maiņā pārbaudīt vēlreiz.",
    status: "droši",
  },
  {
    id: "CON-022",
    area: "b2b",
    file: "app/globals.css",
    line: 2885,
    foreground: "#d4d4d8",
    background: "#121418",
    role: "text",
    problem: ".b2b-lead ievadle teksts.",
    recommendation: "Parasti OK; regression pārbaudīt, ja fons mainās uz gaišāku gradientu.",
    status: "droši",
  },
  {
    id: "CON-023",
    area: "b2b",
    file: "app/globals.css",
    line: 2925,
    foreground: "#5c9dff",
    background: "#121418",
    role: "focus",
    problem: ".b2b-quote-btn:focus-visible outline (UI komponente).",
    recommendation: "Focus gredzenam ≥3:1 pret adjacent fonu; ja nepietiek, #7db3ff.",
    status: "droši",
  },
  {
    id: "CON-026",
    area: "publiska",
    file: "components/home/v6/hero-v6.module.css",
    line: 113,
    foreground: "#a1a1aa",
    background: "@theme",
    role: "token-dup",
    problem:
      "Hardcoded #a1a1aa (zinc-400) publiskajā hero CSS, kamēr @theme jau ir --color-provin-muted (#86868b) un citi ink tokeni (~23 trāpījumi skenējumā).",
    recommendation: "Centralizēt sekundāro tekstu tokenā; ne jaunus pelēkus hex.",
    status: "lēmums Claude/Nils",
  },
  {
    id: "CON-024",
    area: "publiska",
    file: "app/globals.css",
    line: 10,
    foreground: "#3d7fd0",
    background: "#fafbfc",
    role: "text",
    problem: "--color-provin-accent-muted uz --color-provin-surface (gaišs režīms / M7b).",
    recommendation: "Links uz gaiša: pārbaudīt 4,5:1; iespējams #0052cc vai tumšāks muted.",
    status: "lēmums Claude/Nils",
  },
  {
    id: "CON-025",
    area: "publiska",
    file: "app/globals.css",
    line: 966,
    foreground: "#0066ff",
    background: "@theme",
    role: "token-dup",
    problem:
      "2. solis: publiskās vietas un IRISS #8e8e93 → tokeni; admin #0066ff atstāts (#007aff). Atlikušie #0066ff gradientos/globals — turpmākais solis.",
    recommendation: "Pārējie #0066ff tikai ja konteksts publisks; admin — nē.",
    status: "droši",
  },
];

/** Pāri, kuriem ratio < minRatio un nav «droši» dokumentēta izņēmuma. */
export function isContrastDebt(f: ColorContrastFinding): boolean {
  if (f.status === "droši") return false;
  if (f.role === "token-dup") return true;
  return f.ratio < f.minRatio;
}

export const COLOR_CONTRAST_FINDINGS: ColorContrastFinding[] = RAW_FINDINGS.map((r) => {
  const item = finalize(r);
  return item;
});

export const COLOR_CONTRAST_KNOWN_DEBT_COUNT = COLOR_CONTRAST_FINDINGS.filter(isContrastDebt).length;

const TOKEN_CANONICAL: Record<string, string> = {
  "#0066ff": "@theme --color-provin-accent (app/globals.css)",
  "#86868b": "@theme --color-provin-muted / --color-apple-subtle",
  "#1d1d1f": "@theme --color-provin-ink / --color-apple-text",
  "#8e8e93": "--iriss-ink-3 (app/admin/iriss-tokens.css)",
  "#a1a1aa": "Tailwind zinc-400 / bieži sekundārs teksts",
  "#f26522": "--iriss-brand",
};

const SCAN_GLOBS = [
  "app/globals.css",
  "app/[locale]/design-direction-theme.css",
  "app/[locale]/public-a11y.css",
  "app/admin/admin-ios-theme.css",
  "app/admin/admin-iriss-theme.css",
  "app/admin/iriss-tokens.css",
  "app/admin/mobile/glass.css",
  "app/admin/mobile/pages-glass.css",
  "components/home/v6/hero-v6.module.css",
];

export interface HexDuplicateHit {
  hex: string;
  token: string;
  file: string;
  line: number;
}

export function scanHardcodedHexDuplicates(): HexDuplicateHit[] {
  const hits: HexDuplicateHit[] = [];
  const hexRe = /#([0-9a-fA-F]{3,8})\b/g;
  for (const rel of SCAN_GLOBS) {
    const full = join(ROOT, rel);
    let text: string;
    try {
      text = readFileSync(full, "utf8");
    } catch {
      continue;
    }
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      if (line.trim().startsWith("/*") || line.includes("--color-") || line.includes("--iriss-")) {
        /* token definīcijās hex ir OK */
        if (/:\s*#/.test(line) && (line.includes("--") || line.includes("@theme"))) continue;
      }
      for (const m of line.matchAll(hexRe)) {
        const raw = m[1]!;
        const norm =
          raw.length === 3
            ? `#${[...raw].map((c) => c + c).join("")}`.toLowerCase()
            : `#${raw.slice(0, 6)}`.toLowerCase();
        const token = TOKEN_CANONICAL[norm];
        if (!token) continue;
        if (line.includes(norm.slice(1)) && line.includes("--")) continue;
        hits.push({ hex: norm, token, file: rel, line: i + 1 });
      }
    }
  }
  return hits;
}

export function runColorContrastAudit(): {
  findings: ColorContrastFinding[];
  debtCount: number;
  failing: ColorContrastFinding[];
  hexDuplicates: HexDuplicateHit[];
} {
  const findings = COLOR_CONTRAST_FINDINGS;
  const failing = findings.filter((f) => f.ratio < f.minRatio);
  const hexDuplicates = scanHardcodedHexDuplicates();
  return {
    findings,
    debtCount: COLOR_CONTRAST_KNOWN_DEBT_COUNT,
    failing,
    hexDuplicates,
  };
}

export function formatFindingRow(f: ColorContrastFinding): string {
  const flag = f.ratio < f.minRatio ? "zem" : "OK";
  return `| ${f.id} | ${f.area} | ${f.file}:${f.line} | ${f.foreground} | ${f.background} | ${f.ratio}:1 (min ${f.minRatio}) ${flag} | ${f.role} | ${f.problem} | ${f.recommendation} | ${f.status} |`;
}