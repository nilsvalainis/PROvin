/**
 * Klienta PDF noformējuma lints (Nils 04.12: «Mēs visu laiku risinam elementāras lietas, kuras pietiek vienreiz
 * rūpīgi pārbaudīt un sakārtot»). Šis tests stāv CI: jauna sadaļa ar etiķeti mazajiem burtiem, garo defisi,
 * «undefined», 1 punkta grafiku, tukšu sadaļu, krāsainiem burtiem vai kreiso joslu neiziet cauri.
 * Visi dati izdomāti (publisks repo).
 */
import { beforeEach, describe, expect, it } from "vitest";
import { setEcbDailyRatesForTests } from "@/lib/currency-eur-convert";
import {
  buildClientReportDocumentHtml,
  getClientReportPrintCss,
  type ClientReportPayload,
} from "@/lib/client-report-html";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import { lvResiduePayload, lvResiduePhotoMap, lvResidueSparsePayload } from "@/lib/client-report-lv-residue.fixtures";
import {
  applyPdfTextNormalization,
  countPdfLintFindings,
  extractPdfStyleCss,
  lintClientReportPdfCss,
  lintClientReportPdfHtml,
  type PdfLintRule,
} from "@/lib/client-report-pdf-lint";
import { buildPdfKvPairHtml, polishPdfFactCardRows } from "@/lib/pdf-fact-card";
import { formatShortMonthsDuration } from "@/lib/pdf-dealer-timeline";
import { dropRedundantZeroKmRows, type UnifiedMileageRow } from "@/lib/unified-mileage";
import { capitalizeFactValue } from "@/lib/vin-sources/translate-lv";

beforeEach(() => {
  setEcbDailyRatesForTests({ date: "2026-10-15", rates: { USD: 1.09, GBP: 0.85, PLN: 4.3, SEK: 11.3, CZK: 25 } });
});

function doc(body: string): string {
  return `<!doctype html><html><head><style>.x{color:#0f172a}</style></head><body class="provin-report-doc"><div class="sheet">${body}</div></body></html>`;
}

function rules(html: string, lang: ClientReportLang = "lv"): PdfLintRule[] {
  return lintClientReportPdfHtml(html, lang).map((f) => f.rule);
}

describe("lints: iekļautais elements nešķir teksta mezglus", () => {
  it("«A<span>piebilde</span>, B» nav «A , B»", async () => {
    const { lintClientReportPdfHtml: lintClientReportHtml } = await import("@/lib/client-report-pdf-lint");
    const html = '<html><body><ul><li>Mazā apkope<span> - piebilde</span>, HHC</li></ul></body></html>';
    const f = lintClientReportHtml(html, "lv");
    expect(f.filter((x) => x.rule === "placeholder")).toEqual([]);
  });
});

