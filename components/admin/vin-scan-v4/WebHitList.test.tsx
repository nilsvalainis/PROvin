import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { WebHitList } from "@/components/admin/vin-scan-v4/AdminVinScanV4";

describe("Google trāpījumu saraksts", () => {
  it("teksts tiek escapots, saites atveras jaunā cilnē ar noopener noreferrer, bez http/https saites ieraksts netiek rādīts", () => {
    const html = renderToStaticMarkup(
      <WebHitList
        hits={[
          { title: "<script>alert(1)</script>", domain: "a.example", url: "https://a.example/x", snippet: "<b>x</b>", date: "Jan 5, 2026" },
          { title: "slikts", domain: "b.example", url: "javascript:alert(1)", snippet: "" },
        ]}
      />,
    );
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>x</b>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain('href="https://a.example/x"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('target="_blank"');
    expect(html).not.toContain("javascript:");
    expect(html).toContain("a.example · Jan 5, 2026");
  });
});
