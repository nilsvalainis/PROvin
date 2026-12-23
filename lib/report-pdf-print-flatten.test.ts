import { describe, expect, it } from "vitest";
import {
  REPORT_PDF_FLATTEN_IMAGES_SCRIPT,
  REPORT_PDF_FLATTEN_SHADOWS_SCRIPT,
  boxShadowLayerBlurPx,
  splitBoxShadowLayers,
  stripBlurredBoxShadows,
} from "@/lib/report-pdf-print-flatten";

describe("servera PDF: izpludinātās ēnas drukā", () => {
  it("sadala slāņus, nedalot komatus krāsās", () => {
    expect(splitBoxShadowLayers("rgb(255, 255, 255) 0px 0px 0px 2px, rgba(0, 97, 210, 0.25) 0px 0px 0px 3.5px")).toEqual([
      "rgb(255, 255, 255) 0px 0px 0px 2px",
      "rgba(0, 97, 210, 0.25) 0px 0px 0px 3.5px",
    ]);
  });

  it("nolasa izpludinājumu (3. garums)", () => {
    expect(boxShadowLayerBlurPx("rgba(15, 23, 42, 0.06) 0px 1px 3px 0px")).toBe(3);
    expect(boxShadowLayerBlurPx("rgb(255, 77, 77) 3px 0px 0px 0px inset")).toBe(0);
    expect(boxShadowLayerBlurPx("0 1px rgba(0,0,0,.1)")).toBe(0);
  });

  it("izpludinātās kartīšu ēnas noņem, vektoru ēnas (inset josla, gredzens) atstāj", () => {
    expect(stripBlurredBoxShadows("rgba(15, 23, 42, 0.06) 0px 1px 3px 0px")).toBe("none");
    expect(stripBlurredBoxShadows("rgba(0, 0, 0, 0.07) 0px 1px 3px 0px")).toBe("none");
    expect(stripBlurredBoxShadows("rgb(255, 77, 77) 3px 0px 0px 0px inset")).toBe("rgb(255, 77, 77) 3px 0px 0px 0px inset");
    const ring = "rgb(255, 255, 255) 0px 0px 0px 2px, rgba(0, 97, 210, 0.25) 0px 0px 0px 3.5px";
    expect(stripBlurredBoxShadows(ring)).toBe(ring);
    expect(stripBlurredBoxShadows("rgba(0, 0, 0, 0.1) 0px 0px 0px 1px, rgba(0, 0, 0, 0.2) 0px 4px 12px 0px")).toBe(
      "rgba(0, 0, 0, 0.1) 0px 0px 0px 1px",
    );
    expect(stripBlurredBoxShadows("none")).toBe("none");
    expect(stripBlurredBoxShadows("")).toBe("none");
  });

  it("pārlūka skripts uzliek inline !important tikai elementiem ar izpludinātu ēnu", () => {
    const set: Array<[string, string, string, string]> = [];
    const el = (id: string, boxShadow: string) => ({
      id,
      boxShadow,
      style: { setProperty: (k: string, v: string, p: string) => set.push([id, k, v, p]) },
    });
    const els = [
      el("card", "rgba(15, 23, 42, 0.06) 0px 1px 3px 0px"),
      el("bar", "rgb(255, 77, 77) 3px 0px 0px 0px inset"),
      el("plain", "none"),
    ];
    const document = { querySelectorAll: () => els };
    const getComputedStyle = (e: { boxShadow: string }) => ({ boxShadow: e.boxShadow });
    const n = new Function("document", "getComputedStyle", `return ${REPORT_PDF_FLATTEN_SHADOWS_SCRIPT};`)(document, getComputedStyle);
    expect(n).toBe(1);
    expect(set).toEqual([["card", "box-shadow", "none", "important"]]);
  });

  it("attēlu skripts ir derīgs JS un bez rastra attēliem neko nemaina", async () => {
    const style = { getPropertyValue: () => "", getPropertyPriority: () => "", setProperty: () => {}, removeProperty: () => {} };
    const document = { body: { style }, documentElement: {}, querySelectorAll: () => [{ tagName: "IMG", getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }), getAttribute: () => "data:image/svg+xml,x" }] };
    expect(await new Function("document", `return ${REPORT_PDF_FLATTEN_IMAGES_SCRIPT};`)(document)).toBe(0);
  });
});
