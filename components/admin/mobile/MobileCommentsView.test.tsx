import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { MobileCommentsView, MobileOrderViewTabs, type MobileCommentRow } from "@/components/admin/mobile/MobileCommentsView";
import { renderHtml, renderText } from "@/lib/test-render";

const rows: MobileCommentRow[] = [
  { id: "csdd", title: "CSDD", filled: true, pdf: { checked: true, onChange: vi.fn() }, editor: <textarea defaultValue="CSDD teksts" /> },
  { id: "autodna", title: "AutoDNA", filled: false, pdf: { checked: false, onChange: vi.fn() }, editor: <textarea /> },
  { id: "carfax", title: "CARFAX", filled: true, pdf: { checked: false, onChange: vi.fn() }, editor: <textarea defaultValue="CARFAX teksts" /> },
];

describe("MobileCommentsView (makets 6A)", () => {
  it("cilnes: aktīvā atzīmēta, visas trīs redzamas", () => {
    const html = renderHtml(<MobileOrderViewTabs view="komentari" onChange={vi.fn()} />);
    expect(renderText(<MobileOrderViewTabs view="komentari" onChange={vi.fn()} />)).toBe("Dati Komentāri Kopsavilkumi");
    expect(html.match(/aria-selected="true"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-selected="true"[^>]*>Komentāri/);
  });

  it("noklusēti tukšie slēpti, skaitītājs «2 no 3 aizpildīti», poga «Rādīt tukšos»", () => {
    const text = renderText(<MobileCommentsView rows={rows} />);
    expect(text).toContain("2 no 3 aizpildīti");
    expect(text).toContain("Rādīt tukšos");
    expect(text).toContain("CSDD");
    expect(text).toContain("CARFAX");
    expect(text).not.toContain("AutoDNA");
  });

  it("rādot tukšos, tie parādās ar žetonu «Tukšs»; aizpildītie ar «Ir»", () => {
    const text = renderText(<MobileCommentsView rows={rows} initialShowEmpty />);
    expect(text).toContain("AutoDNA Tukšs");
    expect(text).toContain("CSDD Ir");
    expect(text).toContain("Slēpt tukšos");
  });

  it("akordeons: slēgts nerāda lauku, atvērts rāda lauku un PDF slēdzi", () => {
    const closed = renderHtml(<MobileCommentsView rows={rows} />);
    expect(closed).not.toContain("<textarea");
    const open = renderHtml(<MobileCommentsView rows={rows} initialOpenIds={["csdd"]} />);
    expect(open).toContain("CSDD teksts");
    expect(open).not.toContain("CARFAX teksts");
    expect(open).toContain('aria-expanded="true"');
    expect(renderText(<MobileCommentsView rows={rows} initialOpenIds={["csdd"]} />)).toContain("PDF");
  });

  it("atvērts tukšs lauks nepazūd arī bez «Rādīt tukšos»", () => {
    expect(renderText(<MobileCommentsView rows={rows} initialOpenIds={["autodna"]} />)).toContain("AutoDNA");
  });

  it("darba vietā: cilnes tikai telefonā (phoneStack), datora skats bez izmaiņām", () => {
    const ws = readFileSync(new URL("../OrderDetailWorkspace.tsx", import.meta.url), "utf8");
    expect(ws).toContain("{phoneStack ? <MobileOrderViewTabs");
    expect(ws).toContain('data-m-view={phoneStack ? commentView : undefined}');
    expect(ws).toContain('const commentView: MobileCommentView = phoneStack ? mobileCommentView : "dati";');
  });
});
