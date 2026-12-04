import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AdminDealerVisitsTable } from "@/components/admin/AdminDealerVisitsTable";
import { buildDealerVisitRows, dealerVisitEntryErrors, type DealerVisitViewRow } from "@/lib/dealer-visits-view";
import { filterPdfRows, pdfRowKey, setPdfFieldToggle } from "@/lib/pdf-field-toggles";
import { PDF_FIELD_ROWS } from "@/lib/pdf-field-toggles-apply";

/** Viltoti dati. */
const serviceHistory = [
  { date: "14.09.2025", odometer: "103435", country: "Latvija" },
  { date: "02.04.2025", odometer: "9612", country: "Latvija" },
  { date: "11.09.2024", odometer: "91870", country: "Latvija" },
  { date: "30.01.2022", odometer: "68200", country: "Beļģija" },
];
const serviceWorks = [
  { date: "14.09.2025", odometer: "103435", location: "Serviss A", works: "Mazā apkope" },
  { date: "02.04.2025", odometer: "9612", location: "Serviss A", works: "Riepu maiņa" },
  { date: "11.09.2024", odometer: "91870", location: "Serviss A", works: "Front brake pads replaced" },
  { date: "18.03.2024", odometer: "", location: "Serviss A", works: "Akumulatora pārbaude" },
];

function render(readOnly = false) {
  const rows = buildDealerVisitRows(serviceHistory, serviceWorks);
  const errors = dealerVisitEntryErrors(rows, { now: new Date(Date.UTC(2026, 11, 3)) });
  return renderToStaticMarkup(
    <AdminDealerVisitsTable
      rows={rows}
      errors={errors}
      meta={(r) => ({ original: "", factId: null, tags: [], needsLv: /brake/i.test(r.works) })}
      readOnly={readOnly}
      mobile={false}
      ariaPrefix="Dīleris"
      onPatch={() => {}}
      onAdd={() => {}}
      onDelete={() => {}}
    />,
  );
}

