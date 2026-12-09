import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AdminWhatsAppIconButton, AdminWhatsAppOpenButton } from "@/components/admin/AdminWhatsAppOpenButton";
import { AdminWhatsAppPdfSendButton } from "@/components/admin/AdminWhatsAppPdfSendButton";
import { renderHtml } from "@/lib/test-render";

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");

describe("tooltip audita 2. solis: aria-label", () => {
  it("AdminWhatsAppOpenButton labeled ievieto aria-label kā title", () => {
    const html = renderHtml(<AdminWhatsAppOpenButton phone="20420539" variant="labeled" prefillMessage="Sveiki" />);
    expect(html).toContain('aria-label="Atvērt WhatsApp: 20420539"');
    expect(html).toContain('aria-label="Zvanīt: 20420539"');
  });

  it("AdminWhatsAppOpenButton icon bez numura: disabled poga ar aria-label, bez aria-hidden", () => {
    const html = renderHtml(<AdminWhatsAppOpenButton phone="" />);
    expect(html).toContain('aria-label="Nav derīga tālruņa numura WhatsApp atvēršanai"');
    expect(html).toContain("disabled");
    expect(html).not.toMatch(/cursor-not-allowed[^>]*aria-hidden/);
  });

  it("AdminWhatsAppOpenButton pill ar numuru: aria-label sakrīt ar title", () => {
    const html = renderHtml(<AdminWhatsAppOpenButton phone="+371 20000000" variant="pill" prefillMessage="x" />);
    expect(html).toContain('aria-label="Atvērt WhatsApp: +371 20000000"');
  });

  it("AdminWhatsAppIconButton disabled: aria-label un bez aria-hidden", () => {
    const html = renderHtml(<AdminWhatsAppIconButton disabled title="WhatsApp: 20000000" />);
    expect(html).toContain('aria-label="WhatsApp: 20000000"');
    expect(html).toContain("disabled");
    expect(html).not.toMatch(/cursor-not-allowed[^>]*aria-hidden/);
  });

  it("AdminWhatsAppPdfSendButton: aria-label sakrīt ar title", () => {
    const html = renderHtml(
      <AdminWhatsAppPdfSendButton phone="20000000" generatePdf={async () => null} prefillMessage="x" />,
    );
    expect(html).toContain('aria-label="WhatsApp: 20000000"');
    const disabled = renderHtml(<AdminWhatsAppPdfSendButton phone="" generatePdf={async () => null} />);
    expect(disabled).toContain('aria-label="Nav klienta tālruņa WhatsApp atvēršanai"');
    expect(disabled).toContain("disabled");
  });

  it("AdminSidebar collapsed: Link un Iziet ar aria-label", () => {
    const src = read("components/admin/AdminSidebar.tsx");
    expect(src).toContain("aria-label={collapsed ? it.label : undefined}");
    expect(src).toContain("aria-label={L.logout}");
  });

  it("IRISS ★/✕ pogas: aria-label no title", () => {
    const hitCard = read("components/admin/IrissOrderRoomHitCard.tsx");
    expect(hitCard).toContain('aria-label={isFav ? "Noņemt no saglabātajiem" : "Saglabāt"}');
    expect(hitCard).toContain('aria-label={dismissed ? "Rādīt atkal" : "Nav interesanti"}');
    const vehicleCard = read("components/admin/IrissListingVehicleCard.tsx");
    expect(vehicleCard).toContain('aria-label={fav ? "Noņemt no favorītiem" : "Favorīts"}');
    expect(vehicleCard).toContain('aria-label={hidden ? "Rādīt atkal" : "Nav interesanti"}');
  });

  it("AutoparksV2Iegade dokumentu ikonām ir aria-label", () => {
    const src = read("components/admin/iriss-autoparks-v2/AutoparksV2Iegade.tsx");
    expect(src).toContain('aria-label="Pārdēvēt / mainīt tipu"');
    expect(src).toContain('aria-label="Dzēst"');
  });

  it("scripts/b2b-partner-catalog.html bez Unicode defisēm", () => {
    const src = read("scripts/b2b-partner-catalog.html");
    expect(src).not.toMatch(/[\u2013\u2014]/);
  });
});