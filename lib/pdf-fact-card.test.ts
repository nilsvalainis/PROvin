import { describe, expect, it } from "vitest";
import {
  buildPdfFactCardHtml,
  collectRegistryFactCardRows,
  polishPdfFactCardRows,
} from "@/lib/pdf-fact-card";

describe("pdf-fact-card", () => {
  it("liek Dānijas faktus divās kv kolonnās, bez birkām un ar lielo burtu", () => {
    const rows = collectRegistryFactCardRows({
      ownersSummary: "Dānijas īpašnieku skaits: 2 (pēc reģistrācijas darbībām Dānijā, ne pēc OCTA).",
      statusRecords: [
        "Izmantošanas veids: privāta pasažieru pārvadāšana",
        "Degviela: dīzelis",
        "Jauda / piedziņa: 300 HK (221 kW) · pilnpiedziņa",
        "Euronorma: Euro VI",
        "DPF: ir",
        "Reģistrācijas statuss: noņemts no uzskaites (14.10.2024)",
        "Sekundārais statuss: noņemts no uzskaites (noņemta spēkā esoša reģistrācija)",
        "Pēdējā apskate: 16.10.2024, izturēta",
        "Pašreizējā OCTA: GF-FORSIKRING A/S (beigusies)",
      ].join("\n"),
      autoNotes: "Neizturētas apskates: 1.",
    });
    expect(rows).toEqual([
      { k: "Īpašnieku skaits Dānijā", v: "2" },
      { k: "Izmantošanas veids", v: "Privāti" },
      { k: "Degviela", v: "Dīzelis" },
      { k: "Jauda / piedziņa", v: "300 HK (221 kW) · Pilnpiedziņa" },
      { k: "Reģistrācijas statuss", v: "Noņemts no uzskaites (14.10.2024)" },
      { k: "Pēdējā apskate", v: "16.10.2024, Izturēta" },
      { k: "Pašreizējā OCTA", v: "GF-FORSIKRING A/S (Beigusies)" },
      { k: "Neizturētas apskates", v: "1" },
    ]);
    const html = buildPdfFactCardHtml(rows);
    expect(html).toContain("pdf-csddx-grid");
    expect(html).toContain("Transportlīdzekļa informācija");
    expect(html).toContain('pdf-csddx-gk">Degviela</span><span class="pdf-csddx-gv">Dīzelis<');
    expect(html).not.toContain("Euronorma");
    expect(html).not.toContain("DPF");
    expect(html).not.toContain("Sekundārais");
    expect(html).not.toContain("pdf-report-comment-note");
  });

  it("Somijas faktus liek vienā kv kolonnā", () => {
    const html = buildPdfFactCardHtml(
      [
        { k: "Īpašnieku skaits Somijā", v: "3" },
        { k: "Reģistrācijas statuss", v: "Noņemts no reģistra bojājuma dēļ" },
        { k: "Nākamā apskate", v: "12.2026" },
        { k: "Izmantošanas veids", v: "Privāti" },
      ],
      "Transportlīdzekļa informācija",
      { columns: 1 },
    );
    expect(html).toContain("pdf-v1-kv");
    expect(html).toContain("<td>Īpašnieku skaits Somijā</td><td>3</td>");
    expect(html).not.toContain("pdf-v1-kv-pair");
  });

  it("nemaina jau tīru Dānijas skaita rindu", () => {
    expect(
      polishPdfFactCardRows([{ k: "Īpašnieku skaits Dānijā", v: "2" }]),
    ).toEqual([{ k: "Īpašnieku skaits Dānijā", v: "2" }]);
  });

  it("hides empty placeholder values instead of printing Nav ierakstu", () => {
    expect(
      polishPdfFactCardRows([
        { k: "Īpašnieku skaits", v: "Nav ierakstu" },
        { k: "Statuss", v: "-" },
        { k: "Degviela", v: "dīzelis" },
      ]),
    ).toEqual([{ k: "Degviela", v: "Dīzelis" }]);
  });
});

describe("brīvs teikums piezīmēs (09.12)", () => {
  it("LV: komatus un mazos burtus nemaina", () => {
    const t = "Ir signāli, ka auto, iespējams, ir fiksēts bojājums";
    const rows = collectRegistryFactCardRows({ autoNotes: t });
    expect(rows).toEqual([{ k: "Piezīmes", v: t }]);
  });
  it("RU: komatus un mazos burtus nemaina", () => {
    const t = "Есть сигналы о том, что автомобиль, возможно, фигурировал в ДТП";
    const rows = collectRegistryFactCardRows({ autoNotes: t });
    expect(rows).toEqual([{ k: "Piezīmes", v: t }]);
  });
  it("īss saraksts joprojām ar lielo burtu", () => {
    expect(collectRegistryFactCardRows({ autoNotes: "dīzelis, pilnpiedziņa" })).toEqual([
      { k: "Piezīmes", v: "Dīzelis, Pilnpiedziņa" },
    ]);
  });
});
