import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import de from "@/messages/de/riskAuditGuide.json";
import en from "@/messages/en/riskAuditGuide.json";
import lv from "@/messages/lv/riskAuditGuide.json";
import ru from "@/messages/ru/riskAuditGuide.json";
import { formatPromoEur } from "@/lib/promo/black-friday";
import { AUDIT_PRICE_CENTS, DEALER_CATALOG_CENTS } from "@/lib/order-upsell";
import { renderHtml, renderText } from "@/lib/test-render";

vi.mock("@/i18n/navigation", () => ({ Link: ({ children }: { children: unknown }) => children }));

import { HomeRiskAuditGuide } from "@/components/home/HomeRiskAuditGuide";

const ALL = { lv, en, de, ru } as const;
type Loc = keyof typeof ALL;
const VIN = "WVWZZZ1JZ3W386752";
const view = (initial: Parameters<typeof HomeRiskAuditGuide>[0] extends infer P ? (P extends { initial?: infer I } ? I : never) : never, locale: Loc = "lv") => (
  <NextIntlClientProvider locale={locale} messages={ALL[locale]} timeZone="Europe/Riga">
    <HomeRiskAuditGuide initial={initial} />
  </NextIntlClientProvider>
);

describe("bezmaksas vērtējuma forma", () => {
  it("bez rindas: parastais teksts un forma, bez piedāvājuma", () => {
    const html = renderHtml(view({ expanded: true }));
    expect(html).toContain("<form");
    expect(html).toContain(lv.RiskAuditGuide.subtitle);
    expect(html).not.toContain(lv.RiskAuditGuide.urgent.title);
  });

  it.each(Object.keys(ALL) as Loc[])("%s: rindas laikā forma paliek atvērta, brīdina un blakus ir abas pogas ar šo auto", (loc) => {
    const t = ALL[loc].RiskAuditGuide;
    const html = renderHtml(view({ expanded: true, queue: true, vin: VIN }, loc));
    expect(html).toContain("<form");
    expect(html).toContain('type="submit"');
    const text = renderText(view({ expanded: true, queue: true, vin: VIN }, loc));
    expect(text).toContain(t.queueNotice);
    expect(text).toContain(t.urgent.audit);
    expect(text).toContain(t.urgent.dealer);
    expect(html).toContain(`href="/${loc}?vin=${VIN}&amp;plan=audits#home-hero"`);
    expect(html).toContain(`href="/${loc}?vin=${VIN}&amp;plan=dealer#home-hero"`);
    // Klientam nestāsta skaitu un nesola par daudz.
    expect(text).not.toMatch(/garant|paātrin|ekspert|guarantee|expert|гарант/i);
  });

  it.each(Object.keys(ALL) as Loc[])("%s: «Paldies» rindas laikā brīdina un piedāvā to pašu", (loc) => {
    const t = ALL[loc].RiskAuditGuide;
    const busy = renderText(view({ success: true, queue: true, vin: VIN }, loc));
    expect(busy).toContain(t.success.title);
    expect(busy).toContain(t.success.queueBody);
    expect(busy).toContain(t.urgent.audit);
    const calm = renderText(view({ success: true, vin: VIN }, loc));
    expect(calm).toContain(t.success.body);
    expect(calm).not.toContain(t.success.queueBody);
    expect(calm).toContain(t.urgent.dealer);
  });

  it("pogu cenas sakrīt ar maksājuma cenām", () => {
    for (const loc of Object.keys(ALL) as Loc[]) {
      expect(ALL[loc].RiskAuditGuide.urgent.audit).toContain(formatPromoEur(AUDIT_PRICE_CENTS, loc));
      expect(ALL[loc].RiskAuditGuide.urgent.dealer).toContain(formatPromoEur(DEALER_CATALOG_CENTS, loc));
    }
  });
});
