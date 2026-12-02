import { describe, expect, it } from "vitest";

import {
  applyClientReportTranslatedTexts,
  collectClientReportTranslatableTexts,
} from "@/lib/client-report-translatable-fields";
import type { ClientReportPayload } from "@/lib/client-report-html";
import {
  DEALER_SIGNAL_CUSTOM_FALLBACK_TITLE,
  DEALER_SIGNAL_TITLES,
  addCustomDealerSignal,
  dealerSignalItemKey,
  dealerSignalsEffective,
  dealerSignalsMessageBlock,
  dealerSignalsMissingTranslations,
  dealerSignalsPdfRows,
  dealerSignalsTextsToTranslate,
  dealerSignalTitleSlot,
  patchDealerSignalItem,
  regenerateDealerSignals,
  removeDealerSignal,
  setDealerSignalTone,
  withDealerSignalTranslations,
  type DealerSignalsState,
} from "@/lib/dealer-signals";
import {
  csddCsngRecordCount,
  detectDealerSignals,
  detectDealerSignalsFull,
  ltabCertificateIncidentCount,
} from "@/lib/dealer-signals-detect";
import { parseDealerSignals } from "@/lib/dealer-signals-persist";
import type { VinScanIndicator } from "@/lib/vin-scan/types";

/**
 * Nils 01.12: A7 - signāli redz visas ielasītās sadaļas (LTAB bez summas, LTAB izziņa, CSDD CSNg, VIN SCAN
 * negadījumi, CARFAX ASV ieraksti, AutoDNA priekšpārbaude no AutoDNA bloka); B13 - brīvi ieraksti ar paša
 * nosaukumu, labojami nosaukumi visiem ierakstiem. Dati anonimizēti pēc reāliem pasūtījumiem (tikai lasīti).
 */

const ltabRow = (csngDate: string, lossAmount = "") => ({ incidentNo: "Latvija", csngDate, lossAmount });

describe("A7: LTAB negadījumi bez summas", () => {
  it("rinda ar datumu, bet tukšu summu (reāls BMW 5, 30.05.2026) - negadījumu signāls", () => {
    expect(detectDealerSignals({ sourceBlocks: { ltab: { rows: [ltabRow("30.05.2026")] } } as never })).toContain("incidents");
  });

  it("rinda ar «Dati nav pieejami» summu - negadījumu signāls (kā līdz šim)", () => {
    expect(detectDealerSignals({ sourceBlocks: { ltab: { rows: [ltabRow("16.11.2024", "Dati nav pieejami")] } } as never })).toContain(
      "incidents",
    );
  });

  it("tukša LTAB rinda vai rinda bez datuma - nav signāla", () => {
    expect(detectDealerSignals({ sourceBlocks: { ltab: { rows: [ltabRow("")] } } as never })).not.toContain("incidents");
    expect(detectDealerSignals({ sourceBlocks: { ltab: { rows: [ltabRow("-")] } } as never })).not.toContain("incidents");
  });

  it("LTAB OCTA izziņa: «Negadījumu skaits: 1» bez rindām - signāls; «0» - nav", () => {
    const cert = (accidentCount: string, claims: { date: string; time: string; status: string; amount: string }[] = []) => ({
      issuedAt: "26.11.2026 20:47:04",
      vehicleLine: "",
      makeModel: "BMW 520D",
      year: "2017",
      plate: "",
      accidentCount,
      insuredFrom: "",
      insuredTo: "",
      insuredDays: "",
      claims,
      footerNote: "",
    });
    expect(ltabCertificateIncidentCount(cert("0"))).toBe(0);
    expect(ltabCertificateIncidentCount(cert(""))).toBe(0);
    expect(ltabCertificateIncidentCount(cert("1"))).toBe(1);
    expect(ltabCertificateIncidentCount(cert("0", [{ date: "31.05.2024", time: "12:10", status: "Cietušais", amount: "1120.77" }]))).toBe(1);
    const blocks = (c: ReturnType<typeof cert>) => ({ ltab: { rows: [ltabRow("")], certificate: c } }) as never;
    expect(detectDealerSignals({ sourceBlocks: blocks(cert("1")) })).toContain("incidents");
    expect(detectDealerSignals({ sourceBlocks: blocks(cert("0")) })).not.toContain("incidents");
  });
});

