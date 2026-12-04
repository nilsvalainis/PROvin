import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/** Atlikušie `it.todo` punkti `docs/audits/dead-css.md` (pēc solis 2 „droši” tīrīšanas). */
export const DEAD_CSS_KNOWN_DEBT_COUNT = 30;

const REPO_ROOT = new URL("..", import.meta.url).pathname.replace(/\/$/, "");

const SKIP_DIRS = new Set(["node_modules", ".next", "public/vendor", ".git", "j34"]);

const CODE_FILE = /\.(tsx?|jsx?|mjs|mdx|html|md)$/;

/** Solis 2: noņemtas klases/selektori - nedrīkst parādīties kodā (izņemot audita tekstus). */
const REMOVED_CSS_MARKERS = [
  "home-scroll-surface",
  "--home-surface-t",
  "hero-bg-extended",
  "hero-speedo-bezel",
  "hero-speedo-needle",
  "heroSpeedoNeedleSweep",
  "rotateSlow",
  "hero-approved-reveal",
  "hero-approved-char",
  "provin-lift-strong",
  "provin-lift-subtle",
  "provin-noise-dark",
  "home-below-hero-cloud-layer",
  "provin-wireframe-float",
  "provin-whatsapp-fab__ring",
  "dealerInlineBrands",
  "dealerUnifiedPanel",
  "dealerBrandsUnderSubtitle",
  "styles.incLink",
  "styles.guaranteeNote",
  "am-topbar-sticky",
] as const;

function walkCodeFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const path = join(dir, entry);
    const st = statSync(path);
    if (st.isDirectory()) {
      walkCodeFiles(path, out);
      continue;
    }
    if (!CODE_FILE.test(entry)) continue;
    const rel = relative(REPO_ROOT, path);
    if (rel === "docs/audits/dead-css.md") continue;
    if (rel === "lib/dead-css-audit.test.ts") continue;
    if (rel.startsWith("public/vendor/")) continue;
    if (/\.test\.(tsx?|jsx?)$/.test(rel)) continue;
    out.push(rel);
  }
  return out;
}

function codeCorpus(): string {
  return walkCodeFiles(REPO_ROOT)
    .map((rel) => readFileSync(join(REPO_ROOT, rel), "utf8"))
    .join("\n");
}

describe("dead CSS step 2 - removed markers absent from code", () => {
  const corpus = codeCorpus();

  it.each(REMOVED_CSS_MARKERS)("kods neizmanto atliku %s", (marker) => {
    expect(corpus.includes(marker)).toBe(false);
  });

  it("neizmanto veco WhatsApp klasi provin-whatsapp-fab (fab2 paliek)", () => {
    expect(corpus).not.toMatch(/\bprovin-whatsapp-fab(?!2)\b/);
  });

  it("neizmanto provin-lift utilītu (atsevišķi no lift-strong)", () => {
    expect(corpus).not.toMatch(/\bprovin-lift\b/);
  });
});

describe("dead CSS audit debt (docs/audits/dead-css.md)", () => {
  it.todo(
    "CSS-001: demo/page.module.css ir kopīgs hero modulis (20+ importi) - ne dzēst, pārsaukt ceļu atsevišķā solī",
  );
  it.todo("CSS-008: globals site-section-rail navigācijas bloks");
  it.todo("CSS-009: globals order-form-hero-field modifikatori");
  it.todo("CSS-010: globals provin-home-pill-cta fab/stack modifikatori");
  it.todo("CSS-011: globals .about-provin-body* neatbilst TSX klasēm");
  it.todo("CSS-012: globals home-service-comparison / footer-scrim atliekas");
  it.todo("CSS-013: globals .lab-chrome-cta");
  it.todo("CSS-015: globals provin-google-review* marquee (v6 aizstāj)");
  it.todo("CSS-016: @theme neizmantoti --color-* tokeni");
  it.todo("CSS-017: globals html/body overflow-x dubultdeklarācijas");
  it.todo("CSS-018: @theme provin-green aliasi uz zilo");
  it.todo("CSS-021: admin-ios .admin-mobile-nav-title bez TSX");
  it.todo("CSS-022: admin-motion !important parāds (opaque sheets)");
  it.todo("CSS-023: iriss-admin.css !important pārmērība");
  it.todo("CSS-024: pages-glass vs pages-glass-2 pārklāšanās");
  it.todo("CSS-025: tp5 .pageRoot / .pageCanvasTail");
  it.todo("CSS-026: tp5 .inactiveGroup");
  it.todo("CSS-028: tp5 dealerBrandGrid / dealerBrandCheck");
  it.todo("CSS-029: tp5 featureBreakdownCard / tierTabPill badge set");
  it.todo("CSS-030: tp5 cancelNoteDesktop / bodySection / compactSection");
  it.todo("CSS-032: globals b2b-v3 nosaukuma versijas parāds (lietots)");
  it.todo("CSS-033: admin mobile CSS komentāri v2/v3");
  it.todo("CSS-034: iriss-logistika v4 komentāra parāds");
  it.todo("CSS-035: Tailwind v4 bez safelist / @source dokumentācijas riska");
  it.todo("CSS-036: admin --color-provin-surface-2 dublikāti tēmās");
  it.todo("CSS-037: FAQ/disclosure rotate(90deg) dublikāts");
  it.todo("CSS-039: @keyframes provin-google-reviews-scroll");
  it.todo("CSS-040: black-friday promo moduļi (sezonāls, lietots)");
  it.todo("CSS-041: azvin.module.css slēptais demo maršruts (lietots)");
  it.todo("CSS-042: pilna 422 klases automātiskā parāda izpilde solis 2");

  it("reģistrē zināmo parādu skaitu", () => {
    expect(DEAD_CSS_KNOWN_DEBT_COUNT).toBe(30);
  });
});