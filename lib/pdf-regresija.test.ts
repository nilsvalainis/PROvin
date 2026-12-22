/**
 * Klienta PDF regresija (22.12.2026): 36 izdomāti pasūtījumi x LV/EN/RU/DE. Sargā to, ko atrada pakas 23.12-a salīdzinājums:
 * tulkotā atskaitē nedrīkst mainīties fakti (eļļas intervāli, darbu veids), un standarta teksti nepaliek latviski.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildClientReportDocumentHtml } from "@/lib/client-report-html";
import { clientReportDateLocale, type ClientReportLang } from "@/lib/client-report-i18n";
import {
  PDF_REGRESSION_CASES,
  PDF_REGRESSION_NOW,
  pdfRegressionPayload,
  pdfRegressionPhotos,
  pdfRegressionTranslated,
} from "@/lib/pdf-regresija.fixtures";
import { formatDealerServicePlace } from "@/lib/pdf-dealer-service-visits";
import { plausibleServiceLocation } from "@/lib/service-provider-plausibility";

const LANGS = ["lv", "en", "ru", "de"] as const;

function render(id: string, lang: ClientReportLang): string {
  const c = PDF_REGRESSION_CASES.find((x) => x.id === id)!;
  return buildClientReportDocumentHtml({
    payload: pdfRegressionTranslated(pdfRegressionPayload(c), lang),
    lang,
    portfolio: [],
    pdfInsights: [],
    dateFmt: new Intl.DateTimeFormat(clientReportDateLocale(lang), { dateStyle: "short", timeZone: "UTC" }),
    formatBytes: (n) => `${n} B`,
    ccVinPhotoDataUrls: pdfRegressionPhotos(c),
  });
}

const textOf = (html: string) =>
  html
    .replace(/<(style|script|title)[\s\S]*?<\/\1>/g, " ")
    .replace(/<\/?(?:b|i|strong|em|span)\b[^>]*>/g, "")
    .replace(/<[^>]+>/g, "\n")
    .replace(/&nbsp;|\u00a0|\u202f/g, " ")
    .replace(/[ \t]+/g, " ");

/** Vizīšu veidu čipi secībā (CSS klase nav atkarīga no valodas). */
const visitKinds = (html: string) => [...html.matchAll(/pdf-svc-visit pdf-svc-kind--([a-z_-]+)/g)].map((m) => m[1]);
const readings = (html: string) => (textOf(html).match(/\d[\d ]* km/g) ?? []).sort();

beforeAll(() => {
  vi.useFakeTimers();
  vi.setSystemTime(PDF_REGRESSION_NOW);
});
afterAll(() => {
  vi.useRealTimers();
});

describe("visi gadījumi visās valodās", () => {
  it.each(PDF_REGRESSION_CASES.map((c) => c.id))("%s: bez undefined / NaN, km un darbu veidi kā LV", (id) => {
    const lv = render(id, "lv");
    for (const lang of LANGS) {
      const html = lang === "lv" ? lv : render(id, lang);
      expect(textOf(html)).not.toMatch(/\b(?:undefined|NaN|null|Infinity|Invalid Date)\b|\[object/);
      expect(visitKinds(html), lang).toEqual(visitKinds(lv));
      expect(readings(html), lang).toEqual(readings(lv));
    }
  }, 30_000);
});

describe("tulkota dīlera atskaite", () => {
  it("krieviski paliek eļļas maiņas intervāli un garantijas darbs ir «Гарантия»", () => {
    const ru = textOf(render("mercedes-dileris-ru-darbi", "ru"));
    expect(ru).toContain("Гарантия");
    expect(textOf(render("bmw-dileris", "lv"))).toMatch(/Eļļas maiņas intervāli/i);
    expect(textOf(render("bmw-dileris", "ru"))).toMatch(/Интервалы замены масла/i);
  });

  it("valsts pie dīlera nav divreiz", () => {
    expect(formatDealerServicePlace("BMW Muster, Germany", "ru")).toEqual({ place: "BMW Muster", country: "Германия" });
    expect(formatDealerServicePlace("BMW Muster, Texas", "ru").place).toContain("Texas");
  });

  it.each(["en", "ru", "de"] as const)("standarta teksti nav latviski (%s)", (lang) => {
    const all = ["bmw-business", "jauns-auto-cv-menesis", "toyota-audits-latvija", "kravas-auto-daf"].map((id) => textOf(render(id, lang))).join("\n");
    for (const lv of ["LTAB pārbaude nav iespējama", "Ražots", "Termiņš beidzas", "Nav derīgas apskates", "Vieglais", "Kravas"]) {
      expect(all).not.toContain(lv);
    }
  });
});

describe("dati, kas pakā bija sliktāki nekā main", () => {
  it("dīleris ar «...kirchen» vai uzvārdu paliek, baznīca un viesnīca nē", () => {
    for (const name of ["Wagner Neunkirchen, Germany", "Muster Gelsenkirchen, Germany", "Hotelmann GmbH, Germany", "Hospital Street Lexus, UK"]) {
      expect(plausibleServiceLocation(name)).toBe(name);
    }
    expect(plausibleServiceLocation("Evangelische Kirche, Germany")).toBe("Germany");
    expect(plausibleServiceLocation("Hotel Muster, Germany")).toBe("Germany");
  });

  it("«Ražots» laika joslā ir pirms pirmās reģistrācijas", () => {
    const t = textOf(render("jauns-auto-cv-menesis", "lv"));
    const timeline = t.slice(t.indexOf("Vēstures kopsavilkums"));
    expect(timeline).toContain("Ražots");
    expect(timeline.indexOf("Ražots")).toBeLessThan(timeline.indexOf("Pirmā reģistrācija"));
    expect(timeline).not.toContain("01.05.2026");
  });
});

describe("jauda dažādos avotos", () => {
  it("atšķirību rāda ar abiem avotiem", () => {
    expect(textOf(render("porsche-jauda-atskiras", "lv"))).toContain("240 kW (CSDD) / 250 kW (dīlera dati)");
    expect(textOf(render("porsche-jauda-atskiras", "ru"))).toContain("240 kW (CSDD) / 250 kW (данные дилера)");
  });

  it("vienādai jaudai viens skaitlis", () => {
    expect(textOf(render("bmw-audits-pilns", "lv"))).toContain("3,0 l · 195 kW\n");
  });
});

it("viens avots kartītē - viens punkts; viens kods vienskaitlī", () => {
  const html = render("bmw-audits-pilns", "lv");
  for (const m of html.matchAll(/<span class="pdf-life-srcs[^"]*">([\s\S]*?)<\/span><\/p>/g)) {
    const keys = [...m[1]!.matchAll(/pdf-src-dot--(\w+)/g)].map((x) => x[1]);
    expect(new Set(keys).size).toBe(keys.length);
  }
  expect(textOf(html)).toContain("1 tehnisks ražošanas kods");
});

it("ātrumkārbas rūpnīcas nosaukums paliek angliski visās valodās", () => {
  for (const lang of LANGS) expect(textOf(render("mercedes-dileris-ru-darbi", lang))).toContain("9G-TRONIC");
});
