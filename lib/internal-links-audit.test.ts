import { describe, expect, it } from "vitest";
import {
  adminNavPathResolves,
  collectAdminNavHrefs,
  collectAppPageRoutePatterns,
  collectMainPublicNavHrefs,
  publicNavPathResolves,
  sitemapPathsHaveLocalePages,
} from "@/lib/internal-links-audit";

/** Jāsinhronizē ar `it.todo` zemāk (zināmais parāds pēc LNK-* audita). */
export const INTERNAL_LINKS_KNOWN_DEBT_COUNT = 15;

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

  it.todo("LNK-001: Vienot dīlera «nav datu» CTA URL (apex https://provin.lv bez /lv)");
  it.todo("LNK-002: HTML e-pasta «Pasūtīt PROVIN AUDITU» poga lieto kanonisko www + locale URL");
  it.todo("LNK-003: WhatsApp dīlera «nav datu» sagatavē apex URL, ne shared-blocks konstanti");
  it.todo("LNK-004: Business Link /b/ lapās juridiskās saites cieti uz /lv/ (ne klienta valodā)");
  it.todo("LNK-005: Business Partner Link lapā tas pats /lv/ tikai noteikumi un privātums");
  it.todo("LNK-006: Konsultācijas /admin/konsultacijas bez izvēlnes - apzināts bārenis vai atgūt saiti");
  it.todo("LNK-007: IRISS mēneša atskaite /admin/iriss/atskaite paslēpta izvēlnē - bārenis");
  it.todo("LNK-008: Pretrunu statistika tikai no /admin/statistika - nav globālās izvēlnes");
  it.todo("LNK-009: /vin-dekoders nav galvenajā navigācijā - SEO bārenis (lēmums Claude/Nils)");
  it.todo("LNK-010: Admin globālajā meklēšanā nav izsoļu arhīva un B2B demo lapu");
  it.todo("LNK-011: /admin/dilera-dati PRO izvēlnē ved uz redirect uz /admin/vin-scan");
  it.todo("LNK-012: /partneriem/konts/pakas page redirect - nav iekšēju linku (mirušs maršruts?)");
  it.todo("LNK-013: /pasutit publiskais maršruts redirect uz sākumu - dokumentēt saites");
  it.todo("LNK-014: E-pastos jauktas https://provin.lv un https://www.provin.lv formas");
  it.todo("LNK-015: next/link uz /b/ lapām bez next-intl (apzināts, bet nav locale prefiksa)");

  it(`INTERNAL_LINKS_KNOWN_DEBT_COUNT ir ${INTERNAL_LINKS_KNOWN_DEBT_COUNT} (it.todo skaits)`, () => {
    expect(INTERNAL_LINKS_KNOWN_DEBT_COUNT).toBe(15);
  });
});