import { describe, expect, it } from "vitest";
import { buildInvoiceHtml, toInvoiceOrderPayload } from "@/lib/generate-invoice-html";
import { buildInvoicePdfBytes } from "@/lib/invoice-pdf";

describe("invoice HTML buyer requisites", () => {
  it("prints company requisites in the client block", () => {
    const html = buildInvoiceHtml(
      toInvoiceOrderPayload(
        {
          id: "cs_test_1",
          created: 1_700_000_000,
          amountTotal: 6999,
          currency: "EUR",
          customerEmail: "demo@provin.lv",
          customerDetailsEmail: "demo@provin.lv",
          vin: "WVWZZZ3CZWE123456",
          customerName: "Jānis Bērziņš",
          phone: "+371 20000000",
          companyName: "SIA Demo Auto",
          companyReg: "40103123456",
          companyAddress: "Brīvības iela 1, Rīga",
        },
        "PRV-2026-0001",
      ),
    );
    expect(html).toContain("PROVIN.LV");
    expect(html).toContain("SIA Demo Auto");
    expect(html).toContain("Reģ. nr.: 40103123456");
    expect(html).toContain("Brīvības iela 1, Rīga");
    expect(html).toContain("Jānis Bērziņš");
    expect(html).toContain("demo@provin.lv");
    expect(html).toContain("139.²");
    expect(html).toContain("netiek piemērots");
    expect(html).not.toContain("nav reģistrēta PVN");
    expect(html).not.toContain("—");
    expect(html).toContain("Starpsumma");
    expect(html).toContain(">Kopā<");
    expect(html).not.toContain("Sub Total");
    expect(html).not.toContain(">Total<");
    expect(html).toContain('lang="lv"');
    expect(html).toContain("charset=\"utf-8\"");
    expect(html).toContain("Rēķins");
    expect(html).toContain("ā");
  });

  it("escapes buyer fields so markup cannot execute", () => {
    const html = buildInvoiceHtml(
      toInvoiceOrderPayload(
        {
          id: "cs_test_xss",
          created: 1_700_000_000,
          amountTotal: 6999,
          currency: "EUR",
          customerEmail: `a@b.example.lv"><img src=x onerror=alert(1)>`,
          customerDetailsEmail: null,
          vin: `WVW"><script>alert(1)</script>`,
          customerName: `<img src=x onerror=alert(1)>`,
          phone: "+37120000000",
          companyName: `SIA "Demo" & <b>Co</b>`,
          companyReg: "40103123456",
          companyAddress: "Rīga",
        },
        "PRV-2026-0002",
      ),
    );
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).toContain("&lt;b&gt;Co&lt;/b&gt;");
    expect(html).toContain("&amp;");
  });
});


const baseOrder = {
  id: "cs_test_design",
  created: 1_700_000_000,
  amountTotal: 9999,
  currency: "EUR",
  customerEmail: "demo@provin.lv",
  customerDetailsEmail: "demo@provin.lv",
  vin: "WVWZZZ3CZWE123456",
  customerName: "Jānis Bērziņš",
};