describe("lints atrod katru kļūdu tipu", () => {
  it("etiķete ar mazo burtu (arī svg ass, čips, tabulas šūna)", () => {
    expect(rules(doc(`<table class="pdf-v1-kv"><tbody><tr><td>pirmā reģistrācija</td><td>16.12.2024</td></tr></tbody></table>`))).toContain("lowercase-start");
    expect(rules(doc(`<svg class="pdf-dealer-cover-curve"><text class="pdf-dealer-cover-unit">tūkst. km</text></svg>`))).toContain("lowercase-start");
    expect(rules(doc(`<div><span class="pdf-svc-tag">apkope</span></div>`))).toContain("lowercase-start");
  });

  it("vienības, zīmoli, saites un teksts teikuma vidū nav kļūda", () => {
    const ok = doc(
      `<p>Nobraukums <span class="pdf-x">pēc</span> apkopes</p><table class="pdf-v1-kv"><tbody><tr><td>Jauda</td><td>km</td></tr><tr><td>Avots</td><td>e.csdd, 05.11.2026</td></tr></tbody></table><p class="pdf-src-tag__name">ss.lv</p><p><a href="https://x.lv">https://x.lv</a></p><p>xDrive30d</p>`,
    );
    expect(rules(ok)).not.toContain("lowercase-start");
  });

  it("aizpildītāji, garās defises, mīnusa zīme", () => {
    expect(rules(doc(`<p>undefined</p>`))).toContain("placeholder");
    expect(rules(doc(`<p>Cena: NaN €</p>`))).toContain("placeholder");
    expect(rules(doc(`<p>Dīleris · · Vācija</p>`))).toContain("placeholder");
    expect(rules(doc(`<p class="pdf-x">· 04.12.2026</p>`))).toContain("placeholder");
    expect(rules(doc(`<table class="pdf-v1-kv"><tbody><tr><td>Krāsa</td><td>-</td></tr></tbody></table>`))).toContain("placeholder");
    expect(rules(doc(`<p>2020 – 2024</p>`))).toContain("long-dash");
    expect(rules(doc(`<p>−39 578 km</p>`))).toContain("long-dash");
    // Daudzkolonnu žurnālā «-» ir tukša šūna, nevis aizpildītājs.
    expect(rules(doc(`<table class="pdf-v1-kv pdf-v1-kv--outvin-log"><tbody><tr><td>01.01.2020</td><td>-</td><td>Pārdots</td></tr></tbody></table>`))).not.toContain("placeholder");
  });

  it("grafiks ar 1 punktu un sadaļa tikai ar virsrakstu", () => {
    expect(rules(doc(`<svg class="pdf-src-mileage-spark-svg" data-pdf-chart-points="1"><circle/></svg>`))).toContain("chart-few-points");
    expect(rules(doc(`<svg class="pdf-mh-chart"><circle/></svg>`))).toContain("chart-few-points");
    expect(rules(doc(`<svg class="pdf-mh-chart" data-pdf-chart-points="3"></svg>`))).not.toContain("chart-few-points");
    expect(
      rules(doc(`<div class="pdf-unified-mileage-zone pdf-surface-card"><div class="pdf-sec-head"><h2 class="pdf-sec">IZSOLES</h2></div><div class="pdf-source-section-body"></div></div>`)),
    ).toContain("empty-block");
  });

  it("krāsaini burti un kreisā josla (inline un CSS)", () => {
    expect(rules(doc(`<p style="color:#B91C1C">Kritums</p>`))).toContain("colored-text");
    expect(rules(doc(`<div style="border-left:3px solid #0061D2">Piezīme</div>`))).toContain("left-bar");
    const css = lintClientReportPdfCss(`.a b{color:#B45309}.note{border-left:2px solid #CBD5E1}.pdf-sec-head .pdf-ico{color:#0061D2}.ok{color:#64748b}`);
    expect(css.map((f) => f.rule).sort()).toEqual(["colored-text", "left-bar"]);
  });

  it("dublikāti: tā pati rinda divreiz, tas pats fakts zem divām etiķetēm", () => {
    expect(rules(doc(`<table><tbody><tr><td>05.10.2021</td><td>6</td></tr><tr><td>05.10.2021</td><td>6</td></tr></tbody></table>`))).toContain("duplicate");
    expect(
      rules(doc(`<table class="pdf-v1-kv"><tbody><tr><td>Ierobežojumi</td><td>Auto noņemts no reģistra</td></tr><tr><td>Piezīmes</td><td>Auto noņemts no reģistra</td></tr></tbody></table>`)),
    ).toContain("duplicate");
  });

  it("kartītes galvenā vērtība > 20 zīmēm (lūzt 2 rindās)", () => {
    expect(rules(doc(`<div class="pdf-svc-summary__cell"><span>Garākais pārtraukums</span><b>6 gadi 1 mēnesis, 40 865 km</b></div>`))).toContain("card-value-long");
    expect(rules(doc(`<div class="pdf-svc-summary__cell"><span>Garākais pārtraukums</span><b class="pdf-svc-summary__v--compact">12 g. 11 mēn. · 240 865 km</b></div>`))).not.toContain("card-value-long");
  });

  it("starpnieku avotu nosaukumi un saites klientam (Nils 04.12)", () => {
    expect(rules(doc(`<div class="pdf-top6-src"><b>car.info</b><i>ZVIEDRIJAS REĢISTRI</i></div>`))).toContain("source-leak");
    expect(rules(doc(`<p>Avots: DĀNIJAS REĢISTRI (car.info)</p>`))).toContain("source-leak");
    expect(rules(doc(`<h2>MNT.EE - Igaunijas reģistrs</h2>`))).toContain("source-leak");
    expect(rules(doc(`<p>Dati: <a href="https://www.finnik.nl/kenteken/x">atvērt</a></p>`))).toContain("source-leak");
    expect(rules(doc(`<p>nummerplade.net rādījums</p>`))).toContain("source-leak");
    // Atļautie: vispārīgs datu tips, autoDNA / CARFAX / CSDD / oficiālie reģistri.
    const ok = doc(`<div><b>ZVIEDRIJAS REĢISTRI</b><i>Valsts reģistrs</i><b>CARFAX</b><b>Traficom</b><b>autoDNA</b></div>`);
    expect(rules(ok)).not.toContain("source-leak");
  });

  it("angļu teksts LV atskaites laika joslā (CARFAX / car.info)", () => {
    for (const t of ["Vehicle for sale", "Used as a personal vehicle", "Vehicle repaired", "Low beam incorrectly adjusted", "Mileage judgement", "Importēts no Zviedrija uz the"]) {
      const r = rules(doc(`<table><tbody><tr><td>06.02.2021</td><td>${t}</td></tr></tbody></table>`));
      if (t.startsWith("Importēts")) continue;
      expect(r, t).toContain("english-text");
    }
    const good = doc(`<table><tbody><tr><td>Veikts remonts</td></tr><tr><td>Cits notikums (Something odd happened)</td></tr><tr><td>Aprīkojums</td></tr></tbody></table>`);
    expect(rules(good)).not.toContain("english-text");
    // EN atskaitē tas nav kļūda.
    expect(rules(doc(`<p>Vehicle for sale</p>`), "en")).not.toContain("english-text");
  });

  it("«Nav datu» ar fona čipu", () => {
    expect(rules(doc(`<div class="pdf-pill">Nav datu</div>`))).toContain("nodata-chip");
    expect(rules(doc(`<div class="pdf-svc-summary__cell"><span>Kampaņas veiktas</span><b>Nav datu</b></div>`))).not.toContain("nodata-chip");
    expect(lintClientReportPdfCss(`.pdf-svc-summary__cell--nodata b{background:#EEF0F3;padding:0 5px}`).map((f) => f.rule)).toContain("nodata-chip");
    expect(lintClientReportPdfCss(`.pdf-svc-summary__cell--nodata b{color:#0f172a}`).map((f) => f.rule)).not.toContain("nodata-chip");
  });

  it("neiztulkotas etiķetes", () => {
    expect(rules(doc(`<table><thead><tr><th>Stāvoklis</th></tr></thead></table>`), "en")).toContain("untranslated");
    expect(rules(doc(`<table><thead><tr><th>Mileage date</th></tr></thead></table>`), "lv")).toContain("untranslated");
    // «ražotāja» nav igauņu «ja» (garumzīme nav vārda robeža).
    expect(rules(doc(`<table><thead><tr><th>Pret ražotāja intervālu</th></tr></thead></table>`), "lv")).not.toContain("untranslated");
  });
});

