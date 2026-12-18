import { describe, expect, it } from "vitest";
import {
  applyPaintGaugeStaticBlock,
  PAINT_GAUGE_STATIC_HEADING,
  PAINT_GAUGE_STATIC_PARAGRAPH,
} from "@/lib/paint-gauge-static-block";

describe("applyPaintGaugeStaticBlock", () => {
  it("appends the canonical heading and one paragraph to plain text", () => {
    const out = applyPaintGaugeStaticBlock("Jumta lūkas drenāža\nJāpārbauda paklāji.");
    expect(out).toContain("Jumta lūkas drenāža");
    expect(out).toContain(PAINT_GAUGE_STATIC_HEADING);
    expect(out).toContain("100 līdz 150 µm");
    expect(out).toContain("50 līdz 150 µm");
    expect(out).toContain(PAINT_GAUGE_STATIC_PARAGRAPH);
    expect(out).not.toMatch(/[\u2013\u2014]/);
  });

  it("replaces an older micron lecture with the static block", () => {
    const old = [
      "Virsbūves stāvoklis un krāsas biezums",
      "Digitālie dati var neuzrādīt krāsotus elementus. Rūpnīca 108-156 µm, starpība 50-100 µm.",
    ].join("\n");
    const out = applyPaintGaugeStaticBlock(old);
    expect(out).toContain("100 līdz 150 µm");
    expect(out).toContain("50 līdz 150 µm");
    expect(out).not.toMatch(/108-156/);
    expect(out).not.toMatch(/50-100 µm/);
  });

  it("does not rewrite stored comments twice when already canonical", () => {
    const first = applyPaintGaugeStaticBlock("Eļļas pēdas uz motora.");
    const second = applyPaintGaugeStaticBlock(first);
    expect(second.match(/Virsbūves stāvoklis un krāsas biezums/g)).toHaveLength(1);
  });

  it("injects HTML after existing rich paragraphs", () => {
    const out = applyPaintGaugeStaticBlock("<p><strong>Jumta lūka</strong></p><p>Jāpārbauda paklāji.</p>");
    expect(out).toContain("<strong>Virsbūves stāvoklis un krāsas biezums</strong>");
    expect(out).toContain("100 līdz 150");
  });

  it("does not append a second block to an already translated EN text (18.12 Urus EN PDF)", () => {
    const en =
      "<strong>Wheels</strong><br>Check the rims.<br><br><strong>Body condition and paint thickness</strong><br>Check the body in person with a paint thickness gauge. Factory readings 100 to 150 µm.<br><br><strong>Next step</strong><br>Ask the dealer whether it has been completed.";
    const out = applyPaintGaugeStaticBlock(en);
    expect(out).toBe(en);
    expect(out).not.toContain(PAINT_GAUGE_STATIC_HEADING);
  });

  it("keeps RU and DE translated blocks single", () => {
    const ru = "<p><strong>Состояние кузова и толщина ЛКП</strong></p><p>Проверить толщиномером ЛКП.</p>";
    expect(applyPaintGaugeStaticBlock(ru)).toBe(ru);
    const de = "Karosseriezustand und Lackschichtdicke\nMit dem Lackschichtdickenmessgerät prüfen.";
    expect(applyPaintGaugeStaticBlock(de)).toBe(de);
  });

  it("separates the static block from <br>-formatted HTML text", () => {
    const out = applyPaintGaugeStaticBlock("<strong>Nākamais solis</strong><br>Pie dīlera noskaidrot, vai tas jau izpildīts.");
    expect(out).toContain("izpildīts.<br><br><p><strong>Virsbūves stāvoklis un krāsas biezums</strong>");
  });

  it("keeps an LV field that already has the block in <br> format unchanged (single block)", () => {
    const lv =
      "<strong>Virsbūves stāvoklis un krāsas biezums</strong><br>Virsbūve jāpārbauda klātienē ar krāsas biezuma mērītāju. Ārējiem paneļiem rūpnīcas rādījums parasti ir ap 100 līdz 150 µm. Starpība no 50 līdz 150 µm.<br><br><strong>Diski</strong><br>Apskatīt.";
    const out = applyPaintGaugeStaticBlock(lv);
    expect(out.match(/Virsbūves stāvoklis un krāsas biezums/g)).toHaveLength(1);
  });
});
