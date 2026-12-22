/**
 * 22.12.2026 pasūtījumu pārbaudē atrastās parsētāju kļūdas. Paraugi - īstu atskaišu teksta forma ar izdomātu VIN,
 * datumiem, km un summām.
 */
import { describe, expect, it } from "vitest";

import { applyCopilotActions } from "@/lib/admin-copilot-apply";
import { parseCopilotAiPayload } from "@/lib/admin-copilot-parse";
import { createDefaultSourceBlocks, vendorAvotuBlockToPlainText } from "@/lib/admin-source-blocks";
import { parseAutodnaDamageDetails, parseAutodnaDamageEvents } from "@/lib/autodna-damage-parse";
import { extractAutodnaReport } from "@/lib/autodna-report-extract";
import { sanitizeDealerVehicleInfo } from "@/lib/dealer-vehicle-info-en";
import { parseCarverticalFunctionList } from "@/lib/factory-equipment-paste-parse";
import { keepLossAmountQualifier, parseLossAmountEurBounds } from "@/lib/loss-amount-format";
import { dealerEquipmentItemsFromLines } from "@/lib/pdf-equipment-groups";
import { extractPdfTextDetailed } from "@/lib/pdf-text-extract-server";
import { buildVendorCopilotActions } from "@/lib/vendor-pdf-agent-merge";

/** pdf-parse izvade: abas kolonnas un kods ar aprakstu salīmēti. */
const CV_BMW = `Funkciju saraksts
Mēs pievienojām īsus mākslīgā intelekta (MI) ģenerētus aprakstus, lai vienkāršiem vārdiem izskaidrotu katru ražotāja funkciju.
S01CBCO2 equipmentS01CCAuto start/stop function
S01CDBrake Energy RegenerationS0205Automatic transmission
S021P19" M light alloy wheels Double-spoke style 664 M with
mixed tyres and run-flat properties
S0258Tyres with runflat propertiesS02K4BMW LA wheel, V spoke 331
S02VAChassis & suspens. setup"Adaptive Drive"S0302Alarm system
Automātiski apstājas un atkārtoti iedarbina dzinēju
Izmanto bremzēšanas enerģiju reģenerācijaiUzstādīta automātiskā pārnesumkārba
VIN numurs:WBA5K31060D000001Ģenerēšanas datums:22.12.2026Derīguma termiņš beidzas21.01.2027

S04U2Driving experience switch incl. ECO PROS04URAmbient interior light
S0610Head-up displayS0654DAB tuner
S06AKConnected Drive ServicesS06WAInstrument panel with extended scope
S08V1Information plate
Informācijas plāksne ar svarīgāko informāciju
Laikposms
S0999Should not be read`;

describe("carVertical BMW aprīkojums: divas kolonnas nesalīp", () => {
  const rows = parseCarverticalFunctionList(CV_BMW);

  it("visi kodi pilni, apraksti bez «S0» astes un bez blakus kolonnas", () => {
    expect(rows.map((r) => r.code)).toEqual([
      "S01CB", "S01CC", "S01CD", "S0205", "S021P", "S0258", "S02K4", "S02VA", "S0302",
      "S04U2", "S04UR", "S0610", "S0654", "S06AK", "S06WA", "S08V1",
    ]);
    expect(rows.find((r) => r.code === "S01CB")?.description).toBe("CO2 equipment");
    expect(rows.find((r) => r.code === "S01CD")?.description).toBe("Brake Energy Regeneration");
    expect(rows.find((r) => r.code === "S04U2")?.description).toBe("Driving experience switch incl. ECO PRO");
    expect(rows.find((r) => r.code === "S021P")?.description).toBe(
      '19" M light alloy wheels Double-spoke style 664 M with mixed tyres and run-flat properties',
    );
    expect(rows.some((r) => /S0|[āēīūčģķļņšž]/i.test(r.description))).toBe(false);
  });

  it("PDF aprīkojuma pozīcijā kods ir BMW trīszīmju forma", () => {
    expect(dealerEquipmentItemsFromLines(rows).slice(0, 4).map((i) => i.code)).toEqual(["1CB", "1CC", "1CD", "205"]);
  });

  it("VW: kods, kura apraksts sākas ar skaitli, nepielīp pie blakus kolonnas", () => {
    const vw = parseCarverticalFunctionList(
      ["Funkciju saraksts", "3U1Folding luggage compartment cover3ZB3-point seat belts, outer rear", "G03Shock absorption in frontG1D7-speed automatic transmission"].join("\n"),
    );
    expect(vw.map((r) => `${r.code} ${r.description}`)).toEqual([
      "3U1 Folding luggage compartment cover",
      "3ZB 3-point seat belts, outer rear",
      "G03 Shock absorption in front",
      "G1D 7-speed automatic transmission",
    ]);
  });
});

