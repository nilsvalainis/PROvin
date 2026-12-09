/**
 * 2. solis: droša tokenizācija — tikai identiska hex vērtība tajā pašā tēmā.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BRAND_ACCENT_HEX } from "./contrast-on-black";
import {
  COLOR_CONTRAST_FINDINGS,
  measurePair,
  type ColorContrastFinding,
} from "./color-contrast-audit";

const ROOT = process.cwd();

export type ThemeScope = "publiska" | "pro-admin" | "iriss" | "b2b";

/** Kanoniskās vērtības @theme (app/globals.css) — publiskais pamats. */
export const PUBLIC_THEME_HEX: Record<string, string> = {
  "--color-provin-accent": "#0066ff",
  "--color-provin-ink": "#1d1d1f",
  "--color-apple-text": "#1d1d1f",
  "--color-provin-muted": "#86868b",
  "--color-apple-subtle": "#86868b",
  "--color-provin-accent-soft": "#e8f2fc",
};

/** :root IRISS tokeni (app/admin/iriss-tokens.css). */
export const IRISS_ROOT_HEX: Record<string, string> = {
  "--iriss-ink-3": "#8e8e93",
  "--iriss-brand": "#f26522",
  "--iriss-ink": "#1c1c1e",
};

export type TokenReplacement = {
  file: string;
  theme: ThemeScope;
  /** Normalizēts #rrggbb */
  hex: string;
  /** CSS `var(--x)` vai Tailwind klase / JS kanons */
  token: string;
  /** Īss pamatojums */
  note: string;
};

/**
 * 2. solis: faktiski veiktas aizstādes (tests pārbauda, ka tokenu vērtība = hex).
 * Admin #0066ff NEAPSTRĀDĀTS: ios tēmā --color-provin-accent ir #007aff.
 */
export const TOKEN_REPLACEMENTS_STEP2: TokenReplacement[] = [
  { file: "app/globals.css", theme: "publiska", hex: "#0066ff", token: "var(--color-provin-accent)", note: "home-footer hover, wordmark VIN, hdr logo" },
  { file: "app/globals.css", theme: "publiska", hex: "#1d1d1f", token: "var(--color-provin-ink)", note: "light html body, provin-hdr--light" },
  { file: "app/[locale]/view/n7k4xw9q/azvin.module.css", theme: "publiska", hex: "#0066ff", token: "var(--color-provin-accent)", note: "aboutEyebrow" },
  { file: "components/client-report-link/ClientReportLinkView.tsx", theme: "publiska", hex: "#0066ff", token: "text-provin-accent", note: "wordmark" },
  { file: "components/auction-archive-choice/AuctionArchiveChoiceView.tsx", theme: "publiska", hex: "#0066ff", token: "text-provin-accent", note: "wordmark" },
  { file: "components/iriss-offer-public/IrissOfferProvinBusinessTile.tsx", theme: "publiska", hex: "#0066ff", token: "text-provin-accent", note: "VIN span" },
  { file: "components/OrderForm.tsx", theme: "publiska", hex: "#0066ff", token: "focus:ring-provin-accent/40", note: "hero checkbox focus" },
  { file: "components/iriss/IrissStaggerShell.tsx", theme: "publiska", hex: "#0066ff", token: "BRAND_ACCENT_HEX", note: "SVG glow; = --color-provin-accent" },
  { file: "components/iriss-piedavajumi/piedavajumi.css", theme: "iriss", hex: "#8e8e93", token: "var(--iriss-ink-3)", note: "local --ink3" },
  { file: "components/iriss-piedavajumi/piedavajumi.css", theme: "iriss", hex: "#1d1d1f", token: "var(--color-provin-ink)", note: "local --ink" },
  { file: "app/admin/iriss/autoparks-v2/autoparks-v2.css", theme: "iriss", hex: "#8e8e93", token: "var(--iriss-ink-3)", note: "--ink3, --st-sold" },
];

