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

const NOW = 1_763_800_000_000 + 10 * 3_600_000;
const phoneText = (rows: SerializedAdminOrderTableRow[]) => {
  const html = renderHtml(<AdminOrdersTable orders={rows} phone={{ nowMs: NOW }} />);
  return html.slice(html.indexOf("data-orders-phone"), html.indexOf("<table"));
};

describe("Pasūtījuma rinda telefonā (iOS slānis)", () => {
  it("auto, statuss, produkts, VIN beigas un atlikušais laiks; darbību poga ar auto nosaukumu", () => {
    const html = phoneText([row({ ingest: { state: "done", label: "Ielasīts · 5", count: 5, source: "dealer", sent: false } })]);
    expect(html).toContain("Audi A4 2021");
    expect(html).toContain("Nav nosūtīts · AUDITS · 001421");
    expect(html).toContain(">38 h<");
    expect(html).toContain('aria-label="Darbības: Audi A4 2021"');
  });

  it("izņēmumi ir redzami rindā: steidzams, CheckThisReg, dīlera kļūda, piezīme", () => {
    const html = phoneText([
      row({
        urgentDeadlineIso: new Date(NOW + 3_600_000).toISOString(),
        ctrTodo: { car: "Audi A4" } as never,
        dealerJobAlert: "Dīlera ielase: kļūda",
        adminNote: { text: "zvanīt", color: "red" } as never,
      }),
    ]);
    expect(html).toContain("Steidzami · Jāpasūta CheckThisReg · Dīlera ielase: kļūda · Piezīme");
  });

  it("paraugi nav grupās, skaitā un summā - tikai savā rindā", () => {
    const html = phoneText([row({}), row({ id: "demo_1", makeModel: "Paraugs X", isDemo: true, created: 1_700_000_000 })]);
    expect(html).toMatch(/1 aktīvs · 99,99\s€/);
    expect(html).not.toContain("Kavē");
    expect(html).not.toContain("Paraugs X");
    expect(html).toContain("Paraugu pasūtījumi");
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
