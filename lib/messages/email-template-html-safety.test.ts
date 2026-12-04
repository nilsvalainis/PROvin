import { describe, expect, it } from "vitest";
import { messageHtmlFromTemplate } from "@/lib/messages/email-html-from-template";
import { getMessageTemplateDef } from "@/lib/messages/registry";
import { escapeTemplateVarForEmailHtml } from "@/lib/messages/render-template";
import { resolveMessageSync } from "@/lib/messages/resolve-message";

describe("e-pasta HTML drošība (EML-004, EML-011)", () => {
  it("escapeTemplateVarForEmailHtml noņem tagus mainīgajos", () => {
    expect(escapeTemplateVarForEmailHtml('<img src=x onerror="alert(1)">')).toBe(
      "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;",
    );
  });

  it("listing_peek HTML escapo komentāru no mainīgā", () => {
    const def = getMessageTemplateDef("email.listing_peek");
    expect(def).toBeTruthy();
    const xss = '<script>alert("x")</script>Labdien';
    const html = messageHtmlFromTemplate(
      def!,
      "Sveiki",
      "T",
      { komentars: xss, sludinajuma_saite: "", foto_piezime: "", audits_cta_saite: "https://provin.lv/x" },
      {},
    );
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("rich HTML šablons tiek sanitizēts pirms e-pasta", () => {
    const def = getMessageTemplateDef("email.unpaid_reminder");
    expect(def).toBeTruthy();
    const rich = '<p>Hi</p><script>alert(1)</script><p onclick="x()">A</p>';
    const html = messageHtmlFromTemplate(def!, rich, "T", { vin: "X", maksājuma_saite: "https://provin.lv/p" }, {});
    expect(html).not.toMatch(/<script|onclick=/i);
    expect(html).toContain("Hi");
  });

  it("resolveMessageSync HTML ceļā escapo mainīgos", () => {
    const out = resolveMessageSync(
      "email.client_link",
      {
        vin: "WAUZZZ4M4MD007799",
        summa: "99,99 €",
        termins: "2026-12-01",
        maksajuma_saite: 'https://provin.lv/x" onclick="evil',
        derigs_lidz: "15.12.2026",
        produkts: "<b>PROVIN</b>",
      },
      {},
    );
    expect(out?.html).toBeTruthy();
    expect(out?.html).not.toContain('onclick="evil');
    expect(out?.text).toContain('https://provin.lv/x" onclick="evil');
  });
});