describe("A7: CSDD «Būtiski bojājumi CSNg»", () => {
  const raw = (body: string) => `Transportlīdzekļa dati\nBūtiski bojājumi CSNg\n${body}\n\nNobraukuma vēsture LV\nDatums:\tOdometrs\n14.11.2026\t169661`;

  it("«Nav» abās sadaļās (visbiežākais) - nav signāla", () => {
    const csdd = { rawUnprocessedData: raw("Informācija no policijas:\nNav\nInformācija no apdrošinātājiem:\nNav") };
    expect(csddCsngRecordCount(csdd)).toBe(0);
    expect(detectDealerSignals({ sourceBlocks: { csdd } as never })).not.toContain("incidents");
  });

  it("vienas rindas forma, kam seko reģistrācijas dati (arī ar datumiem) - nav signāla", () => {
    const csdd = {
      rawUnprocessedData:
        "Būtiski bojājumi CSNg\nInformācija no policijas:Nav\nInformācija no apdrošinātājiem:Nav\nReģistrācijas dati\nPirmā reģistrācija 15.10.2026\nStatuss Uzskaitē",
    };
    expect(csddCsngRecordCount(csdd)).toBe(0);
  });

  it("apdrošinātāju ieraksts ar datumu - signāls", () => {
    const csdd = {
      rawUnprocessedData: raw("Informācija no policijas:\nNav\nInformācija no apdrošinātājiem:\n12.03.2023 Bojājumi priekšpusē"),
    };
    expect(csddCsngRecordCount(csdd)).toBe(1);
    expect(detectDealerSignals({ sourceBlocks: { csdd } as never })).toContain("incidents");
  });
});

describe("A7: VIN SCAN un priekšskati", () => {
  const ecsdd = (summary: string): VinScanIndicator =>
    ({ id: "ecsdd_smartid", label: "e.csdd", country: "LV", status: "found", summary: "e.csdd", detail: "", openUrl: null, incidents: [{ summary }] }) as never;

  it("VIN SCAN negadījuma rinda - signāls; «Nav» - nav", () => {
    expect(detectDealerSignals({ sourceBlocks: {} as never, vinScan: { indicators: [ecsdd("Apdrošinātāji: 12.03.2023 bojājumi")] } })).toContain(
      "incidents",
    );
    expect(detectDealerSignals({ sourceBlocks: {} as never, vinScan: { indicators: [ecsdd("Policija: Nav")] } })).not.toContain("incidents");
  });

  it("CARFAX.eu priekšskats ar ASV atskaites ierakstiem - ASV vēsture", () => {
    const cf: VinScanIndicator = {
      id: "carfax_eu",
      label: "CARFAX.eu",
      country: "EU",
      status: "found",
      summary: "3 ieraksti CARFAX priekšskatījumā (DE 3)",
      detail: "Ieraksti: 3\nValstis: DE 3\nASV vēsture: 5\nPašreizējā valsts: DE",
      openUrl: null,
    };
    expect(detectDealerSignals({ sourceBlocks: {} as never, vinScan: { indicators: [cf] } })).toContain("us_history");
    const noUs = { ...cf, detail: "Ieraksti: 3\nValstis: DE 3" };
    expect(detectDealerSignals({ sourceBlocks: {} as never, vinScan: { indicators: [noUs] } })).not.toContain("us_history");
  });

  it("AutoDNA priekšpārbaude no AutoDNA bloka (nav pasūtījuma VIN SCAN rindā) - arhīva foto un vēsture", () => {
    const kinds = detectDealerSignals({ sourceBlocks: {} as never, autodnaPrecheck: { photos: 23, history: 14 } });
    expect(kinds).toContain("archive_photos");
    expect(kinds).toContain("extra_history");
    expect(detectDealerSignals({ sourceBlocks: {} as never, autodnaPrecheck: { photos: 0, history: 0 } })).toEqual([]);
    expect(detectDealerSignals({ sourceBlocks: {} as never, autodnaPrecheck: { photos: null, history: null } })).toEqual([]);
  });

  it("A5: «Pārģenerēt no datiem» ar kartītes jaunāko VIN SCAN atrod jaunos signālus", () => {
    const stored: DealerSignalsState = { enabled: true, items: [{ kind: "incidents", checked: true }], known: ["incidents"] };
    const autodna: VinScanIndicator = {
      id: "autodna_precheck",
      label: "AutoDNA",
      country: "EU",
      status: "found",
      summary: "AutoDNA priekšskatījums: 70 ieraksti · vēsture 14 · arhīva foto 23",
      detail: "Kopā: 70\nTransportlīdzekļa vēsture: ir · 14\nAuto arhīva fotogrāfijas: ir · 23",
      openUrl: null,
    };
    const blocks = { ltab: { rows: [ltabRow("03.07.2025")] } } as never;
    // Lapas ielādes kopija: AutoDNA vēl nebija.
    const stale = detectDealerSignalsFull({ sourceBlocks: blocks, vinScan: { indicators: [] } });
    expect(regenerateDealerSignals(stored, stale, { keepEdits: false }).items.map((i) => i.kind)).toEqual(["incidents"]);
    const live = detectDealerSignalsFull({ sourceBlocks: blocks, vinScan: { indicators: [autodna] } });
    expect(regenerateDealerSignals(stored, live, { keepEdits: false }).items.map((i) => i.kind)).toEqual([
      "incidents",
      "archive_photos",
      "extra_history",
    ]);
  });
});

