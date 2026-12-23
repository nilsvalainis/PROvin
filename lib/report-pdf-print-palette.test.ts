/**
 * Drukas sargs (Nils 23.12.2026: rozā ēnas ap tekstu izdrukā + PDF ilgi printējas). Krīt, ja kādā klienta PDF atkal parādās
 * caurspīdība (rgba, opacity, izpludināta ēna, filter, mask) vai zilganpelēks / pārāk gaišs teksts.
 */
import { describe, expect, it } from "vitest";
import { PDF_PRINT_SAMPLES, pdfPrintSampleHtml } from "@/lib/pdf-druka.fixtures";
import { applyPdfPrintPalette, applyPrintPaletteToCss, hatchInShapeSvg, lintPdfPrintHtml, pdfHatchCssImage, printColor } from "@/lib/report-pdf-print-palette";

describe("gatavais HTML visiem PDF veidiem", () => {
  it.each(PDF_PRINT_SAMPLES.map((s) => [s]))("%s: bez caurspīdības un krāsainas teksta tintes", (s) => {
    // Izsoļu arhīvu paletei izlaiž servera renderis, pārējie to dara paši.
    const html = s === "arhivs" ? applyPdfPrintPalette(pdfPrintSampleHtml(s)) : pdfPrintSampleHtml(s);
    expect([...new Set(lintPdfPrintHtml(html).map((f) => `${f.rule}: ${f.text}`))]).toEqual([]);
    expect(applyPdfPrintPalette(html)).toBe(html);
  });
});

describe("krāsu likums", () => {
  it("teksts: melns vai neitrāli pelēks, ne gaišāks par #595959; balts uz tumša paliek", () => {
    expect(["#0f172a", "#1d1d1f", "#334155"].map((c) => printColor(c, "text"))).toEqual(["#000000", "#000000", "#000000"]);
    expect(printColor("#475569", "text")).toBe("#404040");
    expect(["#64748b", "#94a3b8", "#86868b"].map((c) => printColor(c, "text"))).toEqual(["#595959", "#595959", "#595959"]);
    expect(printColor("#fff", "text")).toBe("#fff");
  });

  it("krāsas ar nozīmi paliek; caurspīdīgas sajauc ar baltu", () => {
    for (const c of ["#0061D2", "#B45309", "#8A1C1C", "#1A6B57", "#0a1b5f", "#FBF4EC", "#E8F1FC"]) expect(printColor(c, "paint")).toBe(c);
    expect(printColor("rgba(180,83,9,.42)", "paint")).toBe("#e0b798");
    expect(printColor("rgb(15 23 42 / .08)", "paint")).toMatch(/^#(..)\1\1$/);
  });

  it("CSS: ēna prom, gradients neitrāls un viens vektors (bez rastra flīzes), url() neskarts; SVG fill-opacity iejaukta krāsā; logotips neskarts", () => {
    expect(applyPrintPaletteToCss(".a{box-shadow:0 1px 3px rgba(15,23,42,.06);background:linear-gradient(180deg,#EDF1F6 0%,#fff 72%);color:#0f172a}")).toBe(
      ".a{box-shadow:none;background:linear-gradient(180deg,#f1f1f1 0%,#fff 72%);background-origin:border-box;background-repeat:no-repeat;color:#000000;}",
    );
    expect(applyPrintPaletteToCss('.b{background:url("data:image/png;base64,A;#0f172a")}')).toContain("#0f172a");
    expect(applyPdfPrintPalette('<svg><path fill="#0061D2" fill-opacity="0.5"/><text fill="#64748b">x</text></svg>')).toBe(
      '<svg><path fill="#80b0e9"/><text fill="#595959">x</text></svg>',
    );
    const logo = '<svg class="x-logo"><path fill="#0f172a"/></svg>';
    expect(applyPdfPrintPalette(logo)).toBe(logo);
  });

  it("sargs atrod atgriezušos caurspīdību un krāsainu tinti", () => {
    const bad = "<style>.a{opacity:.5}.b{color:rgba(0,0,0,.5)}.c{filter:blur(2px)}.d{box-shadow:0 1px 3px #000}.e{color:#64748b}.f{color:#999999}.g{background:linear-gradient(#fff,transparent)}.h{background:repeating-linear-gradient(#fff 0 1px,#000 1px 2px)}</style>";
    expect(new Set(lintPdfPrintHtml(bad).map((f) => f.rule))).toEqual(new Set(["opacity", "alpha", "effect", "shadow", "ink-text", "light-text", "gradient"]));
  });

  it("svītrojums ir viena vektoru līnija, nevis <pattern> vai repeating-linear-gradient", () => {
    const svg = hatchInShapeSvg("x", '<path d="M0 0H9V9Z"/>', "#D84949", 2.4, 1.8);
    expect(svg).toContain('stroke-dasharray="2.4 1.8"');
    expect(svg).not.toContain("<pattern");
    const css = applyPrintPaletteToCss(`.h{background:#F3F4F6 ${pdfHatchCssImage("#C9C9C9")};}`);
    expect(css).toContain("%23C9C9C9");
    expect(lintPdfPrintHtml(`<style>${css}</style>`)).toEqual([]);
  });
});
