/** Piepirkuma lapa MINI -> dīlera dati: poga klikšķināma, ķeksis lielāks, kļūdas stāvoklis tikai pēc klikšķa (Nils 03.12). */
import { describe, expect, it } from "vitest";
import React from "react";
import { renderHtml } from "@/lib/test-render";
import { OrderUpsellPayButton } from "@/components/OrderUpsellPayButton";

describe("OrderUpsellPayButton dīlera ķeksis", () => {
  it("ar prasītu ķeksi poga nav disabled, bet nedaudz vājāka; ķeksis redzams, kļūdas nav", () => {
    const html = renderHtml(React.createElement(OrderUpsellPayButton, { token: "t", label: "Pasūtīt", requireDealerConsent: true }));
    expect(html).toContain("data-dealer-consent");
    expect(html).toContain('type="checkbox"');
    expect(html).not.toMatch(/<button[^>]*disabled=""/);
    expect(html).toMatch(/<button[^>]*opacity-80/);
    expect(html).not.toContain('role="alert"');
  });

  it("bez prasītā ķekša - nav ne ķekša, ne vājākas pogas", () => {
    const html = renderHtml(React.createElement(OrderUpsellPayButton, { token: "t", label: "Pasūtīt" }));
    expect(html).not.toContain("data-dealer-consent");
    expect(html).not.toMatch(/opacity-80/);
  });
});
