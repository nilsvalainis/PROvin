import { describe, expect, it } from "vitest";
import AdminNotFound from "@/app/admin/not-found";
import B2bDemoNotFound from "@/app/b2b-demo/not-found";
import { renderHtml, renderText } from "@/lib/test-render";

describe("404 adminā un B2B demo", () => {
  it("latviski un ar izeju", () => {
    expect(renderText(<AdminNotFound />)).toContain("nav atrasta");
    expect(renderHtml(<AdminNotFound />)).toContain('href="/admin"');
    expect(renderText(<B2bDemoNotFound />)).toContain("nav atrasta");
    expect(renderHtml(<B2bDemoNotFound />)).toContain('href="/b2b-demo/pasutijumi"');
  });
});