const AUTODNA = `Transportlīdzekļa vēsture

2020
14.07.2020
Transportlīdzeklis reģistrēts
Iepriekšējās reģistrācijas valsts Vācija
Valsts Latvija
14.07.2020
Veikta tehniskā apskate
Odometra rādījums
126 000 km
Atrašanās vieta Jelgava
Valsts Latvija
17.03.2020
Ziņots jaunais īpašnieks
Jauns īpašnieks Biznesa klients
Valsts Nīderlande
2015
12.06.2015
Transportlīdzeklis reģistrēts
Paralēlais imports
Valsts Nīderlande
12.06.2015
Ziņots jaunais īpašnieks
Jauns īpašnieks Privāts klients
Dīlera cena 101 000 EUR
Valsts Nīderlande
2014
06.2014
Transportlīdzekļa zaudējumu apjoms
Summa <=100 EUR
Valsts Vācija
Datu interpretācijas noteikumi:`;

function applyAutodna(text = AUTODNA, blocks = createDefaultSourceBlocks()) {
  const actions = buildVendorCopilotActions(extractAutodnaReport(text), "autodna");
  // Tas pats ceļš, ko iet `/api/admin/copilot/vendor-pdf` un AutoDNA «Ievietot».
  const parsed = parseCopilotAiPayload(JSON.stringify({ summary: "", actions })).actions;
  expect(parsed.length).toBe(actions.length);
  return applyCopilotActions(blocks, parsed).sourceBlocks;
}

describe("AutoDNA: īpašnieka veids, dīlera cena, iepriekšējā valsts nonāk pasūtījumā", () => {
  it("laikposma rindām saglabā vietu un detaļas; AI konteksts tās redz", () => {
    const block = applyAutodna().autodna;
    const rows = block.vehicleHistoryTimeline ?? [];
    const find = (date: string, d: RegExp) => rows.find((r) => r.date === date && d.test(r.description));
    expect(find("17.03.2020", /īpašnieks/)?.details).toBe("Jauns īpašnieks Biznesa klients");
    expect(find("12.06.2015", /īpašnieks/)?.details).toBe("Jauns īpašnieks Privāts klients; Dīlera cena 101 000 EUR");
    expect(find("12.06.2015", /reģistrēts/)?.details).toBe("Paralēlais imports");
    expect(find("14.07.2020", /reģistrēts/)?.details).toBe("Iepriekšējās reģistrācijas valsts Vācija");
    expect(find("14.07.2020", /apskate/)?.location).toBe("Jelgava");
    expect(vendorAvotuBlockToPlainText(block)).toContain("Dīlera cena 101 000 EUR");
  });

  it("copilot JSON rindas parsēšana nepazaudē vietu un detaļas", () => {
    const [a] = parseCopilotAiPayload(JSON.stringify({
      summary: "",
      actions: [
        {
          type: "upsert_vehicle_history_timeline_row", source: "autodna", date: "12.06.2015", country: "Nīderlande",
          description: "Ziņots jaunais īpašnieks", details: "Jauns īpašnieks Privāts klients", location: "Utrehta", confidence: "high",
        },
      ],
    })).actions;
    expect(a).toMatchObject({ details: "Jauns īpašnieks Privāts klients", location: "Utrehta" });
  });

  it("atkārtota ielase papildina veco rindu, operatora PDF izvēli nemaina un nedublē", () => {
    const old = createDefaultSourceBlocks();
    old.autodna = {
      ...old.autodna,
      vehicleHistoryTimeline: [
        { date: "17.03.2020", country: "Nīderlande", description: "Ziņots jaunais īpašnieks", includeInPdf: true, pdfManual: true },
      ],
    };
    const rows = (applyAutodna(AUTODNA, old).autodna.vehicleHistoryTimeline ?? []).filter((r) => r.date === "17.03.2020");
    expect(rows).toEqual([
      {
        date: "17.03.2020", country: "Nīderlande", description: "Ziņots jaunais īpašnieks", includeInPdf: true, pdfManual: true,
        details: "Jauns īpašnieks Biznesa klients",
      },
    ]);
  });
});

