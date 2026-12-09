import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const globalsCss = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const footerSrc = readFileSync(new URL("../components/Footer.tsx", import.meta.url), "utf8");
const homeFaqSrc = readFileSync(new URL("../components/home/HomeFaqSection.tsx", import.meta.url), "utf8");
const homePageSrc = readFileSync(new URL("../app/[locale]/page.tsx", import.meta.url), "utf8");

describe("publiskie enkuri - scroll-margin", () => {
  it("globals.css definē provin-hash-scroll-margin ar galvenes augstumu", () => {
    expect(globalsCss).toMatch(/\.provin-hash-scroll-margin\s*\{/);
    expect(globalsCss).toMatch(/scroll-margin-top:\s*calc\(var\(--provin-hdr-h\)/);
  });

  it("galvenie hash mērķi lieto provin-hash-scroll-margin", () => {
    expect(footerSrc).toMatch(/id="kontakti"[\s\S]*?provin-hash-scroll-margin/);
    expect(homeFaqSrc).toMatch(/id="biezi-jautajumi"[\s\S]*?provin-hash-scroll-margin/);
    expect(homePageSrc).toMatch(/id="site-content"[\s\S]*?provin-hash-scroll-margin/);
  });
});