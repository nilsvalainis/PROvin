import { describe, expect, it } from "vitest";
import { buildClientReportDocumentHtml, type ClientReportLang, type ClientReportPayload } from "@/lib/client-report-html";
import { lintClientReportPdfHtml } from "@/lib/client-report-pdf-lint";
import {
  emptyLtabCertificate,
  formatLtabInsuredDuration,
  ltabCertificateInsuredPeriod,
  type LtabCertificate,
} from "@/lib/ltab-report-extract";
import { mergePdfVisibility } from "@/lib/pdf-visibility";

/** Izdomāti dati (nav īsts auto / numurs). */
const CERT: LtabCertificate = {
  ...emptyLtabCertificate(),
  issuedAt: "04.12.2026 10:15:00",
  makeModel: "TESTA AUTO X1",
  year: "2015",
  plate: "AB1234",
  accidentCount: "2",
  insuredFrom: "02.08.2022",
  insuredTo: "02.08.2027",
  insuredDays: "1826",
  claims: [
    { date: "18.12.2024", time: "09:10", status: "Cietušais", amount: "208.49" },
    { date: "03.03.2023", time: "14:30", status: "Atbildīgs", amount: "1140.00" },
  ],
};

function render(certificate: LtabCertificate, lang: ClientReportLang = "lv"): string {
  return buildClientReportDocumentHtml({
    payload: {
      sessionId: "cs_test_ltab_a",
      vin: "WAUZZZ4G5GN000001",
      created: Date.now(),
      amountTotal: 7999,
      currency: "eur",
      paymentStatus: "paid",
      listingUrl: null,
      customerEmail: null,
      customerPhone: null,
      customerName: null,
      contactMethod: null,
      notes: null,
      csdd: "",
      ltab: "",
      tirgus: "",
      citi: "",
      iriss: "",
      apskatesPlāns: "",
      tehniskoRiskuAnalize: "",
      cenasAtbilstiba: "",
      manualLtabBlock: { rows: [], comments: "", certificate },
      pdfVisibility: mergePdfVisibility({ ltab: true, unifiedIncidents: false }),
    } as unknown as ClientReportPayload,
    portfolio: [],
    pdfInsights: [],
    dateFmt: new Intl.DateTimeFormat("lv-LV"),
    formatBytes: () => "0 B",
    lang,
  });
}

const ltabPart = (html: string) => {
  const i = html.indexOf('class="pdf-ltab-cert"');
  const j = html.indexOf("pdf-ltab-izzi-footer", i);
  return html.slice(i, html.indexOf("</p>", j) + 4);
};

