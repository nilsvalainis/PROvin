import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/dashboard",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined, prefetch: () => undefined }),
}));

import { AdminOrdersTable } from "@/components/admin/AdminOrdersTable";
import { AdminDealerSendDialog } from "@/components/admin/AdminDealerSendDialog";
import type { SerializedAdminOrderTableRow } from "@/lib/serialize-admin-order-table";
import { renderHtml, renderText } from "@/lib/test-render";

const row = (p: Partial<SerializedAdminOrderTableRow>): SerializedAdminOrderTableRow => ({
  id: "cs_test_a",
  created: 1_763_800_000,
  amountTotal: 2499,
  currency: "eur",
  paymentStatus: "paid",
  customerName: null,
  customerEmail: null,
  customerPhone: null,
  vin: "WAUZZZF2XMN012345",
  makeModel: "Audi A4 2021",
  invoicePdfUrl: null,
  checkoutLine: "dealer",
  ...p,
});

describe("Pasūtījumu saraksts telefonā - ielases indikācija (variants 3)", () => {
  const orders = [
    row({ ingest: { state: "done", label: "Ielasīts · 14", count: 14, source: "dealer", sent: false } }),
    row({ id: "cs_test_b", vin: "WVWZZZ3CZJE000002", makeModel: "VW Passat 2018", ingest: { state: "no_data", label: "Datu nav", source: "dealer", sent: false } }),
    row({ id: "cs_test_c", vin: "TMBJJ7NE0L0000003", makeModel: "Škoda Octavia 2020", ingest: { state: "running", label: "Ielasa…", source: "dealer" } }),
    row({ id: "cs_test_d", vin: "WBANJ91020CR00000", makeModel: "BMW 535", checkoutLine: "audit", amountTotal: 9999 }),
  ];

  it("ikona aplī kreisajā pusē + teksts + Nosūtīts/Nav nosūtīts", () => {
    const html = renderHtml(<AdminOrdersTable orders={orders} />);
    expect(html).toContain('class="amx-sti amx-sti--done"');
    expect(html).toContain('class="amx-sti amx-sti--no_data"');
    expect(html).toContain('class="amx-sti amx-sti--running"');
    const t = renderText(<AdminOrdersTable orders={orders} />);
    expect(t).toContain("Ielasīts · 14");
    expect(t).toContain("Datu nav");
    expect(t).toContain("Nav nosūtīts");
  });

  it("bez indikācijas datiem rindai ikonu nerāda", () => {
    const html = renderHtml(<AdminOrdersTable orders={[orders[3]]} />);
    expect(html).not.toContain("amx-sti");
  });

  it("filtri «Nav nosūtīti / Kļūdas / Ielasa» ar skaitu, ja tādi ir", () => {
    const t = renderText(<AdminOrdersTable orders={orders} />);
    expect(t).toMatch(/Nav nosūtīti 2/);
    expect(t).toMatch(/Kļūdas 1/);
    expect(t).toMatch(/Ielasa 1/);
    expect(renderText(<AdminOrdersTable orders={[orders[3]]} />)).not.toContain("Nav nosūtīti");
  });
});

