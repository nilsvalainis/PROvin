import { describe, expect, it } from "vitest";
import { AdminOutvinDealerReportFields } from "@/components/admin/AdminOutvinDealerReportFields";
import { emptyOutvinDealerReport } from "@/lib/outvin-dealer-types";
import { equipmentHighlightKey } from "@/lib/pdf-equipment-groups";
import { renderHtml, renderText } from "@/lib/test-render";

function report() {
  const r = emptyOutvinDealerReport();
  r.equipment = [
    { code: "0085009", description: "Panoramic view monitor. Pvm" },
    { code: "0200001", description: "Adaptive cruise control. With" },
    { code: "0069024", description: "Lane keep assist (lka). Without" },
    { code: "0070001", description: "Roof rails. Without" },
    { code: "0071001", description: "Cold area package. Without" },
    { code: "0072001", description: "Package option 2. Without" },
    { code: "0073001", description: "License plate frame. Without" },
    { code: "0074001", description: "Speedometer. Km/h" },
    { code: "0075001", description: "Key plate. Smart (fob)2" },
    { code: "0076001", description: "Starting system. Rotary (mechanical)" },
    { code: "0078001", description: "Leather steering wheel. With" },
  ];
  return r;
}

const props = { report: report(), onChange: () => undefined, makeModel: "LEXUS LM 350h", onEquipmentHighlightsChange: () => undefined };

describe("AdminOutvinDealerReportFields - Komplektācija", () => {
  it("pēc noklusējuma sakļauta: galvenē skaits + izceltās (tikai manuālās), nav tabulas rindu", () => {
    const manual = {
      [equipmentHighlightKey("0085009", "Panoramic view monitor. Pvm")]: "on" as const,
      [equipmentHighlightKey("0200001", "Adaptive cruise control. With")]: "on" as const,
    };
    const html = renderHtml(<AdminOutvinDealerReportFields {...props} equipmentHighlights={manual} />);
    const text = renderText(<AdminOutvinDealerReportFields {...props} equipmentHighlights={manual} />);
    expect(renderText(<AdminOutvinDealerReportFields {...props} />)).toContain("Komplektācija · 3 pozīcijas · 0 izceltas");
    expect(text).toContain("Komplektācija · 3 pozīcijas · 2 izceltas");
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('data-testid="equipment-highlight-list"');
    expect(html).not.toContain("equipment-highlight-toggle");
    expect(html).not.toContain('id="admin-dealer-equipment-table"');
  });

  it("atvērta: negatīvās un tehniskās rindas nav galvenajā sarakstā, nav zvaigznes, sakļautā apakšblokā", () => {
    const html = renderHtml(<AdminOutvinDealerReportFields {...props} initialOpen />);
    expect(html).toContain('data-testid="equipment-extra-toggle"');
    expect(html).toContain("Nav aprīkots / tehniskie dati (8)");
    // apakšbloks sakļauts - «Without» rindas nav redzamas
    expect(html).not.toContain("Lane keep assist (lka). Without");
    expect(html).not.toContain("Roof rails. Without");
    expect(html).not.toContain("Speedometer. Km/h");
    // galvenajā sarakstā ir tikai 3 aprīkojuma rindas ar zvaigzni
    expect((html.match(/data-testid="equipment-highlight-toggle"/g) ?? []).length).toBe(3);
  });

  it("apakšbloks atvērts: negatīvajām rindām nav zvaigznes, nekad nav izceltas", () => {
    const html = renderHtml(<AdminOutvinDealerReportFields {...props} initialOpen initialExtraOpen />);
    expect(html).toContain("Lane keep assist (lka). Without");
    expect(html).toContain('data-row-kind="negative"');
    expect(html).toContain('data-row-kind="tech"');
    // 3 aprīkojuma + 3 tehniskās rindas; negatīvajām zvaigznes nav
    expect((html.match(/data-testid="equipment-highlight-toggle"/g) ?? []).length).toBe(3 + 3);
    expect(html).not.toMatch(/data-row-kind="negative"[^>]*data-highlighted="1"/);
  });

  it("vecs manuāls «on» negatīvai rindai neizceļ to", () => {
    const text = renderText(
      <AdminOutvinDealerReportFields
        {...props}
        equipmentHighlights={{ "69024|lane keep assist (lka). without": "on" }}
      />,
    );
    expect(text).toContain("0 izceltas");
    expect(text).not.toContain("Lane keep assist");
  });
});
