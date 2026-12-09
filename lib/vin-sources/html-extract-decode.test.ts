import { describe, expect, it } from "vitest";
import { decodeHtmlEntities, stripHtmlToText } from "@/lib/vin-sources/html-extract";

describe("decodeHtmlEntities", () => {
  it("decodes common entities", () => {
    expect(decodeHtmlEntities("Tom&amp;Jerry &lt;3")).toBe("Tom&Jerry <3");
    expect(decodeHtmlEntities("&#160;km")).toBe(" km");
    expect(decodeHtmlEntities("&#x20AC;")).toBe("€");
  });

  it("keeps invalid numeric entities", () => {
    expect(decodeHtmlEntities("&#ABC;")).toBe("&#ABC;");
  });
});

describe("stripHtmlToText", () => {
  it("removes scripts and tags", () => {
    const html = "<html><script>bad()</script><p>Line1</p><div>Line2</div></html>";
    const text = stripHtmlToText(html);
    expect(text).toContain("Line1");
    expect(text).not.toMatch(/bad\(\)/);
  });
});