import { describe, expect, it, vi } from "vitest";
import { renderHtml, renderText } from "@/lib/test-render";
import GlobalError from "@/app/global-error";

describe("global-error", () => {
  it("satur html/body, LV un EN tekstu, reset un digest bez kļūdas ziņas", () => {
    const reset = vi.fn();
    const html = renderHtml(<GlobalError error={Object.assign(new Error("leak"), { digest: "g1" })} reset={reset} />);
    expect(html).toMatch(/<html[^>]*lang="lv"/);
    expect(html).toContain("<body");
    expect(html).not.toMatch(/href=|@font-face|fonts\.googleapis/);
    const text = renderText(<GlobalError error={Object.assign(new Error("leak"), { digest: "g1" })} reset={reset} />);
    expect(text).toContain("Neizdevās ielādēt lapu");
    expect(text).toContain("We could not load this page");
    expect(text).toContain("Mēģināt vēlreiz");
    expect(text).toContain("g1");
    expect(text).not.toContain("leak");
  });
});