import { describe, expect, it } from "vitest";
import {
  classifyHttpStatus,
  isValidJsonLdBlock,
  metaLengthIssues,
  parsePageSeoFromHtml,
} from "@/lib/seo-html-audit";

describe("parsePageSeoFromHtml", () => {
  it("reads canonical, hreflang, robots and a single h1", () => {
    const html = `<!DOCTYPE html><html><head>
      <title>Test | PROVIN</title>
      <meta name="description" content="Apraksts" />
      <link rel="canonical" href="https://www.provin.lv/lv/pakalpojumi" />
      <link rel="alternate" hreflang="lv" href="https://www.provin.lv/lv/pakalpojumi" />
      <link rel="alternate" hreflang="x-default" href="https://www.provin.lv/lv/pakalpojumi" />
      <meta name="robots" content="index, follow" />
      <meta property="og:image" content="https://www.provin.lv/og.png" />
      <script type="application/ld+json">{"@context":"https://schema.org","@type":"WebPage","name":"T"}</script>
    </head><body><h1>Vienīgais H1</h1><a href="/lv">Sākums</a></body></html>`;
    const parsed = parsePageSeoFromHtml(html);
    expect(parsed.title).toBe("Test | PROVIN");
    expect(parsed.canonical).toContain("/lv/pakalpojumi");
    expect(parsed.hreflangs).toHaveLength(2);
    expect(parsed.robots).toBe("index, follow");
    expect(parsed.ogImage).toContain("/og.png");
    expect(parsed.h1Texts).toEqual(["Vienīgais H1"]);
    expect(parsed.internalHrefs).toContain("/lv");
    expect(isValidJsonLdBlock(parsed.jsonLdBlocks[0]!)).toBe(true);
  });
});

describe("metaLengthIssues", () => {
  it("flags titles outside the warning band", () => {
    const issues = metaLengthIssues([
      { locale: "lv", key: "home", title: "Īss", description: "Pietiekami garš apraksts ar vismaz piecdesmit simts simboliem šeit." },
    ]);
    expect(issues.some((i) => i.field === "title" && i.kind === "short")).toBe(true);
  });
});

describe("classifyHttpStatus", () => {
  it("detects redirects and 404", () => {
    expect(classifyHttpStatus(308, "/lv")).toBe("redirect");
    expect(classifyHttpStatus(404, null)).toBe("not_found");
    expect(classifyHttpStatus(200, null)).toBe("ok");
  });
});