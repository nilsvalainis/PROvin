import { describe, expect, it, vi } from "vitest";
import { VinPreviewPanel } from "@/components/vin-preview/VinPreviewPanel";
import type { VinPreviewView } from "@/hooks/useVinPreview";
import { renderHtml, renderText } from "@/lib/test-render";

vi.mock("next-intl", () => ({ useLocale: () => "lv", useTranslations: () => (k: string) => k }));
vi.mock("@/i18n/navigation", () => ({ Link: () => null, useRouter: () => ({ push: () => undefined }), usePathname: () => "/" }));
const text = (view: VinPreviewView, locale = "lv") => renderText(<VinPreviewPanel view={view} locale={locale} />);

describe("VinPreviewPanel", () => {
  it("atrasts: veids, gadi un skaits", () => {
    const t = text({ status: "found", items: [{ type: "mileage", count: 12, from: 2018, to: 2024 }, { type: "damage", count: 1, from: 2021, to: 2021 }] });
    expect(t).toContain("Nobraukuma ieraksti 2018-2024 12");
    expect(t).toContain("Bojājumi 2021 1");
  });

  it("nekas nav atrasts: godīgs teksts, nevis «viss kārtībā» vai nulles", () => {
    const t = text({ status: "empty", items: [] });
    expect(t).toBe("Bezmaksas avotos ierakstu nav. Tas nenozīmē, ka auto nav bijis bojājumu.");
  });

  it("lēns: jau atnākušās rindas paliek, un pasūtīt var uzreiz", () => {
    const t = text({ status: "loading", slow: true, items: [{ type: "photos", count: 24 }] }, "en");
    expect(t).toContain("Auction photos 24");
    expect(t).toContain("You can order now.");
  });

  it("pasūtījuma kartīte: poga nav atslēgta, kamēr priekšskats meklē; bez priekšskata bloka nav", async () => {
    const { HeroOrderCardV6 } = await import("@/components/home/v6/HeroOrderCardV6");
    const noop = () => undefined;
    const card = (vinPreview: VinPreviewView | null) =>
      renderHtml(
        <HeroOrderCardV6 activeId="audits" onSelect={noop} picked vin="WVWZZZ3CZJE123456" listingUrl="" errors={{}} globalError={null} loading={false}
          onVinChange={noop} onListingUrlChange={noop} onSubmit={noop} vinPreview={vinPreview} />,
      );
    expect(card({ status: "loading", items: [] })).toContain('data-vin-preview="loading"');
    expect(card({ status: "loading", items: [] })).not.toContain('disabled=""');
    expect(card(null)).not.toContain("data-vin-preview");
  });
});