/** Nav aizstāts: vērtība vai tēma nesakrīt (dokumentācijai). */
export const TOKENIZE_SKIPPED_STEP2: { hex: string; reason: string; examples: string[] }[] = [
  {
    hex: "#a1a1aa",
    reason: "Nav @theme tokena ar identisku vērtību ( --color-provin-muted ir #86868b ).",
    examples: [
      "components/home/v6/*.module.css",
      "app/globals.css .provin-menu-nav, .b2b-*",
    ],
  },
  {
    hex: "#0066ff",
    reason: "PRO admin ios: --color-provin-accent = #007aff, ne #0066ff.",
    examples: [
      "components/admin/IrissOfferForm.tsx",
      "components/admin/IrissOfferSourceSheet.tsx",
    ],
  },
  {
    hex: "#86868b",
    reason: "Admin ios --color-provin-muted = #000; hardcoded #86868b apzināti citā tonī.",
    examples: ["components/admin/IrissOfferSourceSheet.tsx disabled teksts"],
  },
  {
    hex: "#1d1d1f",
    reason: "Admin lapās bieži apzināts Apple ink; ios force-ink #000 kontekstos.",
    examples: [
      "app/admin/mobile/workspace-switch.css",
      "components/admin/IrissOfferSourceSheet.tsx input teksts",
    ],
  },
];

function themeHexMap(theme: ThemeScope): Record<string, string> {
  if (theme === "iriss") return { ...PUBLIC_THEME_HEX, ...IRISS_ROOT_HEX };
  if (theme === "publiska" || theme === "b2b") return { ...PUBLIC_THEME_HEX };
  return { ...PUBLIC_THEME_HEX };
}

function normalizeHex(hex: string): string {
  const h = hex.replace("#", "").trim();
  if (h.length === 3) return `#${[...h].map((c) => c + c).join("")}`.toLowerCase();
  return `#${h.slice(0, 6)}`.toLowerCase();
}

/** Atgriež kanonisko hex vērtību tokenam noteiktā tēmā. */
export function resolvedTokenHex(token: string, theme: ThemeScope): string | null {
  if (token === "BRAND_ACCENT_HEX") return normalizeHex(BRAND_ACCENT_HEX);
  if (token === "text-provin-accent") return normalizeHex(PUBLIC_THEME_HEX["--color-provin-accent"]!);
  if (token.startsWith("focus:ring-provin-accent")) {
    return normalizeHex(PUBLIC_THEME_HEX["--color-provin-accent"]!);
  }
  const varMatch = token.match(/^var\((--[a-z0-9-]+)\)/i);
  if (varMatch) {
    const name = varMatch[1]!;
    const map = themeHexMap(theme);
    return map[name] ? normalizeHex(map[name]) : null;
  }
  return null;
}

export function assertReplacementsPreserveHex(): void {
  for (const r of TOKEN_REPLACEMENTS_STEP2) {
    const resolved = resolvedTokenHex(r.token, r.theme);
    if (!resolved) throw new Error(`Nav atrasta vērtība tokenam ${r.token} (${r.file})`);
    if (resolved !== normalizeHex(r.hex)) {
      throw new Error(
        `${r.file}: ${r.token}=${resolved} !== hardcoded ${r.hex} tēmā ${r.theme}`,
      );
    }
  }
}

export function readRepoFile(rel: string): string {
  return readFileSync(join(ROOT, rel), "utf8");
}

/** Pārbauda, ka failā vairs nav konkrētā hex (izlases vietās), bet ir paredzētais tokens. */
export function fileUsesTokenNotRawHex(rel: string, hex: string, tokenFragment: string): boolean {
  const text = readRepoFile(rel);
  const norm = normalizeHex(hex).slice(1);
  const hexVariants = [norm, norm.toUpperCase(), `#${norm}`, `#${norm.toUpperCase()}`];
  const hasRaw = hexVariants.some((v) => text.includes(v) && !text.includes(`var(--`));
  if (!hasRaw) return text.includes(tokenFragment);
  return false;
}

/** CON ar statusu «droši» un role text/placeholder/large — ratio nesamazinājies zem sliekšņa. */
export function regressionOkFindings(findings: ColorContrastFinding[] = COLOR_CONTRAST_FINDINGS): ColorContrastFinding[] {
  return findings.filter((f) => f.status === "droši");
}

export function assertRegressionOkPairsStillPass(findings = COLOR_CONTRAST_FINDINGS): void {
  for (const f of findings) {
    if (f.status !== "droši" || f.role === "token-dup") continue;
    if (f.ratio + 0.001 < f.minRatio) continue;
    const now = measurePair(f.foreground, f.background);
    if (now + 0.001 < f.minRatio) {
      throw new Error(`${f.id} regression: ${now}:1 < ${f.minRatio}:1`);
    }
  }
}