import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const readRepo = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
import {
  adminNavPathResolves,
  collectAdminNavHrefs,
  collectAppPageRoutePatterns,
  collectMainPublicNavHrefs,
  publicNavPathResolves,
  sitemapPathsHaveLocalePages,
} from "@/lib/internal-links-audit";
import { adminSearchSectionRecords } from "@/lib/admin-global-search";
import { publicAuditsPlanCtaUrl } from "@/lib/public-audits-cta-url";
import { businessLinkLegalHrefs } from "@/lib/business-link-legal";
import { defaultAuditsCtaBlock } from "@/lib/messages/shared-blocks";

/** Jāsinhronizē ar atlikušajiem `it.todo` (LNK parāds pēc 2. sola). */
export const INTERNAL_LINKS_KNOWN_DEBT_COUNT = 8;

describe("internal-links-audit", () => {
  const pagePatterns = collectAppPageRoutePatterns();

  it("galvenās publiskās navigācijas href sakrīt ar [locale] lapām vai zināmiem redirect", () => {
    const failures: string[] = [];
    for (const href of collectMainPublicNavHrefs()) {
      const path = href === "/" ? "/" : href;
      if (!publicNavPathResolves(path, pagePatterns)) failures.push(href);
    }
    expect(failures, failures.join(", ")).toEqual([]);
  });

  it("admin izvēlnes un meklēšanas href eksistē kā app/ lapas", () => {
    const failures: string[] = [];
    for (const href of collectAdminNavHrefs()) {
      if (!adminNavPathResolves(href, pagePatterns)) failures.push(href);
    }
    expect(failures, failures.join(", ")).toEqual([]);
  });

  it("sitemap INDEXABLE_PUBLIC_PATHS atbilst [locale] page.tsx maršrutiem", () => {
    const rows = sitemapPathsHaveLocalePages(pagePatterns);
    const bad = rows.filter((r) => !r.ok);
    expect(
      bad.map((b) => `${b.path} → ${b.expected}`),
      bad.map((b) => b.expected).join(", "),
    ).toEqual([]);
  });

  describe("LNK labojumi (2. solis)", () => {
    afterEach(() => vi.unstubAllEnvs());

    it("LNK-001-003: kanoniskā AUDITS CTA izmanto www un locale prefiksu", () => {
      vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://provin.lv");
      const url = publicAuditsPlanCtaUrl();
      expect(url).toBe("https://www.provin.lv/lv?plan=audits");
      expect(defaultAuditsCtaBlock()).toContain(url);
    });

    it("LNK-004-005: business link juridiskās saites caur locale helperi", () => {
      expect(businessLinkLegalHrefs("de").terms).toBe("/de/lietosanas-noteikumi");
      expect(businessLinkLegalHrefs("de").privacy).toBe("/de/privatuma-politika");
    });

    it("LNK-010: admin globālajā meklēšanā ir izsoļu arhīvs un B2B demo", () => {
      const hrefs = adminSearchSectionRecords().map((r) => r.href);
      expect(hrefs).toContain("/admin/izsolu-arhivs");
      expect(hrefs).toContain("/admin/b2b-demo");
    });
  });

  it.todo("LNK-006: Konsultācijas /admin/konsultacijas bez izvēlnes - apzināts bārenis vai atgūt saiti");
  it.todo("LNK-007: IRISS mēneša atskaite /admin/iriss/atskaite paslēpta izvēlnē - bārenis");
  it.todo("LNK-008: Pretrunu statistika tikai no /admin/statistika - nav globālās izvēlnes");
  it.todo("LNK-009: /vin-dekoders nav galvenajā navigācijā - SEO bārenis (lēmums Claude/Nils)");
  it.todo("LNK-011: /admin/dilera-dati PRO izvēlnē ved uz redirect uz /admin/vin-scan");
  it.todo("LNK-012: /partneriem/konts/pakas page redirect - nav iekšēju linku (mirušs maršruts?)");
  it.todo("LNK-013: /pasutit publiskais maršruts redirect uz sākumu - dokumentēt saites");
  it("LNK-014: listing peek e-pasts izmanto kanonisko www.provin.lv CTA", () => {
    const src = readRepo("lib/email/send-transactional.ts");
    expect(src).toMatch(/publicAuditsPlanCtaUrl\("lv"\)/);
    expect(src).not.toMatch(/https:\/\/provin\.lv\/\?plan=audits/);
  });
  it.todo("LNK-015: next/link uz /b/ lapām bez next-intl (apzināts, bet nav locale prefiksa)");

  it(`INTERNAL_LINKS_KNOWN_DEBT_COUNT ir ${INTERNAL_LINKS_KNOWN_DEBT_COUNT} (it.todo skaits)`, () => {
    expect(INTERNAL_LINKS_KNOWN_DEBT_COUNT).toBe(8);
  });
});