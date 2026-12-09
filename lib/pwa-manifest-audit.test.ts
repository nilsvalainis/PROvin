import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ADMIN_IRISS_PWA_ICON_PATHS,
  ADMIN_PRO_MANIFEST_PATH,
  ADMIN_PRO_PWA_ICON_URLS,
  ADMIN_PRO_PWA_MANIFEST_CANONICAL,
  IRISS_PWA_MANIFEST_CANONICAL,
  PWA_MANIFEST_CACHE_HEADER,
  PWA_MANIFEST_ROBOTS_HEADER,
  adminPwaStaticHeaderRoutes,
} from "@/lib/pwa-manifest-static";
import { IRISS_PWA_MANIFEST_PATH } from "@/lib/iriss-pwa";

/** Atvērtie parādi pēc 2. solī (dizaina / jaunu manifestu lēmumi atlikti). */
export const PWA_MANIFEST_KNOWN_DEBT_COUNT = 12;

const PWA_OPEN_DEBT_IDS = [
  "PWA-001",
  "PWA-002",
  "PWA-003",
  "PWA-004",
  "PWA-005",
  "PWA-006",
  "PWA-007",
  "PWA-009",
  "PWA-010",
  "PWA-011",
  "PWA-012",
  "PWA-013",
] as const;

function readRepoFile(relativePath: string): string {
  return readFileSync(new URL(`../${relativePath}`, import.meta.url), "utf8");
}

function readJsonManifest(relativePath: string): Record<string, unknown> {
  return JSON.parse(readRepoFile(relativePath)) as Record<string, unknown>;
}

describe("PWA manifest audits (open debt)", () => {
  it("keeps open debt ID list aligned with PWA_MANIFEST_KNOWN_DEBT_COUNT", () => {
    expect(PWA_OPEN_DEBT_IDS.length).toBe(PWA_MANIFEST_KNOWN_DEBT_COUNT);
  });

  it.todo("PWA-001: publiskajai vietnei nav web app manifest - lēmums Claude/Nils (Dizaineris)");
  it.todo("PWA-002: publiskais theme-color bez prefers-color-scheme - lēmums Claude/Nils (Dizaineris)");
  it.todo("PWA-003: publiskajai vietnei nav appleWebApp metadata - lēmums Claude/Nils (Dizaineris)");
  it.todo("PWA-004: PRO admin manifest trūkst 192x192 un maskable ikonu - lēmums Claude/Nils (Dizaineris)");
  it.todo("PWA-005: PRO admin manifest izmanto kopīgās /icon un /apple-icon - lēmums Claude/Nils (Dizaineris)");
  it.todo("PWA-006: PRO admin manifest theme_color nesakrīt ar tumšo runtime - lēmums Claude/Nils (Dizaineris)");
  it.todo("PWA-007: IRISS manifest theme_color nesakrīt ar tumšo runtime - lēmums Claude/Nils (Dizaineris)");
  it.todo("PWA-009: PRO manifest scope /admin/ aptver arī IRISS ceļus");
  it.todo("PWA-010: B2B partneriem nav web app manifest - lēmums Claude/Nils (Dizaineris)");
  it.todo("PWA-011: B2B partneru konts manto publiskās PROVIN.LV ikonas - lēmums Claude/Nils (Dizaineris)");
  it.todo("PWA-012: B2B demo nav PWA manifest - lēmums Claude/Nils (Dizaineris)");
  it.todo("PWA-013: B2B demo zīmols bez manifest - lēmums Claude/Nils (Dizaineris)");
});

describe("PWA manifest step-2 fixes", () => {
  it("PWA-008: PRO admin layout mirrors manifest icon URLs in metadata", () => {
    const layout = readRepoFile("app/admin/layout.tsx");
    expect(layout).toMatch(/icons:\s*\{/);
    expect(layout).toContain(`url: "${ADMIN_PRO_PWA_ICON_URLS.manifest512}"`);
    expect(layout).toContain(`url: "${ADMIN_PRO_PWA_ICON_URLS.apple180}"`);
  });

  it("PWA-014: middleware matcher izlaiž ceļus ar punktu (manifest bez login)", () => {
    const mw = readRepoFile("middleware.ts");
    expect(mw).toMatch(/matcher:\s*\[/);
    expect(mw).toContain(".*\\\\..*");
  });

  it("PWA-015: admin PWA statiskajiem ceļiem ir X-Robots-Tag noindex", () => {
    const routes = adminPwaStaticHeaderRoutes();
    expect(routes.some((r) => r.source === ADMIN_PRO_MANIFEST_PATH)).toBe(true);
    expect(routes.some((r) => r.source === IRISS_PWA_MANIFEST_PATH)).toBe(true);
    for (const route of routes) {
      expect(route.headers).toContainEqual(PWA_MANIFEST_ROBOTS_HEADER);
    }
    const nextConfig = readRepoFile("next.config.ts");
    expect(nextConfig).toContain("adminPwaStaticHeaderRoutes()");
  });

  it("PWA-016: admin manifestiem un IRISS ikonām ir explicit Cache-Control", () => {
    for (const route of adminPwaStaticHeaderRoutes()) {
      expect(route.headers).toContainEqual(PWA_MANIFEST_CACHE_HEADER);
    }
    expect(ADMIN_IRISS_PWA_ICON_PATHS.length).toBeGreaterThan(0);
  });

  it("PWA-017: PRO start_url paliek /admin/dashboard", () => {
    const manifest = readJsonManifest("public/admin/manifest.webmanifest");
    expect(manifest.start_url).toBe(ADMIN_PRO_PWA_MANIFEST_CANONICAL.start_url);
    expect(manifest.scope).toBe(ADMIN_PRO_PWA_MANIFEST_CANONICAL.scope);
  });

  it("PWA-018: IRISS start_url un scope saskaņoti ar lib/iriss-pwa", () => {
    const manifest = readJsonManifest("public/admin/iriss/manifest.webmanifest");
    expect(manifest.start_url).toBe(IRISS_PWA_MANIFEST_CANONICAL.start_url);
    expect(manifest.scope).toBe(IRISS_PWA_MANIFEST_CANONICAL.scope);
  });

  it("admin manifestiem ir id un short_name bez izmaiņām esošajiem nosaukumiem", () => {
    const pro = readJsonManifest("public/admin/manifest.webmanifest");
    expect(pro.id).toBe(ADMIN_PRO_PWA_MANIFEST_CANONICAL.id);
    expect(pro.short_name).toBe(ADMIN_PRO_PWA_MANIFEST_CANONICAL.short_name);

    const iriss = readJsonManifest("public/admin/iriss/manifest.webmanifest");
    expect(iriss.id).toBe(IRISS_PWA_MANIFEST_CANONICAL.id);
    expect(iriss.short_name).toBe("IRISS");
  });
});