describe("Pasūtījumu saraksts telefonā - stikla saraksts (2. posms)", () => {
  const due = (h: number) => Math.round(Date.now() / 1000) - 48 * 3600 + h * 3600;
  const list = [
    row({ id: "cs_glass_a", checkoutLine: "audit", amountTotal: 9999, makeModel: "BMW 535", vin: "WBANJ91020CR00000", created: due(45) }),
    row({ id: "cs_glass_b", checkoutLine: "mini", amountTotal: 3999, makeModel: "BMW 740", vin: "WBAGE81090D000000", created: due(-6) }),
  ];

  it("dienas grupa ir viens stikla saraksts, bez krāsainām kartītēm", () => {
    const html = renderHtml(<AdminOrdersTable orders={list} />);
    expect(html).toContain('class="amx amx-orders md:hidden"');
    expect(html).toContain('class="amx-card amx-list"');
    expect(html).not.toContain("am-tone-");
    expect(html).not.toContain("min-h-[96px]");
  });

  it("rindā produkta birka (krāsa pēc produkta) + laiks · cena; termiņš čipā, Kavē sarkans", () => {
    const html = renderHtml(<AdminOrdersTable orders={list} />);
    const t = renderText(<AdminOrdersTable orders={list} />);
    expect(html).toContain('<span class="amx-prod amx-prod--audits" data-amx-product="audits">AUDITS</span>');
    expect(html).toContain('<span class="amx-prod amx-prod--mini" data-amx-product="mini">MINI</span>');
    expect(t).toMatch(/[\d.]+ [\d:]+ · 99,99 €/);
    expect(t).not.toContain("PROVIN AUDITS");
    expect(t).not.toContain("Atlikušas");
    // Termiņa aprēķins atkarīgs no pulksteņa (CI) - pārbaudām formu, ne precīzas stundas.
    expect(html).toMatch(/<span class="amx-chip amx-chip--err">Nokavēts \d+ [hd]<\/span>/);
    expect(html).toMatch(/<span class="amx-chip amx-chip--neutral">\d+ (?:h|min)<\/span>/);
  });

  it("tuvu termiņam (<12 h) - oranžs čips; Nav nosūtīts - oranžs, Nosūtīts - zaļš", () => {
    const soon = [row({ id: "cs_soon", checkoutLine: "audit", amountTotal: 9999, makeModel: "BMW 535", created: due(5) })];
    expect(renderHtml(<AdminOrdersTable orders={soon} />)).toMatch(/<span class="amx-chip amx-chip--warn">\d+ (?:h|min)<\/span>/);
    const sent = [
      row({ id: "cs_s1", ingest: { state: "done", label: "Ielasīts · 3", count: 3, source: "dealer", sent: false } }),
      row({ id: "cs_s2", ingest: { state: "done", label: "Ielasīts · 4", count: 4, source: "dealer", sent: true } }),
    ];
    const html = renderHtml(<AdminOrdersTable orders={sent} />);
    expect(html).toContain('<span class="amx-chip amx-chip--warn">Nav nosūtīts</span>');
    expect(html).toContain('<span class="amx-chip amx-chip--ok">Nosūtīts</span>');
    expect(html).toContain('data-amx-product="dealer"');
  });

  it("bez CSDD markas virsrakstā auto no VIN, nevis e-pasts", () => {
    const t = renderText(
      <AdminOrdersTable orders={[row({ id: "cs_vin", makeModel: null, customerEmail: "klients@example.com", vin: "WBA5R1C0XLFH42873" })]} />,
    );
    expect(t).toContain("BMW");
  });

  it("filtru čipiem ir aria-pressed (stikla stāvoklis)", () => {
    const html = renderHtml(<AdminOrdersTable orders={list} />);
    expect(html).toMatch(/<button type="button" aria-pressed="true"[^>]*>Visi/);
  });
});

describe("«Sūtīt klientam» forma telefonā - stikla stils", () => {
  const html = renderHtml(
    <AdminDealerSendDialog
      open
      onClose={() => undefined}
      sessionId="cs_test_1"
      vin="WBA5R1C0XLFH42873"
      b2b={false}
      customerEmail="klients@example.com"
      defaultSituation="ready"
      refundCents={null}
      pdfLang="lv"
      bridge={null}
      onSent={() => undefined}
    />,
  );

  it("pilnekrāna virsma, segmenti, lauki 16 px un piestiprināta zilā «Sūtīt» poga apakšā", () => {
    expect(html).toContain("amx amx-surface flex h-full max-h-[100dvh]");
    expect(html.match(/amx-seg /g)?.length).toBe(2);
    expect(html).toContain("amx-fld w-full");
    expect(html).toContain("amx-fld amx-fld--ta");
    const footer = html.slice(html.indexOf("data-dealer-send-footer"));
    expect(footer).toContain("amx-dock");
    expect(footer).toMatch(/amx-btn amx-btn--primary max-md:flex-1/);
  });

  it("WhatsApp ikona zaļa (tikai telefonā); PDF skatīšana telefonā", () => {
    expect(html).toMatch(/hidden h-\[17px\] w-\[17px\][^"]*max-md:inline-block" fill="none" stroke="#1c8a4d"/);
    expect(renderText(
      <AdminDealerSendDialog
        open
        onClose={() => undefined}
        sessionId="cs_test_1"
        vin="WBA5R1C0XLFH42873"
        b2b={false}
        customerEmail="klients@example.com"
        defaultSituation="ready"
        refundCents={null}
        pdfLang="lv"
        bridge={null}
        onSent={() => undefined}
      />,
    )).toContain("Skatīt");
  });
});