describe("vienota tīrīšana (sistēmiski, nevis katrā sadaļā)", () => {
  it("applyPdfTextNormalization: etiķetes ar lielo burtu, defises īsas, teikumi / saites / stils neaizskarti", () => {
    const html = doc(
      `<table class="pdf-v1-kv"><tbody><tr><td>pirmā reģistrācija</td><td>melna</td></tr></tbody></table><svg class="pdf-dealer-cover-curve"><text class="pdf-dealer-cover-unit">tūkst. km</text></svg><p>Nobraukums <b>pēc</b> apkopes − 5 km – labi</p><p><a href="#">www.provin.lv</a></p><p class="pdf-src-tag__name">ss.lv</p>`,
    );
    const out = applyPdfTextNormalization(html);
    expect(out).toContain("<td>Pirmā reģistrācija</td><td>Melna</td>");
    expect(out).toContain(">Tūkst. km<");
    expect(out).toContain("Nobraukums <b>pēc</b> apkopes - 5 km - labi");
    expect(out).toContain(">www.provin.lv<");
    expect(out).toContain(">ss.lv<");
    expect(out).toContain("<style>.x{color:#0f172a}</style>");
    expect(lintClientReportPdfHtml(out)).toEqual([]);
  });

  it("etiķešu tabula: bez tukšām vērtībām, ar lielo burtu, bez dublikātiem", () => {
    const html = buildPdfKvPairHtml([
      { k: "pirmā reģistrācija", v: "16.12.2024" },
      { k: "Krāsa", v: "-" },
      { k: "Kopējā jauda", v: "140 kW / 190 hp" },
      { k: "Iekšdedzes motora jauda", v: "140 kW / 190 hp" },
      { k: "pirmā reģistrācija", v: "16.12.2024" },
    ]);
    expect(html).toContain('pdf-csddx-gk">Pirmā reģistrācija<');
    expect(html).not.toContain("Krāsa");
    expect(html).not.toContain("Iekšdedzes");
    expect(html.match(/Pirmā reģistrācija/g)).toHaveLength(1);
  });

  it("fakti: «Piezīmes» neatkārto «Ierobežojumi»; iekavas teikuma vidū ar mazo burtu", () => {
    const rows = polishPdfFactCardRows([
      { k: "Ierobežojumi", v: "Auto noņemts no reģistra." },
      { k: "Piezīmes", v: "Auto noņemts no reģistra." },
      { k: "Piezīmes", v: "Cits fakts" },
    ]);
    expect(rows.map((r) => r.k)).toEqual(["Ierobežojumi", "Piezīmes"]);
    expect(capitalizeFactValue("nav nesamaksāta papildu (dīzeļa) nodokļa")).toBe("Nav nesamaksāta papildu (dīzeļa) nodokļa");
    expect(capitalizeFactValue("Alteration ban (oriģināls)")).toBe("Alteration ban (oriģināls)");
    expect(capitalizeFactValue("GF-FORSIKRING A/S (beigusies)")).toBe("GF-FORSIKRING A/S (Beigusies)");
  });

  it("īss ilgums kartītēm visās 4 valodās", () => {
    expect(formatShortMonthsDuration(73, "lv")).toBe("6 g. 1 mēn.");
    expect(formatShortMonthsDuration(73, "en")).toBe("6 yr 1 mo");
    expect(formatShortMonthsDuration(73, "ru")).toBe("6 г. 1 мес.");
    expect(formatShortMonthsDuration(73, "de")).toBe("6 J. 1 Mon.");
    expect(formatShortMonthsDuration(10, "lv")).toBe("10 mēn.");
    expect(formatShortMonthsDuration(24, "lv")).toBe("2 g.");
  });

  it("0 km «pirmā reģistrācija» blakus jauna auto rādījumam netiek rādīta; reāla korekcija paliek", () => {
    const row = (date: string, odometer: string, t: number): UnifiedMileageRow =>
      ({ date, odometer, sortableTime: t, sourceLabel: "X", sourceOrder: t } as unknown as UnifiedMileageRow);
    const d = (s: string) => Date.parse(s);
    const kept = dropRedundantZeroKmRows([
      row("15.04.2011", "0", d("2011-04-15")),
      row("04.2011", "13", d("2011-04-01")),
      row("01.01.2020", "0", d("2020-01-01")),
      row("01.02.2020", "150 000", d("2020-02-01")),
    ]);
    expect(kept.map((r) => r.date)).toEqual(["04.2011", "01.01.2020", "01.02.2020"]);
  });
});