describe("dīlera vizīšu tabula (makets A)", () => {
  it("viena tabula: vizītes, «Tikai odometrs», bez km - sarkans fons", () => {
    const html = render();
    expect(html.match(/data-dealer-visit-kind="visit"/g)).toHaveLength(4);
    expect(html.match(/data-dealer-visit-kind="odometer"/g)).toHaveLength(1);
    expect(html).toContain("Tikai odometrs");
    expect(html).toContain("bg-rose-50");
    expect(html).toContain("4 vizītes · 4 rādījumi");
  });

  it("ievades kļūda: dzintara fons, īss iemesls un «Dzēst»", () => {
    const html = render();
    expect(html).toContain('data-entry-error="missing_digit"');
    expect(html).toContain("Iespējama ievades kļūda: trūkst cipara");
    expect(html).not.toContain("km rādījumi");
    expect(html).toContain('aria-label="Dīleris dzēst rindu 02.04.2025"');
    expect(html).toContain("1 iespējama ievades kļūda");
  });

  it("nepārtulkotā rinda - maigs fons un skaits, bez tulkošanas pogām", () => {
    const html = render();
    expect(html).toContain("1 nav pārtulkota");
    expect(html).not.toMatch(/Pārtulkot/);
  });

  it("tikai lasīšanai - nav «+ Rinda» un «Dzēst»", () => {
    const html = render(true);
    expect(html).not.toContain("+ Rinda");
    expect(html).not.toContain(">Dzēst<");
  });

  it("«Dzēst odometru» - neitrāla poga, apstiprinājums lapā (nevis confirm)", () => {
    const btn = readFileSync("components/admin/AdminClearOdometerButton.tsx", "utf8");
    expect(btn).not.toContain("window.confirm");
    expect(btn).not.toMatch(/text-rose|text-red/);
    expect(btn).toContain("data-clear-odometer-confirm");
  });

  it("dīlera blokā vairs nav manuālās tulkošanas pogu, ir automātisks mēģinājums ar limitu", () => {
    const src = readFileSync("components/admin/AdminAutoRecordsSourceBlock.tsx", "utf8");
    expect(src).not.toContain("Pārtulkot visas");
    expect(src).not.toContain("Pārtulkot šo rindu");
    expect(src).toContain("DEALER_AUTO_TRANSLATE_MAX_TRIES");
    expect(src).toContain("<AdminDealerVisitsTable");
    // Neko citu nenoņem: «Dzēst odometru», PDF slēdzis, km josla.
    expect(src).toContain("<AdminClearOdometerButton");
    expect(src).toContain("<AdminPdfIncludeToggle");
    expect(src).toContain("<AdminMileageRangeBar");
  });

  it("viennozīmīgs labojums - iemesls ar ieteikto km un poga «Labot»", () => {
    const sh = [
      { date: "14.09.2025", odometer: "103435", country: "Latvija" },
      { date: "02.04.2025", odometer: "69120", country: "Latvija" },
      { date: "11.09.2024", odometer: "91870", country: "Latvija" },
    ];
    const rows = buildDealerVisitRows(sh, []);
    const html = renderToStaticMarkup(
      <AdminDealerVisitsTable
        rows={rows}
        errors={dealerVisitEntryErrors(rows, { now: new Date(Date.UTC(2026, 11, 3)) })}
        meta={() => ({ original: "", factId: null, tags: [], needsLv: false })}
        readOnly={false}
        mobile={false}
        ariaPrefix="Dīleris"
        onPatch={() => {}}
        onAdd={() => {}}
        onDelete={() => {}}
      />,
    );
    expect(html).toContain("Iespējama ievades kļūda: samainīti cipari - iespējams 96 120 km");
    expect(html).toContain('aria-label="Dīleris labot km 02.04.2025"');
    expect(html).toContain("0 vizītes · 3 rādījumi");
  });

  it("PDF ķeksis (#1440): dators - ķeksis rindas galā, izslēgta rinda pelēcīga; telefons - «Nav PDF» + lapā slēdzis", () => {
    const rows = buildDealerVisitRows(serviceHistory, serviceWorks);
    const off = rows.find((r) => r.date === "14.09.2025")!;
    const pdf = {
      isOn: (r: DealerVisitViewRow) => r.key !== off.key,
      set: () => {},
      readOnly: false,
    };
    const props = {
      rows,
      errors: new Map(),
      meta: () => ({ original: "", factId: null, tags: [], needsLv: false }),
      readOnly: false,
      ariaPrefix: "Dīleris",
      onPatch: () => {},
      onAdd: () => {},
      onDelete: () => {},
      pdf,
    };
    const desk = renderToStaticMarkup(<AdminDealerVisitsTable {...props} mobile={false} />);
    expect(desk.match(/data-dealer-visit-pdf="1"/g)).toHaveLength(rows.length);
    expect(desk.match(/data-pdf-off="1"/g)).toHaveLength(1);
    expect(desk).toContain('aria-label="Dīleris rinda 14.09.2025 - rādīt PDF"');
    const mob = renderToStaticMarkup(<AdminDealerVisitsTable {...props} mobile />);
    expect(mob.match(/data-pdf-off="1"/g)).toHaveLength(1);
    expect(mob).toContain("Nav PDF");
    // Bez `pdf` (konsultācijas u.c.) - ķekšu nav.
    const plain = renderToStaticMarkup(<AdminDealerVisitsTable {...props} pdf={null} mobile={false} />);
    expect(plain).not.toContain("data-dealer-visit-pdf");
  });

  it("PDF ķeksis apvienotajai rindai izslēdz gan vizīti, gan odometra rādījumu", () => {
    const rows = buildDealerVisitRows(serviceHistory, serviceWorks);
    const row = rows.find((r) => r.date === "11.09.2024")!;
    let t = setPdfFieldToggle(undefined, pdfRowKey(PDF_FIELD_ROWS.arWorks, serviceWorks[row.workIndex!]), false);
    t = setPdfFieldToggle(t, pdfRowKey(PDF_FIELD_ROWS.arMileage, serviceHistory[row.odoIndex!]), false);
    expect(filterPdfRows(t, PDF_FIELD_ROWS.arWorks, serviceWorks)?.map((r) => r.date)).not.toContain("11.09.2024");
    expect(filterPdfRows(t, PDF_FIELD_ROWS.arMileage, serviceHistory)?.map((r) => r.date)).not.toContain("11.09.2024");
    expect(filterPdfRows(t, PDF_FIELD_ROWS.arWorks, serviceWorks)).toHaveLength(3);
    const src = readFileSync("components/admin/AdminAutoRecordsSourceBlock.tsx", "utf8");
    expect(src).toContain("pdf={visitPdf}");
  });
});
