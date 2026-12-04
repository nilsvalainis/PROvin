import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AdminDealerSignalsMenu, DealerSignalsEditor, dealerSignalsEditorView } from "@/components/admin/AdminDealerSignalsMenu";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { buildDealerSignalsSectionHtml } from "@/lib/client-report-html";
import { CLIENT_REPORT_LANGS } from "@/lib/client-report-i18n";
import {
  DEALER_SIGNAL_DEFAULT_TEXTS,
  addCustomDealerSignal,
  addManualDealerSignal,
  dealerSignalsActiveCount,
  dealerSignalsMessageBlock,
  dealerSignalsMissingTranslations,
  dealerSignalsPdfRows,
  dealerSignalsTextsToTranslate,
  dealerSignalsWithKnown,
  isDealerSignalTextAllowed,
  patchDealerSignalItem,
  regenerateDealerSignals,
  removeDealerSignal,
  setDealerSignalTone,
  withDealerSignalTranslations,
  type DealerSignalsDetected,
  type DealerSignalsState,
} from "@/lib/dealer-signals";
import { detectDealerSignalsFull } from "@/lib/dealer-signals-detect";
import { parseDealerSignals } from "@/lib/dealer-signals-persist";
import type { VinScanIndicator } from "@/lib/vin-scan/types";

/**
 * Nils 02.12: «Pievienojot manuālu signālu, tas neparādās sarakstā», «signālu laukos skaitļi netiek attēloti»,
 * «notestē šos signālus». Scenāriji iet tieši tā, kā pasūtījuma darba zona: redaktors -> `onChange` ->
 * `dealerSignalsWithKnown` (ws) -> efektīvais skats; «pārlāde» = JSON + `parseDealerSignals` (servera melnraksts).
 */
function workspace(detected: DealerSignalsDetected) {
  let det = detected;
  let stored: DealerSignalsState | undefined;
  const detect = () => det;
  const ws = {
    get stored() {
      return stored;
    },
    detect,
    setDetected(next: DealerSignalsDetected) {
      det = next;
    },
    view: () => dealerSignalsEditorView(stored, detect),
    /** Redaktora `onChange` (OrderDetailWorkspace `setDealerSignals`). */
    change(next: DealerSignalsState) {
      stored = dealerSignalsWithKnown(next, detect());
    },
    /** Lapas pārlāde: saglabātais melnraksts caur servera parsētāju. */
    reload() {
      stored = parseDealerSignals(JSON.parse(JSON.stringify(stored ?? null)));
    },
    /** «Pārģenerēt no datiem» (desktop un telefons). */
    regenerate() {
      ws.change(regenerateDealerSignals(ws.view(), detect(), { keepEdits: false }));
    },
    editorHtml: (lang: "lv" | "en" = "lv") =>
      renderToStaticMarkup(<DealerSignalsEditor state={ws.view()} previewLang={lang} onChange={() => {}} onRegenerate={() => {}} />),
    buttonHtml: () =>
      renderToStaticMarkup(<AdminDealerSignalsMenu toneClass="neutral-x" state={stored} detect={detect} onChange={() => {}} />),
    pdfKeys: (lang: "lv" | "en" | "ru" | "de" = "lv") => dealerSignalsPdfRows(ws.view(), lang).map((r) => r.key),
    pdfHtml: (lang: "lv" | "en" | "ru" | "de" = "lv") =>
      buildDealerSignalsSectionHtml(
        { pdfReportKind: "dealer", dealerSignals: ws.view(), dealerSignalsAuditLink: { url: "https://www.provin.lv/lv?plan=audits" } },
        lang,
      ),
  };
  return ws;
}

const rowCount = (html: string) => (html.match(/data-dealer-signal-row=/g) ?? []).length;
const previewKeys = (html: string) => [...html.matchAll(/data-dealer-signal-preview-row="([^"]+)"/g)].map((m) => m[1]);

