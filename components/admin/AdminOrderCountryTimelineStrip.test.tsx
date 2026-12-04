import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AdminOrderCountryTimelineStrip } from "@/components/admin/AdminOrderCountryTimelineStrip";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { renderHtml, renderText } from "@/lib/test-render";

const root = path.resolve(__dirname, "..", "..");
const src = (rel: string) => readFileSync(path.resolve(root, rel), "utf8");

/** 29.11 (Nils, makets A): VIN bloks un progress laika joslas galvenē. */
describe("laika josla - galvene ar VIN, Reģ. nr. un progresu", () => {
  const blocks = createDefaultSourceBlocks();

  it("galvenē VIN ar kopēšanu, SS.LV saite, Reģ. nr. ar kopēšanu un progress %", () => {
    const html = renderHtml(
      <AdminOrderCountryTimelineStrip
        sourceBlocks={blocks}
        vin="WAUZZZ8R3GAZ00073"
        plate="AB1234"
        listingHref="https://www.ss.lv/msg/lv/transport/cars/x.html"
        progressPct={21}
      />,
    );
    const head = html.slice(html.indexOf('class="provin-timeline-head"'), html.indexOf("provin-timeline-empty"));
    expect(head).toContain("Laika josla · visi avoti");
    expect(head).toContain("WAUZZZ8R3GAZ00073");
    expect(head).toContain('aria-label="Kopēt VIN starpliktuvē"');
    expect(head).toContain('href="https://www.ss.lv/msg/lv/transport/cars/x.html"');
    expect(head).toContain('target="_blank"');
    expect(head).toContain("Reģ. nr.");
    expect(head).toContain("AB1234");
    expect(head).toContain('aria-label="Kopēt reģistrācijas numuru starpliktuvē"');
    expect(head).toContain('role="progressbar"');
    expect(head).toContain('aria-valuenow="21"');
    expect(head).toContain("width:21%");
    expect(renderText(<AdminOrderCountryTimelineStrip sourceBlocks={blocks} vin="X" progressPct={21} />)).toContain(
      "21%",
    );
  });

  it("bez VIN un numura - vietturi, bez SS.LV, kad nav saites", () => {
    const html = renderHtml(
      <AdminOrderCountryTimelineStrip sourceBlocks={blocks} vin="" plate="" listingHref={null} progressPct={0} />,
    );
    expect(html).toContain("- VIN -");
    expect(html).not.toContain("Kopēt VIN starpliktuvē");
    expect(html).not.toContain("provin-timeline-ss");
    expect(html).toContain('aria-valuenow="0"');
  });

  it("progress tiek ierobežots 0-100", () => {
    expect(renderHtml(<AdminOrderCountryTimelineStrip sourceBlocks={blocks} progressPct={140} />)).toContain(
      'aria-valuenow="100"',
    );
  });

  it("pasūtījuma lapa padod VIN, numuru, saiti un progresu laika joslai", () => {
    const w = src("components/admin/OrderDetailWorkspace.tsx");
    const i = w.indexOf("<AdminOrderCountryTimelineStrip");
    const call = w.slice(i, w.indexOf("/>\n        {portfolioPortalDomId", i));
    expect(call).toContain("vin={vinBar}");
    expect(call).toContain("plate={plateBar}");
    expect(call).toContain("listingHref={listingBarHref}");
    expect(call).toContain("progressPct={wizardProgressPct}");
    expect(call).toContain("setVinBarCopyFlash(true)");
    expect(call).toContain("<AdminWhatsAppIconButton");
  });

  it("stils: josla zemāka, dators vienā rindā, telefons divās rindās; nav sticky", () => {
    const css = src("app/admin/admin-pro-order-theme.css");
    const block = css.slice(css.indexOf("/* ---------- Laika josla"), css.indexOf("/* ---------- Vienots nobraukuma"));
    expect(block).toMatch(/\.provin-timeline-bar \{\s*display: block;\s*height: 4px;/);
    expect(block).toMatch(/\.provin-timeline-years \{\s*margin-left: 5px;/);
    expect(block).toMatch(/@media \(max-width: 767px\)[\s\S]*\.provin-timeline-text \{\s*display: flex;\s*flex-direction: column;/);
    expect(block).not.toContain("sticky");
  });
});

describe("03.12: kompakta galvene citās cilnēs (audita 1. punkts A)", () => {
  it("compact režīmā nav valstu joslas, VIN SCAN kartīte iekšā tajā pašā kartītē", () => {
    const html = renderHtml(
      <AdminOrderCountryTimelineStrip sourceBlocks={createDefaultSourceBlocks()} vin="WBA5R1C09LFZ00102" compact footer={<b>VINSCAN</b>} />,
    );
    expect(html).toContain("provin-timeline-strip--compact");
    expect(html).toContain("WBA5R1C09LFZ00102");
    expect(html).toContain("VINSCAN");
    expect(html).not.toContain("provin-timeline-track");
    expect(html).not.toContain("Avotos vēl nav datumu");
  });
});