describe("PROVIN rēķina jaunais dizains (makets A, 16.12)", () => {
  it("nav krāsaina teksta, tumšu fonu, gradientu, ēnu un sānjoslu", () => {
    const html = buildInvoiceHtml(toInvoiceOrderPayload({ ...baseOrder, companyName: "SIA Demo", companyReg: "40000000000" }, "PRV-2026-0100"));
    const css = html.slice(html.indexOf("<style>"), html.indexOf("</style>"));
    expect(css).not.toMatch(/gradient|box-shadow|border-left|border-right:\s*[2-9]px/);
    expect(css).not.toContain("--inv-accent");
    // fona krāsas: tikai balta vai statusa punkta zaļā
    const bgs = [...css.matchAll(/background:([^;}]+)/g)].map((m) => m[1].trim());
    for (const b of bgs) expect(["#fff", "var(--inv-line)"]).toContain(b);
    // teksta krāsas: tikai tinte vai pelēks (CSS mainīgie), nekādu zilu/sarkanu
    const colors = [...css.matchAll(/(?:^|[;{\s])color:([^;}]+)/g)].map((m) => m[1].trim());
    for (const c of colors) expect(["var(--inv-ink)", "var(--inv-muted)"]).toContain(c);
    // zils tikai logo VIN daļā
    expect(html.match(/#0061d2/gi)?.length ?? 0).toBeLessThanOrEqual(1);
    expect(html).toContain('fill="#000000">PRO</tspan>');
    expect(html).toContain(">Apmaksāts<");
    expect(html).not.toContain("<i></i>");
    expect(html).not.toContain("Apmaksāts ar karti");
  });

  it("rindas nosaukums ar produktu pēc checkout_line / summas", () => {
    const t = (checkoutLine: string | null, amountTotal = 9999) =>
      buildInvoiceHtml(toInvoiceOrderPayload({ ...baseOrder, amountTotal, checkoutLine }, "PRV-2026-0110"));
    expect(t("premium")).toContain("Transportlīdzekļa vēstures pārbaude - PROVIN AUDITS");
    expect(t("mini", 3999)).toContain("Transportlīdzekļa vēstures pārbaude - PROVIN MINI");
    expect(t("business", 6999)).toContain("Transportlīdzekļa vēstures pārbaude - PROVIN Business");
    expect(t("dealer", 2499)).toContain("Transportlīdzekļa vēstures pārbaude - Oficiālie dīlera dati");
    expect(t("audit", 3999)).toContain("- PROVIN MINI");
    const unknown = t(null, 5555);
    expect(unknown).toContain("Transportlīdzekļa vēstures pārbaude</p>");
    expect(unknown).not.toContain("Transportlīdzekļa vēstures pārbaude -");
    expect(unknown).toContain("VIN: WVWZZZ3CZWE123456");
  });

  it("privātpersonai nav sniedzēja PVN reģ. nr.; uzņēmumam ir", () => {
    const priv = buildInvoiceHtml(toInvoiceOrderPayload(baseOrder, "PRV-2026-0101"));
    expect(priv).not.toContain("PVN reģ. nr.");
    const biz = buildInvoiceHtml(
      toInvoiceOrderPayload({ ...baseOrder, companyName: "SIA Demo", companyReg: "40000000000", companyVat: "LV40000000000", companyAddress: "Rīga" }, "PRV-2026-0102"),
    );
    expect(biz).toContain("PVN reģ. nr.: LV09118711109");
    expect(biz).toContain("PVN nr.: LV40000000000");
  });

  it("obligātie lauki un «aizstāj rēķinu» piezīme saglabāti", () => {
    const html = buildInvoiceHtml({
      ...toInvoiceOrderPayload(baseOrder, "PRV-2026-0103"),
      replacesInvoiceNote: "PRV-2026-0090",
    });
    for (const needle of ["PRV-2026-0103", "Rēķina Nr.", "Datums", "Pakalpojuma sniedzējs", "Klients", "Nils Valainis", "09118711109", "WVWZZZ3CZWE123456", "Starpsumma", "PVN likme", ">Kopā<", "139.²", "Šis rēķins aizstāj iepriekš izrakstīto rēķinu: PRV-2026-0090"]) {
      expect(html).toContain(needle);
    }
  });

  it("B2B maka papildināšana: bez .LV, bez VIN, bez PVN likmes", () => {
    const html = buildInvoiceHtml(toInvoiceOrderPayload({ ...baseOrder, vin: null, companyName: "SIA Salons" }, "IRS-2026-0007", "b2b_topup"));
    expect(html).not.toContain("PROVIN.LV");
    expect(html).not.toContain(".LV</tspan>");
    expect(html).not.toContain("Transportlīdzekļa VIN");
    expect(html).not.toContain("PVN likme");
    expect(html).not.toContain("PVN reģ. nr.");
    expect(html).toContain("Konta papildināšana");
    expect(html).toContain("IRS-2026-0007");
  });

  it("PDF ģenerējas (privāts, uzņēmums, B2B)", async () => {
    for (const o of [
      toInvoiceOrderPayload(baseOrder, "PRV-2026-0104"),
      { ...toInvoiceOrderPayload({ ...baseOrder, companyName: "SIA Demo", companyReg: "40000000000" }, "PRV-2026-0105"), replacesInvoiceNote: "PRV-2026-0001" },
      toInvoiceOrderPayload({ ...baseOrder, vin: null, companyName: "SIA Salons" }, "IRS-2026-0008", "b2b_topup"),
    ]) {
      const bytes = await buildInvoicePdfBytes(o);
      expect(Buffer.from(bytes.slice(0, 4)).toString()).toBe("%PDF");
      expect(bytes.length).toBeGreaterThan(5000);
    }
  });
});