describe("B13: brīvi ieraksti un labojami nosaukumi", () => {
  const base = (): DealerSignalsState => ({ enabled: true, items: [{ kind: "incidents", checked: true }] });

  it("brīvs ieraksts ar paša nosaukumu un tekstu nonāk PDF rindās, e-pastā un saglabājas", () => {
    const { state, key } = addCustomDealerSignal(base(), { title: "Servisa atsaukums", text: "Ražotājs izsludinājis atsaukumu" });
    expect(key).toBe("custom:c1");
    const rows = dealerSignalsPdfRows(state, "lv");
    expect(rows.map((r) => [r.key, r.title, r.text, r.tone])).toEqual([
      ["incidents", DEALER_SIGNAL_TITLES.incidents.lv, expect.any(String), "red"],
      ["custom:c1", "Servisa atsaukums", "Ražotājs izsludinājis atsaukumu", "neutral"],
    ]);
    expect(dealerSignalsMessageBlock(state, "lv")).toContain("- Servisa atsaukums: Ražotājs izsludinājis atsaukumu");
    const again = parseDealerSignals(JSON.parse(JSON.stringify(state)));
    expect(again?.items.at(-1)).toMatchObject({ kind: "custom", id: "c1", title: "Servisa atsaukums", manual: true });
  });

  it("vairāki brīvie ieraksti, krāsa un noņemšana pēc atslēgas", () => {
    let s = addCustomDealerSignal(base(), { title: "Pirmais" }).state;
    s = addCustomDealerSignal(s, { title: "Otrais" }).state;
    expect(s.items.filter((i) => i.kind === "custom").map((i) => i.id)).toEqual(["c1", "c2"]);
    s = setDealerSignalTone(s, "custom:c2", "red");
    expect(dealerSignalsPdfRows(s, "lv").find((r) => r.key === "custom:c2")?.tone).toBe("red");
    s = removeDealerSignal(s, "custom:c1");
    expect(s.items.map(dealerSignalItemKey)).toEqual(["incidents", "custom:c2"]);
  });

  it("brīvs ieraksts: tikai teksts -> «Cits ieraksts» (Nils 02.12 nepazūd); avota nosaukums / tukšs - nenonāk; skaitļi der", () => {
    const onlyText = addCustomDealerSignal(base(), { text: "Tikai teksts" }).state;
    expect(dealerSignalsPdfRows(onlyText, "lv").map((r) => [r.key, r.title, r.text])).toEqual([
      ["incidents", DEALER_SIGNAL_TITLES.incidents.lv, expect.any(String)],
      ["custom:c1", "Cits ieraksts", "Tikai teksts"],
    ]);
    const empty = addCustomDealerSignal(base()).state;
    expect(dealerSignalsPdfRows(empty, "lv").map((r) => r.key)).toEqual(["incidents"]);
    const src = addCustomDealerSignal(base(), { title: "AutoDNA atsaukums" }).state;
    expect(dealerSignalsPdfRows(src, "lv").map((r) => r.key)).toEqual(["incidents"]);
    const digits = addCustomDealerSignal(base(), { title: "Atsaukums 2024" }).state;
    expect(dealerSignalsPdfRows(digits, "lv").map((r) => r.key)).toEqual(["incidents", "custom:c1"]);
  });

  it("standarta ierakstam labojams nosaukums; standarta nosaukums ievadīts atpakaļ - lauks noņemts", () => {
    let s = patchDealerSignalItem(base(), "incidents", { title: "Bojājumu vēsture" });
    expect(s.items[0]?.title).toBe("Bojājumu vēsture");
    expect(dealerSignalsPdfRows(s, "lv")[0]?.title).toBe("Bojājumu vēsture");
    // Svešvalodā bez tulkojuma - standarta nosaukums (nekad latviski).
    expect(dealerSignalsPdfRows(s, "en")[0]?.title).toBe(DEALER_SIGNAL_TITLES.incidents.en);
    s = patchDealerSignalItem(s, "incidents", { title: DEALER_SIGNAL_TITLES.incidents.lv });
    expect(s.items[0]?.title).toBeUndefined();
  });

  it("tulkojums EN/RU/DE: labotais nosaukums un brīvā ieraksta teksts tulkojas kā labotie teksti", () => {
    let s = patchDealerSignalItem(base(), "incidents", { title: "Bojājumu vēsture" });
    s = addCustomDealerSignal(s, { title: "Servisa atsaukums", text: "Ražotājs izsludinājis atsaukumu" }).state;
    const want = dealerSignalsTextsToTranslate(s);
    expect(want).toEqual({
      [dealerSignalTitleSlot("incidents")]: "Bojājumu vēsture",
      "custom:c1": "Ražotājs izsludinājis atsaukumu",
      [dealerSignalTitleSlot("custom:c1")]: "Servisa atsaukums",
    });
    // Bez tulkojuma brīvā ieraksta nosaukums EN - vispārīgs, ne latviski.
    expect(dealerSignalsPdfRows(s, "en").find((r) => r.key === "custom:c1")?.title).toBe(DEALER_SIGNAL_CUSTOM_FALLBACK_TITLE.en);
    const next = withDealerSignalTranslations(s, "en", {
      [dealerSignalTitleSlot("incidents")]: { src: "Bojājumu vēsture", text: "Damage history" },
      "custom:c1": { src: "Ražotājs izsludinājis atsaukumu", text: "The manufacturer has issued a recall" },
      [dealerSignalTitleSlot("custom:c1")]: { src: "Servisa atsaukums", text: "Service recall" },
    });
    expect(dealerSignalsMissingTranslations(next, "en")).toEqual({});
    const en = dealerSignalsPdfRows(next, "en");
    expect(en.map((r) => [r.title, r.text])).toEqual([
      ["Damage history", expect.any(String)],
      ["Service recall", "The manufacturer has issued a recall"],
    ]);
    // Labojot nosaukumu, vecais tulkojums atmests.
    const edited = patchDealerSignalItem(next, "custom:c1", { title: "Atsaukums" });
    expect(dealerSignalsMissingTranslations(edited, "en")).toEqual({ [dealerSignalTitleSlot("custom:c1")]: "Atsaukums" });
  });

  it("PDF tulkošanas ceļš (report-translate): brīvā ieraksta un nosaukuma vietas iet cauri un atpakaļ", () => {
    const s = addCustomDealerSignal(base(), { title: "Servisa atsaukums", text: "Ražotājs izsludinājis atsaukumu" }).state;
    const payload = { pdfReportKind: "dealer", dealerSignals: s } as unknown as ClientReportPayload;
    const texts = collectClientReportTranslatableTexts(payload);
    expect(texts["dealerSignal.custom:c1"]).toBe("Ražotājs izsludinājis atsaukumu");
    expect(texts["dealerSignal.custom:c1.title"]).toBe("Servisa atsaukums");
    const out = applyClientReportTranslatedTexts(payload, {
      "dealerSignal.custom:c1": "The manufacturer has issued a recall",
      "dealerSignal.custom:c1.title": "Service recall",
    });
    const rows = dealerSignalsPdfRows(out.dealerSignals, "en", out.dealerSignalsTranslated);
    expect(rows.find((r) => r.key === "custom:c1")).toMatchObject({ title: "Service recall", text: "The manufacturer has issued a recall" });
  });

  it("«Pārģenerēt no datiem» un automātiskā atpazīšana brīvos ierakstus saglabā", () => {
    const s = addCustomDealerSignal({ enabled: true, items: [], known: [] }, { title: "Brīvs" }).state;
    const regen = regenerateDealerSignals(s, ["incidents"], { keepEdits: false });
    expect(regen.items.map(dealerSignalItemKey)).toEqual(["incidents", "custom:c1"]);
    const eff = dealerSignalsEffective(s, ["us_history"]);
    expect(eff.items.map(dealerSignalItemKey)).toEqual(["us_history", "custom:c1"]);
  });
});
