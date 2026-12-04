import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderHtml } from "@/lib/test-render";
import { AdminVinChecksCard } from "@/components/admin/AdminVinChecksCard";
import { summarizeVinCheckDays } from "@/lib/vin-check-stats";

const emptyVinChecks = () => summarizeVinCheckDays([]);

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

describe("admin mobile P0 (2026-12 dizaina otrais skatijums)", () => {
  it("galvenes un cilnes telefona nav sticky", () => {
    expect(read("components/admin/ConsultationDetailWorkspace.tsx")).toMatch(/md:sticky md:top-0/);
    expect(read("components/admin/ConsultationDetailWorkspace.tsx")).not.toMatch(/sticky top-0 z-30/);
    expect(read("components/admin/AdminCollapsibleShell.tsx")).not.toMatch(/max-md:sticky/);
    expect(read("app/admin/admin-mobile.css")).toMatch(/\.am-topbar-sticky\s*\{[^}]*position:\s*static/);
    expect(read("app/admin/mobile/pages-glass.css")).not.toMatch(/data-amx-load\][\s\S]*position:\s*sticky/);
    expect(read("components/admin/AdminOrderProgressNav.tsx")).not.toMatch(/xl:hidden[\s\S]*sticky top-0/);
  });

  it("statistika: telefona isas numurzimju etiketes", () => {
    const html = renderHtml(
      <AdminVinChecksCard last30={emptyVinChecks()} today={emptyVinChecks()} month={emptyVinChecks()} />,
    );
    expect(html).toContain("Nr. sekmīgi");
    expect(html).toContain("Nr. kļūdas");
    expect(read("app/admin/mobile/pages-glass-2.css")).toMatch(/grid-template-columns:\s*repeat\(2,/);
  });

  it("partneri: min. cena telefona redzama arpus ievades lauka", () => {
    expect(read("components/admin/AdminB2bInvitePanel.tsx")).toContain("data-amx-price-min");
    expect(read("app/admin/mobile/pages-glass-2.css")).toMatch(/data-amx-price-row\][\s\S]*flex-direction:\s*column/);
  });

  it("peldosa kapsulas apaksa ir --admin-dock-room", () => {
    expect(read("components/admin/AdminShell.tsx")).toContain("var(--admin-dock-room");
    expect(read("app/admin/admin-mobile.css")).toMatch(/#admin-main-scroll[\s\S]*scroll-padding-bottom:\s*var\(--admin-dock-room\)/);
  });

  it("vin-scan: nav tukša renderesana un segmentu rezima nav dubleta H1", () => {
    const shell = read("components/admin/AdminAtraParbaudePage.tsx");
    expect(shell).not.toMatch(/phone === null\) return null/);
    expect(shell).toContain("useSyncExternalStore");
    expect(shell).toContain("suppressMobileTitle={showDealerTabs}");
    expect(read("components/admin/AdminVinScanPageClient.tsx")).toContain("suppressMobileTitle");
    expect(read("components/admin/mobile/AdminMobileChrome.tsx")).toContain("suppressTitle");
  });
});