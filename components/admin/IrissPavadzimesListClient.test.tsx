import { describe, expect, it, vi } from "vitest";

vi.mock("next/font/google", () => ({ Barlow_Condensed: () => ({ className: "font", style: {} }) }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/admin/iriss/pavadzimes",
  useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined }),
}));

import { IrissPavadzimesListClient } from "@/components/admin/IrissPavadzimesListClient";
import { IrissVpnControl } from "@/components/admin/IrissVpnControl";
import { renderHtml, renderText } from "@/lib/test-render";

const rowBase = {
  number: "26A1",
  brandModel: "VW Golf",
  vin: "",
  plate: "B192-7",
  issuedAt: "2026-10-01T10:00:00.000Z",
  fileName: "x.pdf",
  validityTone: "expired" as const,
};

function page(isAdmin = true) {
  return (
    <IrissPavadzimesListClient
      isAdmin={isAdmin}
      initial={{
        rows: [
          { ...rowBase, id: "old1", validUntil: "2026-10-03T10:00:00.000Z" },
          { ...rowBase, id: "old2", validUntil: "2026-10-05T10:00:00.000Z" },
        ] as never,
        pendingParse: 0,
        dropboxConfigured: true,
        dropboxError: null,
      }}
    />
  );
}

describe("Pavadzīmju lapa, iOS izkārtojums", () => {
  it("nav PDF augšupielādes lauka sākumā", () => {
    const html = renderHtml(page());
    expect(renderText(page())).not.toContain("Pievienot PDF");
    expect(html).not.toContain('type="file"');
  });

  it("sākumā ir gredzeni, jauna pavadzīme, CSDD pārbaude un roku ieraksts; Arhīvs ar skaitli un Kalendārs", () => {
    const text = renderText(page());
    expect(text).toContain("Jauna pavadzīme");
    expect(text).toContain("Pārbaudīt CSDD");
    expect(text).toContain("Pievienot ar roku izrakstītu");
    expect(text).toContain("Kalendārs");
    expect(text).toContain("Arhīvs");
    expect(text).toContain("OCTA un apliecības");
  });

  it("administrators redz VPN un paziņojumu slēdzi, darbinieks nē", () => {
    expect(renderText(page(true))).toContain("Man vajag VPN");
    const staff = renderText(page(false));
    expect(staff).not.toContain("Man vajag VPN");
    expect(staff).not.toContain("VPN");
  });

  it("nekur nav vārda «Anulēt»", () => {
    expect(renderText(page())).not.toMatch(/anul/i);
  });
});

describe("Saruna: ikona un badge", () => {
  it("galvenē ir Saruna, pārklājums nav atvērts", () => {
    const html = renderHtml(page());
    expect(html).toContain('aria-label="Saruna"');
    expect(html).not.toContain('data-saruna-overlay="open"');
  });

  it("jaunai pavadzīmei parādās nelasīto skaits", () => {
    const issuedAt = new Date().toISOString();
    const html = renderHtml(
      <IrissPavadzimesListClient
        isAdmin
        initial={{
          rows: [{ ...rowBase, id: "wb_now", number: "P02819", issuedAt, validUntil: "2026-11-01T10:00:00.000Z", validityTone: "ok", lifecycle: "active", fileName: "PV-1042.pdf" }] as never,
          pendingParse: 0,
          dropboxConfigured: true,
          dropboxError: null,
        }}
      />,
    );
    expect(html).toContain("Saruna, nelasītas: 1");
  });
});

describe("VPN kontrole", () => {
  it("telefona kartīte: liela poga 'Man vajag VPN'; datora variants paliek kompakts", () => {
    const card = renderHtml(<IrissVpnControl variant="card" />);
    expect(card).toContain('aria-label="VPN un serveris"');
    expect(card).toContain("h-[60px]");
    expect(renderText(<IrissVpnControl variant="card" />)).toContain("Man vajag VPN");
    const inline = renderHtml(<IrissVpnControl />);
    expect(inline).not.toContain("VPN un serveris");
    expect(renderText(<IrissVpnControl />)).toContain("Man vajag VPN");
  });
});
