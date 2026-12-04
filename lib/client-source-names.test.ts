import { describe, expect, it } from "vitest";
import { clientSourceName, sweepClientSourceNames } from "@/lib/client-source-names";
import { lintClientReportPdfHtml } from "@/lib/client-report-pdf-lint";

describe("klienta avotu nosaukumi (Nils 04.12)", () => {
  it("kartējums visās 4 valodās", () => {
    expect(clientSourceName("mnt_ee", "lv")).toBe("Igaunijas reģistrs");
    expect(clientSourceName("mnt_ee", "en")).toBe("Estonian register");
    expect(clientSourceName("lkf_ee", "ru")).toBe("ОСАГО Эстонии");
    expect(clientSourceName("carinfo", "de")).toBe("Nationale Register");
  });

  it("starpnieku nosaukumi un saites no HTML pazūd, vispārīgs apzīmējums paliek", () => {
    const html = `<div class="x"><b>MNT.EE - Igaunijas reģistrs</b><p>Avots: DĀNIJAS REĢISTRI (car.info)</p><p>Aprēķinātais nobraukums (car.info aprēķins, nav rādījums)</p><p>Dati no <a href="https://www.finnik.nl/x">Finnik</a> un LKF.EE - Igaunijas OCTA</p><p>Transpordiamet / mnt.ee</p><span aria-label="car.info">x</span></div><style>.car\\.info{color:#000}</style>`;
    const out = sweepClientSourceNames(html, "lv");
    expect(out).toContain("Igaunijas reģistrs");
    expect(out).toContain("Avots: DĀNIJAS REĢISTRI</p>");
    expect(out).toContain("(aprēķins, nav rādījums)");
    expect(out).toContain("Igaunijas OCTA");
    expect(out.replace(/<style[\s\S]*<\/style>/, "")).not.toMatch(/car\.info|mnt\.ee|finnik|LKF/i);
    expect(lintClientReportPdfHtml(out.replace(/<style[\s\S]*<\/style>/, ""), "lv").filter((f) => f.rule === "source-leak")).toEqual([]);
  });

  it("citā valodā bez LV atlikumiem", () => {
    expect(sweepClientSourceNames("<p>Data from car.info</p>", "en")).toBe("<p>Data from National registers</p>");
    expect(sweepClientSourceNames("<p>Nav minēts</p>", "lv")).toBe("<p>Nav minēts</p>");
  });
});
