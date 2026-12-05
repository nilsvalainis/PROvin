import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildReportInterWebFontFaceCss, reportInterWebFontHeadFragment } from "@/lib/web-inter-fonts";

describe("web Inter self-host", () => {
  it("ģenerē @font-face ar vietējiem WOFF2 un swap", () => {
    const css = buildReportInterWebFontFaceCss();
    expect(css).toContain("font-family:'Inter'");
    expect(css).toContain("font-display:swap");
    expect(css).toContain("url('/fonts/report-inter/inter-latin.woff2')");
    expect(css).toContain("inter-latin-ext.woff2");
    expect(css).not.toContain("fonts.googleapis.com");
  });

  it("head fragments satur style bez Google linka", () => {
    const frag = reportInterWebFontHeadFragment();
    expect(frag).toContain('data-provin-inter="web"');
    expect(frag).not.toContain("<link");
  });

  it("embed JS vairs neielādē Google Fonts", () => {
    const js = readFileSync(join(process.cwd(), "public/embed/provin-business.js"), "utf8");
    expect(js).not.toContain("fonts.googleapis.com");
    expect(js).toContain("/fonts/report-inter/");
  });
});