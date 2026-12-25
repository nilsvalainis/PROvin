/**
 * 25.12: CSDD brīdinājums «Nobraukums samazinājies» lieto TO PAŠU klasifikāciju kā PDF nobraukuma tabula.
 * Izdomāti dati (repo ir publisks).
 */
import { describe, expect, it } from "vitest";
import { emptyCsddFields, type CsddFormFields } from "@/lib/admin-source-blocks";
import { buildCsddSignalRows, csddOdometerDrop } from "@/lib/csdd-bloki-pdf-html";
import { resolveLatestConfirmedMileage } from "@/lib/odometer-anomaly-classify";
import { buildPdfMileageHistoryModel } from "@/lib/pdf-mileage-history";
import { buildSourceMileageSparkHtml } from "@/lib/unified-mileage-chart";
import { pdfTopOdometerSourceName } from "@/lib/pdf-report-top";
import {
  collectUnifiedMileageRows,
  parseMileageDateForSort,
  prepareUnifiedMileageDisplayRows,
  type UnifiedMileageRow,
} from "@/lib/unified-mileage";
import type { CsddPdfBlokiFlags } from "@/lib/pdf-visibility";

const ALL: CsddPdfBlokiFlags = {
  csddPdfWarnings: true,
  csddPdfRestrictions: true,
  csddPdfMeasurements: true,
  csddPdfTaAnalysis: true,
};

function csddForm(readings: Array<[string, string]>): CsddFormFields {
  return {
    ...emptyCsddFields(),
    mileageHistory: readings.map(([date, odometer]) => ({ date, odometer, country: "Latvija" })),
  };
}

function rowsOf(f: CsddFormFields): UnifiedMileageRow[] {
  return prepareUnifiedMileageDisplayRows(collectUnifiedMileageRows({ csddForm: f }));
}

const TYPO: Array<[string, string]> = [
  ["10.03.2019", "98500"],
  ["14.06.2020", "121300"],
  ["20.07.2021", "139800"],
  ["02.08.2022", "152600"],
  ["13.08.2024", "169214"],
  ["05.09.2024", "17168"],
  ["11.10.2025", "175000"],
  ["17.08.2026", "186995"],
];

describe("CSDD kritums = nobraukuma tabulas klasifikācija", () => {
  it("(a) trūkstošs cipars (17 168 starp 169 214 un 175 000) - nav «Nobraukums samazinājies», skaits sakrīt ar tabulu", () => {
    const f = csddForm(TYPO);
    const rows = rowsOf(f);
    const model = buildPdfMileageHistoryModel(rows);
    // Tabula: ievades kļūda, nevis kritums.
    const typoRow = rows.find((r) => r.odometer.replace(/\D/g, "") === "17168")!;
    expect(model.entryErrorOrders.has(typoRow.sourceOrder)).toBe(true);
    expect(model.drops).toHaveLength(0);
    // CSDD josla: arī nav krituma (ne ar kontekstu, ne bez).
    expect(csddOdometerDrop(f)).toBeNull();
    expect(csddOdometerDrop(f, { rows })).toBeNull();
    const titles = buildCsddSignalRows(f, null, ALL, "lv", { rows }).map((r) => r.title);
    expect(titles).not.toContain("Nobraukums samazinājies");
    // Mini grafika skaits = tabulas rindu skaits (8), arī ar ievades kļūdu.
    const spark = buildSourceMileageSparkHtml(rows, "csdd");
    expect(spark).toContain("8 rādījumi");
    expect(spark).not.toContain("7 rādījumi");
  });

  it("(b) īsts paliekošs kritums CSDD rādījumos - brīdinājums ir", () => {
    const f = csddForm([
      ["10.03.2019", "240000"],
      ["14.06.2020", "262000"],
      ["20.07.2021", "282000"],
      ["02.08.2022", "126303"],
      ["11.10.2023", "141000"],
      ["17.08.2024", "155500"],
    ]);
    const rows = rowsOf(f);
    expect(csddOdometerDrop(f, { rows })).toMatchObject({ from: { km: 282000, date: "20.07.2021" }, to: { km: 126303, date: "02.08.2022" } });
    const sig = buildCsddSignalRows(f, null, ALL, "lv", { rows });
    expect(sig[0]).toMatchObject({ tone: "alert", title: "Nobraukums samazinājies" });
    expect(sig[0]!.note).toBe("20.07.2021: 282 000 km → 02.08.2022: 126 303 km (CSDD rādījumi)");
  });

  it("(b2) operatora atcelts kritums tabulā - arī CSDD joslā nav", () => {
    const f = csddForm([
      ["20.07.2021", "282000"],
      ["02.08.2022", "126303"],
      ["11.10.2023", "141000"],
    ]);
    const rows = rowsOf(f);
    const drop = buildPdfMileageHistoryModel(rows).drops[0]!;
    expect(drop).toBeDefined();
    expect(csddOdometerDrop(f, { rows, overrides: [{ key: drop.key, action: "dismiss" }] })).toBeNull();
  });

  it("(c) sīka starpība (300 km) nav kritums", () => {
    const f = csddForm([
      ["10.03.2022", "150300"],
      ["12.04.2023", "150000"],
      ["15.05.2024", "162000"],
    ]);
    expect(csddOdometerDrop(f)).toBeNull();
    expect(buildCsddSignalRows(f, null, ALL, "lv", { rows: rowsOf(f) })).toHaveLength(0);
  });
});

describe("Pēdējā rādījuma avots: tas pats datums + km - CSDD pirmais", () => {
  const row = (sourceOrder: number, sourceLabel: string, date: string, odometer: string): UnifiedMileageRow => ({
    date,
    odometer,
    country: "Latvija",
    sortableTime: parseMileageDateForSort(date),
    sourceOrder,
    sourceLabel,
  });

  it("(d) CSDD un AutoDNA ar to pašu datumu un km -> «CSDD», rādījums nemainās", () => {
    const rows = [
      row(1, "CSDD", "11.10.2025", "175000"),
      row(2, "CSDD", "17.08.2026", "186995"),
      row(3, "AutoDNA", "17.08.2026", "186995"),
    ];
    const r = resolveLatestConfirmedMileage(rows)!;
    expect(r.row.date).toBe("17.08.2026");
    expect(r.row.odometer.replace(/\D/g, "")).toBe("186995");
    expect(r.sourceLabel).toBe("CSDD");
    expect(pdfTopOdometerSourceName(r.sourceLabel, r.row.date, null, "lv")).toBe("CSDD");
  });

  it("dīleris pirms komerciālā avota, ja CSDD šim rādījumam nav", () => {
    const rows = [
      row(1, "AutoDNA", "17.08.2026", "186995"),
      row(2, "OFICIĀLĀ DĪLERA DATI", "17.08.2026", "186995"),
    ];
    expect(resolveLatestConfirmedMileage(rows)!.sourceLabel).toBe("OFICIĀLĀ DĪLERA DATI");
  });

  it("cits km tajā pašā dienā - avots nemainās", () => {
    const rows = [row(1, "CSDD", "17.08.2026", "186100"), row(2, "AutoDNA", "18.08.2026", "186995")];
    expect(resolveLatestConfirmedMileage(rows)!.sourceLabel).toBe("AutoDNA");
  });
});
