/** Pārbaude pirms sūtīšanas (22.12.2026): tests katram nosacījumam + tīri pasūtījumi bez viltus brīdinājumiem. Dati izdomāti. */
import { describe, expect, it } from "vitest";

import { createDefaultSourceBlocks, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { buildClientReportDocumentHtml } from "@/lib/client-report-html";
import { lvResiduePayload, lvResiduePhotoMap } from "@/lib/client-report-lv-residue.fixtures";
import { applyClientReportTranslatedTexts, collectClientReportTranslatableTexts } from "@/lib/client-report-translatable-fields";
import { buildLawOrderContext } from "@/lib/law-order-context";
import { DEFAULT_PDF_VISIBILITY, defaultPdfVisibilityForOrder, type PdfVisibilitySettings } from "@/lib/pdf-visibility";
import { checkPreparedReportHtml, findLatvianResidue, preSendCheck, type PreSendCheckInput, type PreparedReportCheck } from "@/lib/pre-send-check";
import { reportBasisFromServer, type ServerReportState } from "@/lib/report-send-freshness";

const VIN = "WBA00000000000001";
const NOW = new Date("2026-12-22T10:00:00Z");

function blocks(): WorkspaceSourceBlocks {
  const b = createDefaultSourceBlocks();
  b.csdd = { ...b.csdd, makeModel: "BMW 530D", firstRegistration: "12.03.2015", comments: "Reģistra dati saskan ar pārējiem avotiem." };
  b.autodna = {
    ...b.autodna,
    serviceHistory: [
      { date: "12.03.2018", odometer: "90000", country: "Vācija" },
      { date: "14.05.2022", odometer: "160000", country: "Vācija" },
    ],
    comments: "Nobraukums pieaug vienmērīgi.",
  } as typeof b.autodna;
  return b;
}

const RISKS =
  "EGR dzesētājs\nŠim dzinējam raksturīga EGR dzesētāja noplūde, kas laika gaitā var bojāt ieplūdes kolektoru.\n\nPiekare\nPriekšējās piekares bukses šajā nobraukuma posmā var būt nodilušas.";
const SUMMARY =
  "Izvērtējot pieejamos datus, būtiski šķēršļi automašīnas iegādei netika konstatēti.\n\nAuto lietots Vācijā, rādījumi pieaug vienmērīgi.\n\nSvarīgākais tehniskais risks ir EGR dzesētāja noplūde, tāpēc to ieteicams pārbaudīt pirms iegādes.";

type Over = Partial<Omit<PreSendCheckInput, "texts" | "prePdf">> & { texts?: Partial<PreSendCheckInput["texts"]> };

function input(over: Over = {}): PreSendCheckInput {
  const { texts: t, ...rest } = over;
  const b2b = rest.b2b ?? false;
  const visibility: PdfVisibilitySettings = rest.visibility ?? { ...DEFAULT_PDF_VISIBILITY };
  const texts = {
    tehniskoRiskuAnalize: RISKS,
    iriss: SUMMARY,
    apskatesPlāns: "Virsbūve\nAr krāsas biezuma mērītāju izmērīt durvis un spārnus.",
    mileageComment: "Nobraukums no 90 000 km līdz 160 000 km pieaug vienmērīgi.",
    incidentsComment: "",
    sourceBlocks: blocks(),
    ...t,
  };
  const sb = texts.sourceBlocks;
  return {
    kind: "audits",
    lang: "lv",
    orderKind: "audits",
    b2b,
    mini: false,
    clientLang: "lv",
    sourceIssues: [],
    pdf: null,
    ...rest,
    visibility,
    texts,
    prePdf: {
      summaryInput: { csddForm: sb.csdd, autoRecordsBlock: sb.auto_records, manualVendorBlocks: [] },
      tiles: [],
      lifecycleEvents: [],
      timing: null,
      order: buildLawOrderContext({ sourceBlocks: sb, vin: VIN, b2b, pdfVisibility: visibility, now: NOW }),
    },
  };
}

const run = (over?: Over) => preSendCheck(input(over));
const ids = (over?: Over) => run(over).reasons.map((r) => r.id.split(":")[0]);
const text = (over?: Over) => run(over).reasons.map((r) => `${r.title} ${r.values.map((v) => v.value).join(" ")}`).join("\n");

describe("tīrs pasūtījums - gatavs, bez viltus brīdinājumiem", () => {
  it("privāts, latviski", () => {
    expect(run()).toEqual({ ready: true, reasons: [] });
  });

  it("B2B partneris: tikai kopsavilkums un avoti, bez riskiem / apskates / sludinājuma", () => {
    const visibility = {
      ...defaultPdfVisibilityForOrder({ partnerId: "p_test" }),
      irissTechnicalRisks: false,
      irissInspection: false,
      sludinajums: false,
    };
    const iriss = "Izvērtējot pieejamos datus, būtiski šķēršļi automašīnas iegādei netika konstatēti.\n\nAuto lietots Vācijā, rādījumi pieaug vienmērīgi.";
    expect(run({ b2b: true, kind: "business", orderKind: "business", visibility, clientLang: null, texts: { iriss } })).toEqual({ ready: true, reasons: [] });
  });

  it("svaigs angļu PDF ar pilnu tulkojumu", () => {
    const check: PreparedReportCheck = { lang: "en", translated: true, residue: [], lint: [] };
    const server: ServerReportState = { revision: 3, checksum: "c", orderEdits: {} };
    expect(run({ lang: "en", clientLang: "en", pdf: { basis: reportBasisFromServer(server), current: server, check } }).ready).toBe(true);
  });
});

describe("PDF svaigums", () => {
  const server: ServerReportState = { revision: 3, checksum: "c3", orderEdits: {} };
  const basis = reportBasisFromServer(server);
  it("pēc PDF sagatavošanas mainīts saturs - brīdina; tikai jauns numurs - nē; nezināms stāvoklis - nespriež", () => {
    expect(ids({ pdf: { basis, current: { ...server, revision: 4, checksum: "c4" }, check: null } })).toEqual(["pdf_stale"]);
    expect(ids({ pdf: { basis, current: { ...server, revision: 4 }, check: null } })).toEqual([]);
    expect(ids({ pdf: { basis, current: null, check: null } })).toEqual([]);
  });
});

describe("avotiem ar datiem aizpildīti lauki", () => {
  it("avots, nobraukums un kopsavilkums ar datiem, bet tukši - nosauc visus vienā rindā", () => {
    const b = blocks();
    b.autodna = { ...b.autodna, comments: "" };
    const t = text({ texts: { sourceBlocks: b, mileageComment: "<p></p>", iriss: "" } });
    expect(ids({ texts: { sourceBlocks: b, mileageComment: "", iriss: "" } })).toEqual(["empty_fields", "empty_source_comments"]);
    expect(t).toMatch(/NOBRAUKUMA VĒSTURES KOMENTĀRS.*Kopsavilkums/i);
    expect(t).toMatch(/AutoDNA/);
    // Tukšs tikai avota komentārs - informācija, pasūtījums ir gatavs.
    expect(preSendCheck(input({ texts: { sourceBlocks: b } })).ready).toBe(true);
    expect(t).not.toContain("CSDD");
  });
  it("PDF izslēgts avots un citi lauki dīlera PDF nav jāaizpilda", () => {
    const b = blocks();
    b.autodna = { ...b.autodna, comments: "" };
    expect(ids({ visibility: { ...DEFAULT_PDF_VISIBILITY, autodna: false }, texts: { sourceBlocks: b } })).toEqual([]);
    expect(ids({ kind: "dealer", orderKind: "dealer", texts: { sourceBlocks: b, iriss: "", mileageComment: "" } })).toEqual([]);
  });
});

describe("klienta valoda un tulkojums", () => {
  const pdf = (check: Partial<PreparedReportCheck>) => ({ basis: null, current: null, check: { lang: "en" as const, translated: true, residue: [], lint: [], ...check } });
  it("sūta citā valodā nekā klienta; nezināma valoda - nespriež", () => {
    expect(ids({ clientLang: "en" })).toEqual(["client_lang"]);
    expect(ids({ clientLang: null })).toEqual([]);
  });
  it("tulkojums neizdevās vai palika latviešu teksts", () => {
    expect(ids({ lang: "en", clientLang: "en", pdf: pdf({ translated: false }) })).toEqual(["translation_failed"]);
    expect(text({ lang: "en", clientLang: "en", pdf: pdf({ residue: ["Pēdējā apskate", "nav ierakstu"] }) })).toContain("«Pēdējā apskate», «nav ierakstu»");
  });
  it("citas valodas PDF pārbaude uz izvēlēto valodu neattiecas", () => {
    expect(ids({ pdf: pdf({ translated: false, residue: ["nav"] }) })).toEqual([]);
  });
  it("latviešu atlikums: vārdi un etiķetes - jā; īpašvārdi, oriģināla citāti, skripti - nē", () => {
    const html = `<head><title>Nobraukuma vēsture</title></head><p>Pēdējā apskate</p><b>nav ierakstu</b><td>Apskate</td><p>Owner: Jānis Bērziņš</p><p>SIA Rīgas Auto</p><p>Remonts pabeigts jūlijā (oriģināls)</p><script>var x="šķēršļi>nav<"</script><p>Mileage 120 000 km</p>`;
    expect(findLatvianResidue(html)).toEqual(["Pēdējā apskate", "nav ierakstu", "Apskate"]);
  });
  it.each(["en", "ru", "de"] as const)("pilnībā iztulkota %s atskaite - bez viltus atlikumiem un lint trāpījumiem", (lang) => {
    const p = lvResiduePayload();
    const texts = collectClientReportTranslatableTexts(p);
    for (const k of Object.keys(texts)) texts[k] = "Translated text.";
    const html = buildClientReportDocumentHtml({
      payload: applyClientReportTranslatedTexts(p, texts),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
      ccVinPhotoDataUrls: lvResiduePhotoMap(),
      lang,
    });
    expect(checkPreparedReportHtml({ html, lang, translated: true })).toEqual({ lang, translated: true, residue: [], lint: [] });
  });
});

describe("veids un redzamība atbilst pircējam", () => {
  it("privātam BUSINESS PDF un partnerim AUDITS - brīdina; nezināms veids un ASV pielikums - nē", () => {
    expect(ids({ kind: "business" })).toContain("kind_mismatch");
    expect(ids({ orderKind: "business" })).toContain("kind_mismatch");
    expect(ids({ kind: "business", orderKind: null })).toEqual([]);
    expect(ids({ kind: "asv" })).toEqual([]);
  });
  it("partnera PDF ar maksājuma sadaļu", () => {
    const visibility = { ...DEFAULT_PDF_VISIBILITY, irissTechnicalRisks: false, irissInspection: false, sludinajums: false };
    expect(ids({ b2b: true, kind: "business", orderKind: "business", visibility })).toEqual(["b2b_payment_visible"]);
  });
  it("privātam aizpildīts risku lauks PDF izslēgts; izvilkumam un MINI tas ir normāli", () => {
    const visibility = { ...DEFAULT_PDF_VISIBILITY, irissTechnicalRisks: false };
    expect(ids({ visibility })).toEqual(["private_hidden_fields"]);
    expect(ids({ visibility: { ...visibility, izvilkums: true } })).toEqual([]);
    expect(ids({ visibility, mini: true })).toEqual([]);
  });
});

describe("satura likumi vienuviet", () => {
  it("privātam riski aizpildīti, bet kopsavilkumā nav risku rindkopas", () => {
    const iriss = "Izvērtējot pieejamos datus, būtiski šķēršļi automašīnas iegādei netika konstatēti.\n\nAuto lietots Vācijā, rādījumi pieaug vienmērīgi.";
    expect(ids({ texts: { iriss } })).toEqual(["law_summary_no_risk"]);
  });
  it("B2B PDF ar risku, apskates un sludinājuma tekstu - arī, ja partneris zināms tikai pēc konta", () => {
    const b = blocks();
    b.listing_analysis = { ...b.listing_analysis, sellerPortrait: "Pārdevējs ir auto tirgotājs." };
    const over: Over = { b2b: true, kind: "business", orderKind: "business", visibility: { ...DEFAULT_PDF_VISIBILITY, payment: false }, texts: { sourceBlocks: b } };
    expect(ids(over).filter((i) => i === "law_b2b_field")).toHaveLength(3);
    expect(ids({ ...over, b2b: false, kind: "audits", orderKind: "audits" })).not.toContain("law_b2b_field");
  });
  it("«nav zādzības / norakstīšanas» bez datu pamata; ar pārbaudes datiem - nebrīdina", () => {
    const mileageComment = "Nobraukums pieaug vienmērīgi. Zādzība vai norakstīšana nav reģistrēta.";
    expect(ids({ texts: { mileageComment } })).toEqual(["law_unchecked_theft", "law_unchecked_write_off"]);
    const b = blocks();
    b.autodna = { ...b.autodna, aiContextRaw: "Stolen vehicle check: no records\nTotal loss check: no records" };
    expect(ids({ texts: { mileageComment, sourceBlocks: b } })).toEqual([]);
  });
  it("lauks, kas šajā PDF nedrukājas, nebrīdina", () => {
    const mileageComment = "Eksperts apstiprina nobraukumu.";
    expect(ids({ texts: { mileageComment } })).toEqual(["law_eksperts"]);
    expect(ids({ visibility: { ...DEFAULT_PDF_VISIBILITY, mileageComment: false }, texts: { mileageComment } })).toEqual([]);
    expect(ids({ kind: "asv", texts: { mileageComment } })).toEqual([]);
  });
  it("PDF satura lints: tukša vērtība un starpnieka nosaukums", () => {
    const check = checkPreparedReportHtml({ html: "<html><body><p>undefined</p><p>Dati no car.info</p></body></html>", lang: "lv", translated: true });
    expect(ids({ pdf: { basis: null, current: null, check } })).toEqual(["lint_placeholder", "lint_source-leak"]);
  });
  it("faktu pārbaudes kļūda - brīdina; noraidīta vai zemāka līmeņa - nē; vienāda - vienreiz", () => {
    const flag = { id: "km_x", kind: "contradiction" as const, level: "E" as const, message: "Km nesakrīt", sentence: "150 000 km" };
    expect(ids({ factFlags: [flag, flag] })).toEqual(["km_x"]);
    expect(ids({ factFlags: [{ ...flag, level: "W" }] })).toEqual([]);
    expect(ids({ factFlags: [flag], dismissed: ["km_x|150 000 km"] })).toEqual([]);
    expect(ids({ factFlags: [flag], applyFeedback: (fs) => fs.map((f) => ({ ...f, level: "I" as const })) })).toEqual([]);
  });
});

describe("pretrunas starp avotiem", () => {
  const issue = (severity: "critical" | "warn") => ({ id: severity, kind: "power" as const, severity, title: "Jauda", values: [{ source: "CSDD", value: "190 kW" }] });
  it("kritiska - nav gatavs un pirmā sarakstā; pārējās - informatīva rinda", () => {
    const r = run({ clientLang: "en", sourceIssues: [issue("warn"), issue("critical")] });
    expect(r.ready).toBe(false);
    expect(r.reasons.map((x) => x.id)).toEqual(["critical", "client_lang", "source_warnings"]);
    expect(run({ sourceIssues: [issue("warn")] })).toMatchObject({ ready: true, reasons: [{ id: "source_warnings", severity: "info" }] });
  });
});

it("tikai brīdina: ievades tekstus un datus nemaina", () => {
  const i = input({ clientLang: "en", texts: { iriss: "Eksperts iesaka." } });
  const before = JSON.stringify([i.texts, i.visibility]);
  preSendCheck(i);
  expect(JSON.stringify([i.texts, i.visibility])).toBe(before);
});