type Case = { name: string; payload: () => ClientReportPayload; langs: ClientReportLang[]; photos?: boolean };

const CASES: Case[] = [
  { name: "pilnā (CSDD, LTAB, CARFAX, izsoles, mērījumi)", payload: () => lvResiduePayload({ measurements: true, auctions: true }), langs: ["lv", "en", "ru", "de"], photos: true },
  { name: "izvilkums", payload: () => lvResiduePayload({ izvilkums: true }), langs: ["lv"] },
  { name: "skops pasūtījums", payload: () => lvResidueSparsePayload(), langs: ["lv", "en"] },
  { name: "dīlera atskaite", payload: () => ({ ...lvResiduePayload(), pdfReportKind: "dealer" }), langs: ["lv", "de"] },
  { name: "Business", payload: () => ({ ...lvResiduePayload({ auctions: true }), pdfReportKind: "business" }), langs: ["lv"] },
];

describe("gatavās atskaites (fikstūras): 0 atradumu", () => {
  for (const c of CASES) {
    for (const lang of c.langs) {
      it(`${c.name} · ${lang}`, () => {
        const html = buildClientReportDocumentHtml({
          payload: c.payload(),
          lang,
          portfolio: [],
          pdfInsights: [],
          dateFmt: new Intl.DateTimeFormat("lv-LV", { dateStyle: "long" }),
          formatBytes: (n) => `${n} B`,
          ...(c.photos ? { ccVinPhotoDataUrls: lvResiduePhotoMap(), incidentPhotoDataUrls: lvResiduePhotoMap() } : {}),
        });
        const findings = lintClientReportPdfHtml(html, lang);
        // EN/RU/DE: piegādātāju datu teksts (piem. TheCarApi bojājumu veidi) iet AI atlieku tulkojumā; statiskais
        // apvalks gan jābūt iztulkotam - to pārbauda client-report-lv-residue.test.ts.
        const strict = findings.filter((f) => lang === "lv" || f.rule !== "untranslated");
        expect(strict, JSON.stringify(strict.slice(0, 8), null, 1)).toEqual([]);
        expect(lintClientReportPdfCss(extractPdfStyleCss(html))).toEqual([]);
      });
    }
  }

  it("drukas CSS: vienotais mērogs (tokens) un 0 krāsainu burtu / kreiso joslu", () => {
    const css = getClientReportPrintCss();
    for (const token of ["--pdf-gap-section", "--pdf-gap-block", "--pdf-gap-heading", "--pdf-gap-row", "--pdf-ink-muted"]) {
      expect(css).toContain(token);
    }
    expect(lintClientReportPdfCss(css)).toEqual([]);
    expect(countPdfLintFindings([])).toMatchObject({ "lowercase-start": 0, duplicate: 0, "card-value-long": 0 });
  });
});
