import { describe, expect, it, vi } from "vitest";

import { AdminB2bPartnerBackLink } from "@/components/admin/AdminB2bPartnerBackLink";
import { AdminInfoTip } from "@/components/admin/AdminInfoTip";
import { AdminUnpaidOrdersPanel } from "@/components/admin/AdminUnpaidOrdersPanel";
import { MobileCommentsView } from "@/components/admin/mobile/MobileCommentsView";
import { renderHtml, renderText } from "@/lib/test-render";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
  usePathname: () => "/admin/dashboard",
  useSearchParams: () => new URLSearchParams("view=unpaid"),
}));

/** Pogas/saites atvēršanas tags pēc redzamā teksta vai aria-label. */
function tagOf(html: string, needle: string): string {
  const at = html.indexOf(needle);
  expect(at, needle).toBeGreaterThan(-1);
  const start = Math.max(html.lastIndexOf("<button", at), html.lastIndexOf("<a ", at), html.lastIndexOf("<summary", at));
  return html.slice(start, html.indexOf(">", start));
}

const ROW = {
  sessionId: "cs_test_paraugs",
  created: 1_760_000_000,
  vin: "WVWZZZ3CZPE000002",
  email: "klients@example.com",
  productName: "PROVIN AUDITS",
  amountTotal: 9999,
  currency: "EUR",
  remindable: true,
  attemptCount: 1,
  paymentPublicUrl: "https://example.com/apmaksa/1",
  stripeDashboardUrl: "https://example.com/stripe",
} as unknown as Parameters<typeof AdminUnpaidOrdersPanel>[0]["orders"][number];

describe("PRO admin telefonā: drošie labojumi (22.12.2026)", () => {
  it("neapmaksāto rindas pogas un skata cilnes ir vismaz 44 px, paziņojumiem ir vieta", () => {
    const html = renderHtml(<AdminUnpaidOrdersPanel orders={[ROW]} stripeError={null} />);
    expect(tagOf(html, "Sūtīt atgādinājumu")).toMatch(/\bh-11\b/);
    expect(tagOf(html, 'aria-label="Vairāk"')).toMatch(/\bh-11 w-11\b/);
    expect(tagOf(html, "Neapmaksāti")).toMatch(/\bh-11\b/);
    expect(html).toMatch(/role="status" aria-live="polite"/);
  });

  it("atpakaļ saite un «i» ir trāpāmi ar pirkstu", () => {
    expect(tagOf(renderHtml(<AdminB2bPartnerBackLink />), "Atpakaļ uz partneriem")).toContain("max-md:min-h-11");
    expect(tagOf(renderHtml(<AdminInfoTip>teksts</AdminInfoTip>), 'aria-label="Paskaidrojums"')).toContain("am-hit");
  });

  it("aizpildīta komentāra atzīme «Ir» ir balts teksts uz tumša fona", () => {
    const rows = [{ id: "csdd", title: "CSDD", filled: true, node: null }] as unknown as Parameters<typeof MobileCommentsView>[0]["rows"];
    const html = renderHtml(<MobileCommentsView rows={rows} />);
    expect(renderText(<MobileCommentsView rows={rows} />)).toContain("Ir");
    expect(html).toMatch(/class="[^"]*text-white[^"]*">Ir</);
  });
});