describe("AutoDNA «<=100 EUR»", () => {
  it("abi parsētāji saglabā robežu un pareizo negadījuma datumu", () => {
    const row = { csngDate: "06.2014", lossAmount: "līdz 100 €", incidentNo: "Vācija" };
    expect(extractAutodnaReport(AUTODNA).incidents).toEqual([row]);
    expect(parseAutodnaDamageEvents(AUTODNA)).toEqual([row]);
    const d = parseAutodnaDamageDetails(AUTODNA);
    expect(d.map((r) => [r.date, r.lossAmount])).toEqual([["06.2014", "līdz 100 €"]]);
  });

  it("parasta summa bez zīmes un diapazons nemainās; robeža ir skaitliski lietojama", () => {
    expect(keepLossAmountQualifier("1 000 - 1 500 EUR", "1 000 - 1 500 €")).toBe("1 000 - 1 500 €");
    expect(keepLossAmountQualifier(">5000 CZK", "200 €")).toBe("virs 200 €");
    expect(keepLossAmountQualifier("<=100 EUR", "līdz 100 €")).toBe("līdz 100 €");
    expect(parseLossAmountEurBounds("līdz 100 €")).toEqual({ lo: 100, hi: 100 });
  });
});

describe("Aizklāts VIN un skenēts PDF", () => {
  it("aizklātu carVertical VIN neieraksta dīlera laukā", () => {
    expect(sanitizeDealerVehicleInfo({ vinCode: "WBAJB510*********", model: "540" })).toEqual({ model: "540" });
    expect(sanitizeDealerVehicleInfo({ vinCode: "WBA5K31060D000001" }).vinCode).toBe("WBA5K31060D000001");
  });

  it("PDF bez teksta slāņa: baiti pēc izvilkšanas paliek lietojami AI nolasīšanai", async () => {
    const objs = [
      "<</Type/Catalog/Pages 2 0 R>>",
      "<</Type/Pages/Kids[3 0 R]/Count 1>>",
      "<</Type/Page/Parent 2 0 R/MediaBox[0 0 100 100]>>",
    ];
    let pdf = "%PDF-1.4\n";
    const offs: number[] = [];
    objs.forEach((o, i) => {
      offs.push(pdf.length);
      pdf += `${i + 1} 0 obj${o}endobj\n`;
    });
    const xref = pdf.length;
    pdf += `xref\n0 4\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer<</Size 4/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
    const bytes = new TextEncoder().encode(pdf);
    const buffer = bytes.buffer.slice(0) as ArrayBuffer;
    const size = buffer.byteLength;
    const r = await extractPdfTextDetailed(buffer);
    expect(r.ok).toBe(false);
    expect(r.pageCount).toBe(1);
    expect(buffer.byteLength).toBe(size);
  });
});
