import { describe, expect, it } from "vitest";

import { importChain, reachableModules } from "@/lib/testing/import-graph";

/**
 * 22.12: fona darbu josla (katrā admin lapā) caur vienu importu vilka visu `admin-source-blocks` - 417 kB gzip JS
 * telefonā arī tur, kur pasūtījuma nav. Šis sargs krīt, ja kāda no «vieglajām» lapām to atkal ievelk.
 */
const HEAVY = [
  "lib/admin-source-blocks.ts",
  "lib/damage-car-top-uri.ts",
  "lib/client-report-html.ts",
  "lib/source-summary-comment-format.ts",
  "lib/unified-mileage.ts",
  "lib/pdf-source-brand-logo-data.ts",
];

const LIGHT_ENTRIES = [
  "components/admin/AdminBgJobsBanner.tsx",
  "components/admin/AdminShell.tsx",
  "components/admin/AdminOrdersTable.tsx",
  "components/admin/ProMobileMenuHome.tsx",
  "components/admin/IrissMobileMenuHome.tsx",
  "components/admin/IrissPasutijumiListClient.tsx",
  "components/admin/IrissSludinajumiListClient.tsx",
];

describe("admin lapu pārlūka JS", () => {
  it.each(LIGHT_ENTRIES)("%s nevelk pasūtījuma darba zonas bibliotēkas", (entry) => {
    const graph = reachableModules(entry);
    expect(graph.size).toBeGreaterThan(3);
    expect(HEAVY.filter((m) => graph.has(m)).map((m) => importChain(graph, m))).toEqual([]);
  }, 60_000);

  it("sargs pats redz smago moduli tur, kur tam jābūt (pasūtījuma uzdevumu serveris)", () => {
    expect(reachableModules("lib/admin-bg-jobs-order-tasks.ts").has("lib/admin-source-blocks.ts")).toBe(true);
  }, 60_000);
});