describe("«+ Pievienot signālu» - standarta tips (Nils 02.12)", () => {
  it("parādās redaktora sarakstā, priekšskatā, skaitītājā, PDF, e-pasta blokā un paliek pēc pārlādes un pārģenerēšanas", () => {
    const ws = workspace({ kinds: ["incidents"] });
    expect(ws.buttonHtml()).toContain('data-dealer-signals-count="1"');
    ws.change(addManualDealerSignal(ws.view(), "us_history"));
    const html = ws.editorHtml();
    expect(rowCount(html)).toBe(2);
    expect(html).toContain('data-dealer-signal-row="us_history"');
    expect(html).toContain("data-dealer-signal-manual");
    expect(previewKeys(html)).toEqual(["incidents", "us_history"]);
    expect(ws.buttonHtml()).toContain('data-dealer-signals-count="2"');
    expect(ws.pdfHtml()).toContain('data-dealer-signals="incidents,us_history"');
    expect(dealerSignalsMessageBlock(ws.view(), "lv")).toContain("- ASV vēsture: Auto vēsturē ir ieraksti no ASV");
    ws.reload();
    expect(ws.pdfKeys()).toEqual(["incidents", "us_history"]);
    ws.regenerate();
    expect(ws.pdfKeys()).toEqual(["incidents", "us_history"]);
    expect(ws.view().items.find((i) => i.kind === "us_history")?.manual).toBe(true);
  });

  it("dzēšana (×) noņem rindu visur; ķeksis izslēgts - redaktorā paliek, PDF un skaitā nav", () => {
    const ws = workspace({ kinds: ["incidents"] });
    ws.change(addManualDealerSignal(ws.view(), "extra_history"));
    ws.change(patchDealerSignalItem(ws.view(), "extra_history", { checked: false }));
    expect(rowCount(ws.editorHtml())).toBe(2);
    expect(ws.pdfKeys()).toEqual(["incidents"]);
    expect(dealerSignalsActiveCount(ws.view())).toBe(1);
    ws.change(patchDealerSignalItem(ws.view(), "extra_history", { checked: true }));
    expect(ws.pdfKeys()).toEqual(["incidents", "extra_history"]);
    ws.change(removeDealerSignal(ws.view(), "extra_history"));
    ws.reload();
    expect(rowCount(ws.editorHtml())).toBe(1);
    expect(ws.pdfKeys()).toEqual(["incidents"]);
  });

  it("tonis: krāsa redzama priekšskatā un PDF rindā, paliek pēc pārlādes un pārģenerēšanas", () => {
    const ws = workspace({ kinds: ["incidents"] });
    ws.change(addManualDealerSignal(ws.view(), "foreign_registry"));
    ws.change(setDealerSignalTone(ws.view(), "foreign_registry", "red"));
    ws.reload();
    ws.regenerate();
    expect(ws.editorHtml()).toContain('data-dealer-signal-preview-row="foreign_registry" data-dealer-signal-preview-tone="red"');
    expect(ws.pdfHtml()).toMatch(/pdf-dealer-signal-row--alert" data-signal="foreign_registry"/);
  });

  it("standarta signāla nosaukuma un teksta labojums (ar skaitļiem) - priekšskatā, PDF un e-pastā; standarts atpakaļ - lauks noņemts", () => {
    const ws = workspace({ kinds: ["incidents"] });
    ws.change(patchDealerSignalItem(ws.view(), "incidents", { title: "Bojājumi 2 reizes", text: "2019. un 2021. gadā, ~3 200 €" }));
    ws.reload();
    const rows = dealerSignalsPdfRows(ws.view(), "lv");
    expect(rows[0]).toMatchObject({ title: "Bojājumi 2 reizes", text: "2019. un 2021. gadā, ~3 200 €" });
    expect(ws.editorHtml()).toContain("2019. un 2021. gadā, ~3 200 €</td>");
    expect(ws.pdfHtml()).toContain("Bojājumi 2 reizes");
    expect(dealerSignalsMessageBlock(ws.view(), "lv")).toContain("- Bojājumi 2 reizes: 2019. un 2021. gadā, ~3 200 €");
    ws.change(patchDealerSignalItem(ws.view(), "incidents", { text: DEALER_SIGNAL_DEFAULT_TEXTS.incidents.lv }));
    expect(ws.view().items[0]?.text).toBeUndefined();
  });
});

describe("«+ Pievienot signālu» - brīvs ieraksts (Nils 02.12)", () => {
  it("tukšs: redaktorā rinda ar sarkanu «Nav PDF» (nav klusi pazudis), skaitā un PDF nav", () => {
    const ws = workspace({ kinds: ["incidents"] });
    const added = addCustomDealerSignal(ws.view());
    expect(added.key).toBe("custom:c1");
    ws.change(added.state);
    const html = ws.editorHtml();
    expect(rowCount(html)).toBe(2);
    expect(html).toMatch(/data-dealer-signal-row="custom:c1" data-dealer-signal-in-pdf="false"/);
    expect(html).toContain("data-dealer-signal-not-in-pdf");
    expect(html).toContain("Nav PDF");
    expect(ws.pdfKeys()).toEqual(["incidents"]);
    expect(ws.buttonHtml()).toContain('data-dealer-signals-count="1"');
    // Pēc pārlādes tukšais ieraksts paliek redaktorā (to var aizpildīt vai dzēst).
    ws.reload();
    expect(rowCount(ws.editorHtml())).toBe(2);
  });

  it("tikai nosaukums (ar skaitļiem) - PDF, priekšskatā, skaitā un e-pastā", () => {
    const ws = workspace({ kinds: ["incidents"] });
    ws.change(addCustomDealerSignal(ws.view()).state);
    ws.change(patchDealerSignalItem(ws.view(), "custom:c1", { title: "Izsoļu arhīvs: ~14 foto" }));
    ws.reload();
    expect(ws.pdfKeys()).toEqual(["incidents", "custom:c1"]);
    const html = ws.editorHtml();
    expect(html).toMatch(/data-dealer-signal-row="custom:c1" data-dealer-signal-in-pdf="true"/);
    expect(html).not.toContain("Nav PDF");
    expect(html).toContain(">Izsoļu arhīvs: ~14 foto</td>");
    expect(ws.buttonHtml()).toContain('data-dealer-signals-count="2"');
    expect(ws.pdfHtml()).toContain("Izsoļu arhīvs: ~14 foto");
    expect(dealerSignalsMessageBlock(ws.view(), "lv").split("\n").at(-1)).toBe("- Izsoļu arhīvs: ~14 foto");
  });

  it("tikai teksts (bez nosaukuma) - PDF ar «Cits ieraksts» / klienta valodas nosaukumu, lauks nav sarkans", () => {
    const ws = workspace({ kinds: [] });
    ws.change(addCustomDealerSignal(ws.view()).state);
    ws.change(patchDealerSignalItem(ws.view(), "custom:c1", { text: "Servisa grāmatā 6 ieraksti" }));
    expect(dealerSignalsPdfRows(ws.view(), "lv").map((r) => [r.title, r.text])).toEqual([["Cits ieraksts", "Servisa grāmatā 6 ieraksti"]]);
    expect(dealerSignalsPdfRows(ws.view(), "en")[0]?.title).toBe("Other record");
    const html = ws.editorHtml();
    expect(html).toMatch(/data-dealer-signal-title-input="custom:c1"[^>]*aria-invalid="false"/);
    expect(html).not.toContain("Nav PDF");
    expect(ws.buttonHtml()).toContain('data-dealer-signals-count="1"');
  });

  it("nosaukums ar avota nosaukumu: sarkans lauks; ar tekstu - PDF ar vispārīgu nosaukumu, bez teksta - «Nav PDF»", () => {
    const ws = workspace({ kinds: [] });
    ws.change(addCustomDealerSignal(ws.view(), { title: "AutoDNA foto" }).state);
    let html = ws.editorHtml();
    expect(html).toMatch(/data-dealer-signal-title-input="custom:c1"[^>]*aria-invalid="true"/);
    expect(html).toContain("Nav PDF");
    expect(ws.pdfKeys()).toEqual([]);
    ws.change(patchDealerSignalItem(ws.view(), "custom:c1", { text: "Pieejamas 20 bildes" }));
    html = ws.editorHtml();
    expect(html).not.toContain("Nav PDF");
    expect(dealerSignalsPdfRows(ws.view(), "lv").map((r) => [r.title, r.text])).toEqual([["Cits ieraksts", "Pieejamas 20 bildes"]]);
    expect(ws.pdfHtml()).not.toMatch(/autodna/i);
  });

  it("teksts ar avota nosaukumu: sarkans teksta lauks, PDF bez avota (standarta teksts)", () => {
    const ws = workspace({ kinds: ["incidents"] });
    ws.change(patchDealerSignalItem(ws.view(), "incidents", { text: "CarVertical rāda 2 negadījumus" }));
    const html = ws.editorHtml();
    expect(html).toMatch(/aria-invalid="true"[^>]*data-dealer-signal-text-input="incidents"|data-dealer-signal-text-input="incidents"[^>]*aria-invalid="true"/);
    expect(dealerSignalsPdfRows(ws.view(), "lv")[0]?.text).toBe(DEALER_SIGNAL_DEFAULT_TEXTS.incidents.lv);
    expect(ws.pdfHtml()).not.toMatch(/carvertical/i);
  });

  it("pēc «Pārģenerēt no datiem» un datu maiņas brīvie un manuālie paliek; krāsa un dzēšana pa atslēgu", () => {
    const ws = workspace({ kinds: ["incidents", "us_history"] });
    ws.change(addManualDealerSignal(ws.view(), "extra_history"));
    ws.change(addCustomDealerSignal(ws.view(), { title: "Pirmais 1" }).state);
    ws.change(addCustomDealerSignal(ws.view(), { title: "Otrais 2" }).state);
    ws.change(setDealerSignalTone(ws.view(), "custom:c2", "orange"));
    ws.setDetected({ kinds: ["incidents"] });
    ws.regenerate();
    ws.reload();
    expect(ws.pdfKeys()).toEqual(["incidents", "extra_history", "custom:c1", "custom:c2"]);
    expect(dealerSignalsPdfRows(ws.view(), "lv").find((r) => r.key === "custom:c2")?.tone).toBe("orange");
    ws.change(removeDealerSignal(ws.view(), "custom:c1"));
    expect(ws.pdfKeys()).toEqual(["incidents", "extra_history", "custom:c2"]);
  });

  it("tulkojums: brīvā ieraksta nosaukums un teksts ar skaitļiem iet tulkošanai un nonāk EN/RU/DE PDF", () => {
    const ws = workspace({ kinds: [] });
    ws.change(addCustomDealerSignal(ws.view(), { title: "Izsoļu arhīvs", text: "~14 foto no 2021. gada" }).state);
    expect(dealerSignalsTextsToTranslate(ws.view())).toEqual({ "custom:c1": "~14 foto no 2021. gada", "custom:c1.title": "Izsoļu arhīvs" });
    expect(dealerSignalsMissingTranslations(ws.view(), "en")).toEqual({ "custom:c1": "~14 foto no 2021. gada", "custom:c1.title": "Izsoļu arhīvs" });
    ws.change(
      withDealerSignalTranslations(ws.view(), "en", {
        "custom:c1": { src: "~14 foto no 2021. gada", text: "~14 photos from 2021" },
        "custom:c1.title": { src: "Izsoļu arhīvs", text: "Auction archive" },
      }),
    );
    ws.reload();
    expect(dealerSignalsPdfRows(ws.view(), "en").map((r) => [r.title, r.text])).toEqual([["Auction archive", "~14 photos from 2021"]]);
    expect(ws.editorHtml("en")).toContain("~14 photos from 2021");
    expect(dealerSignalsMissingTranslations(ws.view(), "en")).toEqual({});
    // Tulkojums ar avota nosaukumu -> nekad PDF (vispārīgs nosaukums / standarts).
    ws.change(
      withDealerSignalTranslations(ws.view(), "de", {
        "custom:c1.title": { src: "Izsoļu arhīvs", text: "AutoDNA Archiv" },
      }),
    );
    expect(dealerSignalsPdfRows(ws.view(), "de")[0]?.title).toBe("Weiterer Eintrag");
  });
});

describe("redaktora izskats (Nils 02.12)", () => {
  it("slēdža aplis pozicionēts pogas iekšā (left-0) - «Ir PDF» teksts nav aizsegts", () => {
    const ws = workspace({ kinds: ["incidents"] });
    expect(ws.editorHtml()).toMatch(/class="absolute left-0 top-\[2px\] h-\[14px\] w-\[14px\]/);
  });

  it("garš teksts nav apgriezts vienā rindā (lauks aug līdz saturam)", () => {
    const ws = workspace({ kinds: ["archive_photos", "special_status"] });
    const html = ws.editorHtml();
    const areas = [...html.matchAll(/<textarea[^>]*rows="(\d+)"[^>]*data-dealer-signal-text-input="([^"]+)"/g)].map((m) => [m[2], Number(m[1])]);
    expect(areas.length).toBe(2);
    for (const [, rows] of areas) expect(rows).toBeGreaterThan(1);
    expect(html).not.toContain("resize-y");
  });
});

/* ---------------- Bilžu skaits automātiskajos signālos (Nils 02.12) ---------------- */

const VIN = "WBA5R1C09LFZ00102";

function blocks(patch: Record<string, unknown>) {
  return mergeSourceBlocksWithDefaults(patch as unknown);
}

const photo = (i: number) => ({ id: `ih_ph_${"a".repeat(22)}${String(i).padStart(2, "0")}` });

const AUTODNA_PRECHECK: VinScanIndicator = {
  id: "autodna_precheck",
  label: "AutoDNA (priekšskatījums)",
  country: "EU",
  status: "found",
  summary: "AutoDNA priekšskatījums",
  detail: ["Kopā: 20", "Transportlīdzekļa vēsture: ir · 7", "Auto arhīva fotogrāfijas: ir · 10"].join("\n"),
  openUrl: null,
};

const CHECKCAR: VinScanIndicator = {
  id: "checkcar_vin",
  label: "CheckCar.vin",
  country: "EU",
  status: "found",
  summary: "12 foto",
  detail: "",
  openUrl: null,
};

describe("bilžu skaits signālos (Nils 02.12): «~14 foto», aptuveni, bez avotu nosaukumiem", () => {
  it("izsoļu arhīva bildes (14) -> «Pieejamas izsoļu fotogrāfijas: ~14 foto» visās valodās", () => {
    const det = detectDealerSignalsFull({
      sourceBlocks: blocks({ cc_vin: { photos: Array.from({ length: 14 }, (_, i) => photo(i)) } }),
      vin: VIN,
    });
    expect(det.kinds).toEqual(["auction_photos"]);
    expect(det.photos).toEqual({ auction_photos: 14 });
    const view = dealerSignalsEditorView(undefined, () => det);
    const texts = Object.fromEntries(CLIENT_REPORT_LANGS.map((l) => [l, dealerSignalsPdfRows(view, l)[0]?.text]));
    expect(texts).toEqual({
      lv: "Pieejamas izsoļu fotogrāfijas: ~14 foto",
      en: "Auction photos are available: ~14 photos",
      ru: "Доступны фотографии с аукционов: ~14 фото",
      de: "Auktionsfotos sind verfügbar: ~14 Fotos",
    });
    for (const t of Object.values(texts)) expect(isDealerSignalTextAllowed(t!)).toBe(true);
    // Standarta teksts ar skaitu nav admina labojums: netulko, nesaglabā kā tekstu.
    expect(dealerSignalsTextsToTranslate(view)).toEqual({});
    const edited = patchDealerSignalItem(view, "auction_photos", { text: "Pieejamas izsoļu fotogrāfijas: ~14 foto" });
    expect(edited.items[0]?.text).toBeUndefined();
  });

  it("izsoļu ierakstu bildes (TheCarApi) un VIN SCAN izsoles: lielākais no avotiem (ne summa)", () => {
    const det = detectDealerSignalsFull({
      sourceBlocks: blocks({
        cc_vin: {
          photos: Array.from({ length: 5 }, (_, i) => photo(i)),
          thecarapiRecords: [
            { id: "a", photos: [], photoUrls: Array.from({ length: 9 }, (_, i) => `https://img.example.test/a${i}.jpg`) },
            { id: "b", photos: [], photoUrls: ["https://img.example.test/b1.jpg", " "] },
          ],
        },
      }),
      vinScan: {
        indicators: [
          { id: "bid_cars", label: "bid.cars", country: "US", status: "found", summary: "", detail: "", openUrl: null, auctions: [{ photoCount: 7 }] },
        ],
      },
      vin: VIN,
    });
    expect(det.photos).toEqual({ auction_photos: 10 });
  });

  it("VIN SCAN izsoļu foto saites RAW laukā tiek saskaitītas", () => {
    const det = detectDealerSignalsFull({
      sourceBlocks: blocks({
        cc_vin: { rawUnprocessedData: `Kaut kas\nVIN SCAN izsoles foto:\nhttps://img.example.test/1.jpg\nhttps://img.example.test/2.jpg\nhttps://img.example.test/3.jpg\n\nCits` },
      }),
    });
    expect(det.photos).toEqual({ auction_photos: 3 });
  });

  it("arhīva foto: priekšskatu skaits (AutoDNA 10, CheckCar 12) -> lielākais; arhīvs aizstāj izsoļu rindu ar lielāko skaitu", () => {
    const det = detectDealerSignalsFull({
      sourceBlocks: blocks({}),
      vinScan: { indicators: [AUTODNA_PRECHECK, CHECKCAR] },
    });
    expect(det.kinds).toEqual(["archive_photos", "extra_history"]);
    expect(det.photos).toEqual({ archive_photos: 12 });
    const view = dealerSignalsEditorView(undefined, () => det);
    expect(dealerSignalsPdfRows(view, "lv")[0]?.text).toBe(
      "Pieejamas vēsturiskas fotogrāfijas: ~12 foto (piem. bojājumi, izsoles, sludinājumi)",
    );
    const withAuction = detectDealerSignalsFull({
      sourceBlocks: blocks({ cc_vin: { photos: Array.from({ length: 30 }, (_, i) => photo(i)) } }),
      autodnaPrecheck: { photos: 10, history: null },
    });
    expect(withAuction.kinds).toEqual(["archive_photos"]);
    expect(withAuction.photos).toEqual({ auction_photos: 30, archive_photos: 30 });
  });

  it("skaits nav zināms -> standarta teksts bez skaitļa (kā līdz šim)", () => {
    const det = detectDealerSignalsFull({
      sourceBlocks: blocks({}),
      vinScan: {
        indicators: [
          { id: "bid_cars", label: "bid.cars", country: "US", status: "found", summary: "", detail: "", openUrl: null, auctions: [{ photoUrl: "" , photoCount: 0, photoUrls: [] }] },
        ],
      },
      autodnaPrecheck: { photos: null, history: 3 },
    });
    expect(det.photos).toBeUndefined();
    const view = dealerSignalsEditorView(undefined, () => ({ kinds: ["auction_photos"] }));
    expect(dealerSignalsPdfRows(view, "lv")[0]?.text).toBe(DEALER_SIGNAL_DEFAULT_TEXTS.auction_photos.lv);
  });

  it("skaits seko datiem arī saglabātā stāvoklī; admina labotais teksts paliek; redaktorā redzams skaits", () => {
    const ws = workspace({ kinds: ["incidents", "auction_photos"], photos: { auction_photos: 14 } });
    ws.change(setDealerSignalTone(ws.view(), "incidents", "orange"));
    ws.reload();
    expect(ws.view().items.find((i) => i.kind === "auction_photos")?.photos).toBe(14);
    expect(ws.editorHtml()).toContain("Pieejamas izsoļu fotogrāfijas: ~14 foto</textarea>");
    ws.setDetected({ kinds: ["incidents", "auction_photos"], photos: { auction_photos: 22 } });
    expect(dealerSignalsPdfRows(ws.view(), "lv")[1]?.text).toBe("Pieejamas izsoļu fotogrāfijas: ~22 foto");
    expect(ws.pdfHtml()).toContain("~22 foto");
    // Admins labo skaitu pats («~20») - tas ir admina teksts un paliek, arī ja dati mainās.
    ws.change(patchDealerSignalItem(ws.view(), "auction_photos", { text: "Pieejamas izsoļu fotogrāfijas: ~20 foto" }));
    ws.setDetected({ kinds: ["incidents", "auction_photos"], photos: { auction_photos: 25 } });
    ws.reload();
    expect(dealerSignalsPdfRows(ws.view(), "lv")[1]?.text).toBe("Pieejamas izsoļu fotogrāfijas: ~20 foto");
  });

  it("manuāli pievienots foto signāls saņem skaitu, ja dati to zina", () => {
    const ws = workspace({ kinds: ["incidents"], photos: { archive_photos: 10 } });
    ws.change(addManualDealerSignal(ws.view(), "archive_photos"));
    ws.regenerate();
    expect(dealerSignalsPdfRows(ws.view(), "lv").find((r) => r.key === "archive_photos")?.text).toContain("~10 foto");
  });
});