describe("LTAB PDF variants A: kartītes + tabula", () => {
  it("rāda 3 kartītes, tabulu ar lomu žetoniem un abas lomu piezīmes", () => {
    const out = ltabPart(render(CERT));
    expect(out).toContain("pdf-ltab-stats--3");
    expect(out).toContain(">Negadījumi<");
    expect(out).toContain(">Zaudējumu summa<");
    expect(out).toContain("1 348,49 €");
    expect(out).toContain(">Apdrošināts<");
    expect(out).toContain("4 g. 4 mēn.");
    expect(out).toContain("Kopš 02.08.2022");
    expect(out).toContain("LTAB izziņa uz 04.12.2026");
    expect(out).toContain('<span class="pdf-ltab-chip">Cietušais</span>');
    expect(out).toContain('<span class="pdf-ltab-chip pdf-ltab-chip--dark">Vainīgais</span>');
    expect(out).toContain("18.12.2024");
    expect(out).not.toContain("09:10");
    expect(out).toContain("šī auto vadītājs nebija vainīgs.");
    expect(out).toContain("vainīgs bija šī auto vadītājs; šī auto bojājumu apjoms nav zināms.");
    expect(out).toContain("<span>Avots:</span> LTAB, OCTA informācijas sistēma. Izziņa sagatavota automātiski.");
    expect(out).not.toContain("Transportlīdzeklis");
    expect(out).not.toContain("Laikā no");
  });

  it("lomu piezīme tikai tām lomām, kas ir tabulā", () => {
    const onlyVictim = ltabPart(render({ ...CERT, accidentCount: "1", claims: [CERT.claims[0]!] }));
    expect(onlyVictim).toContain("šī auto vadītājs nebija vainīgs.");
    expect(onlyVictim).not.toContain("bojājumu apjoms nav zināms");
    const onlyGuilty = ltabPart(render({ ...CERT, accidentCount: "1", claims: [CERT.claims[1]!] }));
    expect(onlyGuilty).toContain("bojājumu apjoms nav zināms");
    expect(onlyGuilty).not.toContain("nebija vainīgs");
  });

  it("apdrošināšanas periods skaitās līdz izziņas datumam, ne līdz polises beigām", () => {
    const p = ltabCertificateInsuredPeriod(CERT)!;
    expect(formatLtabInsuredDuration(p)).toBe("4 g. 4 mēn.");
    expect(p.since).toBe("02.08.2022");
    // Polise beigusies pirms izziņas datuma: līdz polises beigām.
    const ended = ltabCertificateInsuredPeriod({ ...CERT, insuredTo: "02.08.2024" })!;
    expect(formatLtabInsuredDuration(ended)).toBe("2 g.");
    expect(formatLtabInsuredDuration(ltabCertificateInsuredPeriod({ ...CERT, insuredFrom: "20.11.2026" })!)).toBe("14 d.");
    expect(formatLtabInsuredDuration(ltabCertificateInsuredPeriod({ ...CERT, insuredFrom: "01.05.2026" })!)).toBe("7 mēn.");
  });

  it("bez perioda: tikai 2 kartītes", () => {
    const out = ltabPart(render({ ...CERT, insuredFrom: "", insuredTo: "", insuredDays: "" }));
    expect(out).toContain("pdf-ltab-stats--2");
    expect(out).not.toContain(">Apdrošināts<");
  });

  it("nav negadījumu: īss teksts + Apdrošināts kartīte, bez tabulas un piezīmēm", () => {
    const out = ltabPart(render({ ...CERT, accidentCount: "0", claims: [] }));
    expect(out).toContain("Negadījumi nav reģistrēti");
    expect(out).toContain("pdf-ltab-stats--1");
    expect(out).toContain(">Apdrošināts<");
    expect(out).not.toContain(">Zaudējumu summa<");
    expect(out).not.toContain("pdf-ltab-tbl");
    expect(out).not.toContain("pdf-ltab-remarks");
  });

  it("«Norakstāms» kā reāls statuss paliek vienā rindā; standarta galviņas frāzes nav", () => {
    const out = ltabPart(
      render({ ...CERT, accidentCount: "1", claims: [{ date: "01.02.2024", time: "", status: "Norakstāms", amount: "5000.00" }] }),
    );
    expect(out).toContain("Vienā no gadījumiem transportlīdzeklis atzīts par norakstāmu.");
    expect(out).not.toContain("cietis vai norakstāms");
    expect(ltabPart(render(CERT))).not.toContain("norakstām");
  });

  it("4 valodās: nav latviešu atlieku, PDF lints tīrs", () => {
    const expected = {
      en: ["LTAB certificate as of 04.12.2026", "Incidents", "Loss amount", "Insured", "4 yrs 4 mos", "Since 02.08.2022", "Injured party", "At fault", "Role", "the driver of this car was not at fault."],
      ru: ["Справка LTAB на 04.12.2026", "ДТП", "Сумма убытков", "Застрахован", "4 г. 4 мес.", "С 02.08.2022", "Потерпевший", "Виновник", "Роль", "водитель этого авто не был виновен."],
      de: ["LTAB-Bescheinigung vom 04.12.2026", "Unfälle", "Schadenssumme", "Versichert", "4 J. 4 Mon.", "Seit 02.08.2022", "Geschädigter", "Verursacher", "Rolle", "der Fahrer dieses Fahrzeugs war nicht schuld."],
    } as const;
    for (const lang of ["en", "ru", "de"] as const) {
      const out = ltabPart(render(CERT, lang));
      for (const t of expected[lang]) expect(out, `${lang}: ${t}`).toContain(t);
      expect(out, lang).not.toContain("Negadījumi");
      expect(out, lang).not.toContain("Cietušais");
      expect(out, lang).not.toContain("OCTA informācijas");
      expect(out, lang).not.toContain("Avots");
      expect(out, lang).not.toContain("Kopš");
    }
    for (const lang of ["lv", "en", "ru", "de"] as const) {
      const findings = lintClientReportPdfHtml(render(CERT, lang), lang).filter((f) => /ltab/.test(f.where));
      expect(findings, lang).toEqual([]);
    }
  });
});
