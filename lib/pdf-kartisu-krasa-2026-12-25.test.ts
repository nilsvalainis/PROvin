/**
 * 25.12.2026 (Nils): adminā izvēlētā krāsa vienmēr ir tā pati atskaitē (arī vecajiem `incidents` / `odometer`
 * brīdinājumiem; kartītes `summary:*` izvēle uzvar), un nobraukuma kritums > 100 000 km kartītei vienmēr sarkans.
 * Dati izdomāti.
 */
import { describe, expect, it } from "vitest";

import { emptyCsddFields } from "@/lib/admin-source-blocks";
import { buildPdfTopKeyCards } from "@/lib/pdf-report-top";
import {
  buildPdfReportSummaryTiles,
  pdfTileColorChoice,
  resolvePdfOdometerRollback,
  summaryTilesAsResolvedBanners,
  type PdfSummaryInput,
} from "@/lib/pdf-report-summary";
import type { ProvinManualBanner } from "@/lib/provin-alert-banners";

const ban = (kind: string, severity: ProvinManualBanner["severity"]): ProvinManualBanner =>
  ({ id: `ov-${kind}`, kind, text: "", severity }) as ProvinManualBanner;

/** Kritums no `from` uz `to` km: agregators (nav neatkarīgs) -> CSDD. */
const dropInput = (from: number, to: number): PdfSummaryInput =>
  ({
    manualVendorBlocks: [
      {
        title: "AutoDNA",
        mileageRows: [
          { date: "01.2023", odometer: String(from), country: "Vācija" },
          { date: "05.2023", odometer: String(from + 1000), country: "Vācija" },
        ],
        incidentRows: [],
        comments: "",
      },
    ],
    csddForm: {
      ...emptyCsddFields(),
      mileageHistory: [
        { date: "22.08.2023", odometer: String(to), country: "Latvija" },
        { date: "22.08.2024", odometer: String(to + 5000), country: "Latvija" },
      ],
    },
  }) as PdfSummaryInput;

const cardTone = (input: PdfSummaryInput, manuals: ProvinManualBanner[] | null, id: string) => {
  const tiles = buildPdfReportSummaryTiles(input, { manualBanners: manuals, keepEmpty: true });
  const cards = buildPdfTopKeyCards({ baseTiles: tiles, auctionsVisible: false, auctionsHaveData: false, lang: "lv" });
  return cards.find((c) => c.id === id)?.tone;
};

describe("operatora krāsas izvēle", () => {
  it("summary:* izvēle uzvar vecā brīdinājuma izvēli; pelēks / nav - null", () => {
    expect(pdfTileColorChoice([ban("summary:mileage", "yellow"), ban("odometer", "red")], "mileage")).toBe("warn");
    expect(pdfTileColorChoice([ban("odometer", "red")], "mileage")).toBe("alert");
    expect(pdfTileColorChoice([ban("incidents", "yellow")], "incidents")).toBe("warn");
    expect(pdfTileColorChoice([ban("summary:incidents", "grey"), ban("incidents", "red")], "incidents")).toBe("alert");
    expect(pdfTileColorChoice([ban("odometer", "grey")], "mileage")).toBeNull();
    expect(pdfTileColorChoice(null, "mileage")).toBeNull();
  });

  it("vecais odometer = sarkans -> ODOMETRS kartīte sarkana (kritums -14 922 km, neskaidrs)", () => {
    const inp = dropInput(223500, 215078);
    expect(cardTone(inp, null, "mileage")).toBe("warn");
    expect(cardTone(inp, [ban("odometer", "red")], "mileage")).toBe("alert");
    expect(cardTone(inp, [ban("summary:mileage", "yellow"), ban("odometer", "red")], "mileage")).toBe("warn");
  });

  it("konfliktējošas izvēles: summary:mileage sarkans pret vecu dzeltenu - sarkans", () => {
    const inp = dropInput(223500, 215078);
    expect(cardTone(inp, [ban("summary:mileage", "red"), ban("odometer", "yellow")], "mileage")).toBe("alert");
  });

  it("vecais incidents izvēle -> BOJĀJUMI kartīte", () => {
    const inp = dropInput(223500, 215078);
    // bojājumu nav, bet izvēle tiek lietota tiem pašiem toņiem
    const t = (m: ProvinManualBanner[] | null) =>
      buildPdfReportSummaryTiles(inp, { manualBanners: m, keepEmpty: true }).find((x) => x.id === "incidents")?.tone;
    expect(t([ban("incidents", "red")])).toBe("alert");
    expect(t([ban("incidents", "yellow")])).toBe("warn");
  });
});

describe("kritums virs 100 000 km", () => {
  it("99 000 - oranžs (18.12), 101 000 - sarkans bez diviem avotiem", () => {
    expect(cardTone(dropInput(300000, 201000), null, "mileage")).toBe("warn");
    expect(cardTone(dropInput(300000, 199000), null, "mileage")).toBe("alert");
  });

  it("ievades kļūda (izlaists cipars, sērija atgūstas) nav kritums - nav sarkana", () => {
    const inp = {
      csddForm: {
        ...emptyCsddFields(),
        mileageHistory: [
          { date: "10.03.2018", odometer: "160100", country: "Latvija" },
          { date: "12.03.2019", odometer: "185000", country: "Latvija" },
          { date: "15.06.2019", odometer: "18640", country: "Latvija" },
          { date: "20.09.2019", odometer: "187300", country: "Latvija" },
          { date: "22.03.2021", odometer: "218000", country: "Latvija" },
        ],
      },
    } as PdfSummaryInput;
    expect(resolvePdfOdometerRollback(inp)).toBeNull();
    expect(cardTone(inp, null, "mileage")).not.toBe("alert");
  });
});

describe("admins rāda to pašu krāsu", () => {
  it("neskaidrs kritums: admins oranžs (kā PDF); izvēle - izvēles krāsa", () => {
    const inp = dropInput(223500, 215078);
    const tiles = buildPdfReportSummaryTiles(inp, { keepEmpty: true });
    const sev = (m: ProvinManualBanner[] | null) =>
      summaryTilesAsResolvedBanners(tiles, m).find((b) => b.kind === "summary:mileage")?.severity;
    expect(sev(null)).toBe("yellow");
    expect(sev([ban("odometer", "red")])).toBe("red");
    expect(sev([ban("summary:mileage", "yellow"), ban("odometer", "red")])).toBe("yellow");
  });

  it("kritums > 100 000 km: admins sarkans", () => {
    const tiles = buildPdfReportSummaryTiles(dropInput(300000, 150000), { keepEmpty: true });
    expect(summaryTilesAsResolvedBanners(tiles, null).find((b) => b.kind === "summary:mileage")?.severity).toBe("red");
  });
});
