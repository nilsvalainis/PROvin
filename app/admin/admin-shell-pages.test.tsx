import { describe, expect, it, vi } from "vitest";
import { renderHtml, renderText } from "@/lib/test-render";
import AdminNotFound from "@/app/admin/not-found";
import AdminError from "@/app/admin/error";

describe("admin not-found un error lapas", () => {
  it("not-found rāda LV virsrakstu un saiti uz dashboard", () => {
    const text = renderText(<AdminNotFound />);
    expect(text).toContain("Lapa nav atrasta");
    expect(text).toContain("Atpakaļ uz vadības paneli");
    expect(renderHtml(<AdminNotFound />)).toContain('href="/admin/dashboard"');
  });

  it("error rāda reset pogu un digest bez kļūdas ziņas", () => {
    const reset = vi.fn();
    const html = renderHtml(<AdminError error={Object.assign(new Error("secret vin"), { digest: "abc123" })} reset={reset} />);
    expect(html).toContain("Mēģināt vēlreiz");
    expect(html).toContain("abc123");
    expect(html).not.toContain("secret");
    expect(html).toContain('href="/admin/dashboard"');
  });
});