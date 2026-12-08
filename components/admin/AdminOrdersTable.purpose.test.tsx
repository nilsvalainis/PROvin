import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/dashboard",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined, prefetch: () => undefined }),
}));

import { AdminOrdersTable } from "@/components/admin/AdminOrdersTable";
import type { SerializedAdminOrderTableRow } from "@/lib/serialize-admin-order-table";
import { renderHtml, renderText } from "@/lib/test-render";

const row = (p: Partial<SerializedAdminOrderTableRow>): SerializedAdminOrderTableRow => ({
  id: "cs_test_a",
  created: 1_763_800_000,
  amountTotal: 2499,
  currency: "eur",
  paymentStatus: "paid",
  customerName: null,
  customerEmail: "klients@example.com",
  customerPhone: null,
  vin: "ZZ9999",
  makeModel: null,
  invoicePdfUrl: null,
  checkoutLine: "dealer",
  ...p,
});

const BADGE = "inline-flex items-center rounded-[5px] border border-[#e5e5ea] px-1.5 py-px text-[11px] font-medium text-[#8e8e93] whitespace-nowrap";

describe("Pasūtījumu saraksts - atskaites mērķis", () => {
  const orders = [
    row({ id: "cs_before", reportPurpose: "pre_purchase" }),
    row({ id: "cs_own", reportPurpose: "own_car" }),
    row({ id: "cs_old" }),
  ];

  it("neitrāls žetons un filtrs bez paskaidrojuma", () => {
    const html = renderHtml(<AdminOrdersTable orders={orders} />);
    expect(html).toContain(`class="${BADGE}">Pirms pirkuma`);
    expect(html).toContain(`class="${BADGE}">Savam auto`);
    expect(html).toContain('data-report-purpose-filter=""');
    expect(html).toContain('aria-label="Atskaites mērķis"');
    const text = renderText(<AdminOrdersTable orders={orders} />);
    expect(text).toContain("Pirms pirkuma");
    expect(text).toContain("Savam auto");
    expect(text).toContain("Visi");
    expect(text).not.toMatch(/pirkt\s*\/\s*nepirkt/);
    const badge = html.slice(html.indexOf(BADGE), html.indexOf(BADGE) + 220);
    expect(badge).not.toMatch(/text-red|text-green|text-emerald|#b42318|#027a48/);
  });

  it("bez mērķa žetona nav", () => {
    const html = renderHtml(<AdminOrdersTable orders={[row({ id: "cs_old" })]} />);
    expect(html).not.toContain(`class="${BADGE}">Pirms pirkuma`);
    expect(html).not.toContain(`class="${BADGE}">Savam auto`);
    expect(html).toContain('data-report-purpose-filter=""');
  });
});
