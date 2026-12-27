import { describe, expect, it } from "vitest";
import { AdminFlashMaxPanel, flashMaxDraftToSelection, flashMaxRunnableCount, type FlashMaxDraft } from "@/components/admin/AdminFlashMaxPanel";
import { defaultFlashMaxSelection } from "@/lib/admin-flash-max";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { renderHtml } from "@/lib/test-render";

const draft = (notes = ""): FlashMaxDraft => ({
  selection: defaultFlashMaxSelection(),
  setSelection: () => undefined,
  notes,
  setNotes: () => undefined,
});

/** Rindas HTML pēc sadaļas id. */
function row(html: string, id: string): string {
  const start = html.indexOf(`data-flash-job="${id}"`);
  expect(start).toBeGreaterThan(-1);
  const next = html.indexOf("data-flash-job=", start + 10);
  return html.slice(start, next === -1 ? undefined : next);
}

describe("FLASH MAX izvēles panelis (dators un telefons)", () => {
  it("sadaļa bez datiem: izķeksēta, bet spiežama (27.12), ar iemeslu; sadaļa bez avota prasības - ieķeksēta", () => {
    const html = renderHtml(<AdminFlashMaxPanel draft={draft()} sourceBlocks={createDefaultSourceBlocks()} size="touch" />);
    const csdd = row(html, "csdd");
    expect(csdd).toContain("data-unavailable");
    expect(csdd).toContain("nav avota datu");
    // Neviena sadaļa nav neaktīva - ne ķeksis, ne platums, ne modelis.
    expect(html).not.toMatch(/<(?:input|select)[^>]*data-flash[^>]*disabled/);
    expect(csdd).not.toContain("disabled=\"\"");
    expect(row(html, "photo")).not.toContain("disabled=\"\"");
    expect(csdd).not.toMatch(/<input[^>]*checked/);
    expect(row(html, "seller")).toContain("nav sludinājuma datu");
    const summary = row(html, "summary");
    expect(summary).not.toContain("data-unavailable");
    expect(summary).toMatch(/<input[^>]*checked/);
  });

  it("sadaļa ar datiem ir ieķeksēta un spiežama; telefonā ir arī platuma un modeļa izvēle", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.listing_analysis.listingPasteRaw = "BMW 320d, 2012";
    const seller = row(renderHtml(<AdminFlashMaxPanel draft={draft()} sourceBlocks={blocks} size="touch" />), "seller");
    expect(seller).not.toContain("data-unavailable");
    expect(seller).toMatch(/<input[^>]*checked/);
    expect(seller.match(/<select/g)?.length).toBe(2);
  });

  it("ģenerēšanai aiziet tikai sadaļas ar datiem, piezīmes apgrieztas", () => {
    const empty = createDefaultSourceBlocks();
    expect(flashMaxRunnableCount(draft(), empty)).toBe(4);
    const sel = flashMaxDraftToSelection(draft("  jauns fakts  "), empty);
    expect([...sel.selectedIds].sort()).toEqual(["incidents", "inspection", "summary", "technical_risks"]);
    expect(sel.operatorNotes).toBe("jauns fakts");
  });

  it("27.12: ar roku rakstīta foto analīze ir ieķeksēta un aiziet slīpēšanai; paša ieķeksēta tukša sadaļa paliek", () => {
    const b = createDefaultSourceBlocks();
    b.listing_analysis.photoAnalysis = "Labais spārns ir citā tonī.";
    expect(row(renderHtml(<AdminFlashMaxPanel draft={draft()} sourceBlocks={b} />), "photo")).toMatch(/<input[^>]*checked/);
    expect(flashMaxDraftToSelection(draft(), b).selectedIds).toContain("photo");
    const d = { ...draft(), selection: { ...defaultFlashMaxSelection(), forcedIds: ["csdd"] } };
    expect(row(renderHtml(<AdminFlashMaxPanel draft={d} sourceBlocks={b} />), "csdd")).toMatch(/<input[^>]*checked/);
    expect(flashMaxDraftToSelection(d, b).selectedIds).toContain("csdd");
  });

  it("logs atvērts pirms datiem, dati ielikti vēlāk: tā pati izvēle atkal ieķeksē sadaļu un to ģenerē", () => {
    const d = draft();
    const empty = createDefaultSourceBlocks();
    expect(row(renderHtml(<AdminFlashMaxPanel draft={d} sourceBlocks={empty} />), "seller")).not.toMatch(/<input[^>]*checked/);
    expect(flashMaxDraftToSelection(d, empty).selectedIds).not.toContain("seller");
    const filled = createDefaultSourceBlocks();
    filled.listing_analysis.listingPasteRaw = "BMW 320d, 2012";
    expect(row(renderHtml(<AdminFlashMaxPanel draft={d} sourceBlocks={filled} />), "seller")).toMatch(/<input[^>]*checked/);
    expect(flashMaxDraftToSelection(d, filled).selectedIds).toContain("seller");
  });
});

describe("FLASH MAX: ar roku labotie lauki (17.12)", () => {
  it("manuāli labots lauks: «papildināt» pēc noklusējuma + ķeksis «pārrakstīt»; AI lauks - bez", () => {
    const blocks = createDefaultSourceBlocks();
    const html = renderHtml(
      <AdminFlashMaxPanel draft={draft()} sourceBlocks={blocks} fieldOrigins={{ summary: "manual", inspection: "ai", technical_risks: "unknown" }} />,
    );
    const summary = row(html, "summary");
    expect(summary).toContain("manuāli labots - papildināt");
    expect(summary).toContain("data-overwrite-manual");
    expect(summary).not.toMatch(/data-overwrite-manual=""[^>]*checked/);
    expect(row(html, "technical_risks")).toContain("aizpildīts agrāk - papildināt");
    expect(row(html, "inspection")).not.toContain("data-overwrite-manual");
  });

  it("ieķeksēts «pārrakstīt» - uzraksts pazūd, izvēle aiziet ģenerēšanai", () => {
    const d = draft();
    d.selection = { ...d.selection, overwriteManualIds: ["summary"] };
    const summary = row(renderHtml(<AdminFlashMaxPanel draft={d} sourceBlocks={createDefaultSourceBlocks()} fieldOrigins={{ summary: "manual" }} />), "summary");
    expect(summary).not.toContain("manuāli labots - papildināt");
    expect(summary).toMatch(/data-overwrite-manual=""[^>]*checked|checked[^>]*data-overwrite-manual/);
    expect(flashMaxDraftToSelection(d, createDefaultSourceBlocks()).overwriteManualIds).toEqual(["summary"]);
  });
});
