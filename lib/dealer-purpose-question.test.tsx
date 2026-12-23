/** Dīlera datu jautājums «Kāpēc pārbaudi šo auto?» (Nils 23.12): kartīte 4 valodās un admina teksts. */
import { NextIntlClientProvider } from "next-intl";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({ Link: () => null, useRouter: () => ({ push: () => {} }), usePathname: () => "/" }));

import { HeroOrderCardV6 } from "@/components/home/v6/HeroOrderCardV6";
import { toAdminOrderDetailClientModel } from "@/lib/admin-order-detail-client-model";
import { loadAppMessages } from "@/lib/i18n/load-app-messages";
import { parseReportPurpose, reportPurposeAdminLabel } from "@/lib/report-purpose";
import { renderHtml } from "@/lib/test-render";

const base = {
  onSelect: () => undefined,
  picked: true,
  vin: "",
  listingUrl: "",
  errors: {},
  globalError: null,
  loading: false,
  onVinChange: () => undefined,
  onListingUrlChange: () => undefined,
  onSubmit: () => undefined,
};

async function card(locale: "lv" | "en" | "ru" | "de", props: Record<string, unknown>) {
  const messages = await loadAppMessages(locale);
  return renderHtml(
    createElement(
      NextIntlClientProvider,
      { locale, messages, timeZone: "Europe/Riga" } as Parameters<typeof NextIntlClientProvider>[0],
      createElement(HeroOrderCardV6, { ...base, ...props } as never),
    ),
  );
}
const purpose = (value: string | null) => ({ value, onChange: () => undefined });

describe("pasūtījuma kartīte", () => {
  it.each([
    ["lv", "Kāpēc pārbaudi šo auto?", "Pirms pirkuma", "Mans auto"],
    ["en", "Why are you checking this car?", "Before buying", "My own car"],
    ["ru", "Зачем вы проверяете это авто?", "Перед покупкой", "Моё авто"],
    ["de", "Warum prüfen Sie dieses Auto?", "Vor dem Kauf", "Mein Auto"],
  ] as const)("%s: dīlera datiem jautājums ar divām izvēlēm, neviena nav izvēlēta", async (locale, question, a, b) => {
    const html = await card(locale, { activeId: "dealer", dealerPurpose: purpose(null) });
    for (const text of [question, a, b]) expect(html).toContain(`>${text}<`);
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(2);
  });

  it("izvēlētā atzīmēta; auditam un markai bez dīlera datiem jautājuma nav", async () => {
    const own = await card("lv", { activeId: "dealer", dealerPurpose: purpose("own_car") });
    expect(own).toMatch(/aria-pressed="true"[^>]*>Mans auto</);
    expect(own.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(await card("lv", { activeId: "audits", dealerPurpose: purpose(null) })).not.toContain("Kāpēc pārbaudi");
    const blocked = { kind: "blocked", text: "Nav pieejami" };
    expect(await card("lv", { activeId: "dealer", dealerPurpose: purpose(null), dealerNotice: blocked })).not.toContain("Kāpēc pārbaudi");
  });
});

describe("admins", () => {
  it("teksti; vecam pasūtījumam lauka nav, sveša vērtība netiek rādīta", () => {
    expect(["pre_purchase", "own_car", "not_given"].map((v) => reportPurposeAdminLabel(parseReportPurpose(v)!))).toEqual([
      "Pirms pirkuma",
      "Mans auto",
      "nav norādīts",
    ]);
    expect(toAdminOrderDetailClientModel({ id: "cs_1", reportPurpose: "own_car" } as never).reportPurpose).toBe("own_car");
    for (const reportPurpose of [undefined, null, "cits"]) {
      expect(toAdminOrderDetailClientModel({ id: "cs_1", reportPurpose } as never)).not.toHaveProperty("reportPurpose");
    }
  });
});
