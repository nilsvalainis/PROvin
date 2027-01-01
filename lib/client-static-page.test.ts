import { describe, expect, it } from "vitest";
import { clientProductPitch } from "@/lib/client-page-copy";
import { clientStaticPageResponse } from "@/lib/client-static-page";

describe("klienta saišu kļūdu lapa (agrāk kails teksts uz balta fona)", () => {
  it("HTML klienta valodā ar kontaktiem, noindex, bez kešošanas; teksts ekranēts", async () => {
    const res = clientStaticPageResponse(410, { lang: "de", title: "<b>x</b>.", body: "y & z" });
    const html = await res.text();
    expect(res.status).toBe(410);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
    expect(html).toContain('lang="de"');
    expect(html).toContain("<h1>&lt;b&gt;x&lt;/b&gt;</h1>");
    expect(html).toContain("y &amp; z");
    expect(html).toContain("mailto:info@provin.lv");
  });
});

describe("«ko saņemsi» apmaksas saitē", () => {
  it("dīlera dati sola atmaksu, audits - ne; brīvs produkta nosaukums neko nesola", () => {
    expect(clientProductPitch("dealer", "Oficiālā dīlera dati", "lv")?.points.join(" ")).toContain("100% atmaksa");
    expect(clientProductPitch("audit", "PROVIN AUDITS", "lv")?.points.join(" ")).not.toContain("atmaksa");
    expect(clientProductPitch("audit", "Konsultācija", "lv")).toBeNull();
    for (const l of ["en", "de", "ru"]) expect(clientProductPitch("audit", "PROVIN AUDITS", l)?.points.join(" ")).not.toMatch(/[āēīūčšžņļķģ]/i);
  });
});
