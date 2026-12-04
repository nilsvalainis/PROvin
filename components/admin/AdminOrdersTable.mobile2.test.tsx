import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/dashboard",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined, prefetch: () => undefined }),
}));

import { AdminOrdersTable, phoneShortDate } from "@/components/admin/AdminOrdersTable";
import { AdminMobileGlassSaveStatus } from "@/components/admin/mobile/AdminMobileGlass";
import { AdminMobileSegments } from "@/components/admin/mobile/AdminMobileChrome";
import type { SerializedAdminOrderTableRow } from "@/lib/serialize-admin-order-table";
import { renderHtml } from "@/lib/test-render";

const row = (p: Partial<SerializedAdminOrderTableRow>): SerializedAdminOrderTableRow => ({
  id: "cs_test_a",
  created: 1_763_800_000,
  amountTotal: 9999,
  currency: "eur",
  paymentStatus: "paid",
  customerName: null,
  customerEmail: null,
  customerPhone: null,
  vin: "7A81G1E0794001421",
  makeModel: "Audi A4 2021",
  invoicePdfUrl: null,
  checkoutLine: "audit",
  ...p,
});

function mobilePart(html: string): string {
  return html.slice(html.indexOf('class="amx amx-orders md:hidden"'));
}

describe("Pasūtījumu kartīte telefonā (03.12, 2. kārta)", () => {
  it("kartītes darbību poga ir redzama (nevis 1×1 sr-only)", () => {
    const html = mobilePart(renderHtml(<AdminOrdersTable orders={[row({})]} />));
    const btn = html.match(/<button[^>]*aria-label="Kartītes darbības"[^>]*>/)?.[0] ?? "";
    expect(btn).toContain('class="amx-row-more"');
    expect(btn).not.toContain("sr-only");
  });

  it("VIN beigas (6 zīmes) izceltas atsevišķi", () => {
    const html = mobilePart(renderHtml(<AdminOrdersTable orders={[row({})]} />));
    expect(html).toContain('<span class="amx-vin-head">7A81G1E0794</span><span class="amx-vin-tail">001421</span>');
  });

  it("Nav nosūtīts - statusa rindā pie ielases, ne labajā kolonnā", () => {
    const html = mobilePart(
      renderHtml(
        <AdminOrdersTable
          orders={[row({ checkoutLine: "dealer", amountTotal: 2499, ingest: { state: "done", label: "Ielasīts · 5", count: 5, source: "dealer", sent: false } })]}
        />,
      ),
    );
    const side = html.slice(html.indexOf("amx-row-side"));
    expect(side).not.toContain("Nav nosūtīts");
    expect(html).toContain("Ielasīts · 5");
    expect(html).toContain("Nav nosūtīts");
  });
});

describe("phoneShortDate", () => {
  const t = Date.UTC(2026, 11, 3, 10, 9) / 1000; // 03.12.2026 12:09 Rīgā
  it("šī gada datums bez gada", () => {
    expect(phoneShortDate(t, Date.UTC(2026, 11, 3, 12) )).toBe("03.12 12:09");
  });
  it("cits gads - ar gadu", () => {
    expect(phoneShortDate(t, Date.UTC(2027, 0, 2))).toBe("03.12.26 12:09");
  });
});

describe("Galvenes «Saglabāts» bez atsevišķas rindas", () => {
  it("saglabātā stāvoklī tikai ķeksītis, teksts ekrāna lasītājam", () => {
    const html = renderHtml(<AdminMobileGlassSaveStatus saved iconOnlyWhenSaved />);
    expect(html).toContain('<span class="sr-only">Saglabāts</span>');
  });
  it("kļūda un saglabāšana - teksts redzams", () => {
    expect(renderHtml(<AdminMobileGlassSaveStatus saved={false} failed iconOnlyWhenSaved />)).not.toContain("sr-only");
    expect(renderHtml(<AdminMobileGlassSaveStatus saved={false} busy iconOnlyWhenSaved />)).not.toContain("sr-only");
  });
});

describe("Segmenti «lg» - īkšķim", () => {
  it("augstums 50 px (segments ≥44 px), 13 px teksts", () => {
    const html = renderHtml(<AdminMobileSegments size="lg" value="a" onChange={() => undefined} items={[{ id: "a", label: "A" }, { id: "b", label: "B" }]} />);
    expect(html).toContain("h-[50px]");
    expect(html).toContain("text-[13px]");
    const md = renderHtml(<AdminMobileSegments value="a" onChange={() => undefined} items={[{ id: "a", label: "A" }]} />);
    expect(md).toContain("h-11");
    expect(md).toContain("text-[11px]");
  });
});

describe("Ātrie vērtējumi - termiņš telefonā", () => {
  it("pabeigtam - «Atbildēts», noraidītam - «Noraidīts» (nevis negatīvas stundas)", async () => {
    const { AdminListingPeekSla } = await import("@/components/admin/AdminListingPeekSla");
    const old = new Date(Date.now() - 5 * 86400_000).toISOString();
    const done = renderHtml(<AdminListingPeekSla createdAt={old} complete />);
    expect(done).toMatch(/data-amx-sla="done"[^>]*>Atbildēts</);
    const rej = renderHtml(<AdminListingPeekSla createdAt={old} rejected />);
    expect(rej).toMatch(/data-amx-sla="rejected"[^>]*>Noraidīts</);
    const open = renderHtml(<AdminListingPeekSla createdAt={old} />);
    expect(open).toMatch(/data-amx-sla="overdue"[^>]*>-?\d+ h</);
  });
});
