import { beforeEach, describe, expect, it } from "vitest";

import { applyCopilotActions } from "@/lib/admin-copilot-apply";
import { parseCopilotAiPayload } from "@/lib/admin-copilot-parse";
import {
  citiAvotiSectionPdfTitle,
  coerceVendorAvotuBlock,
  createDefaultSourceBlocks,
  emptyCitiAvotiSection,
  SOURCE_BLOCK_LABELS,
  toPdfManualVendorBlocks,
} from "@/lib/admin-source-blocks";
import { buildVehicleLifecycleEvents } from "@/lib/vehicle-lifecycle-timeline";
import { extractAutodnaReport } from "@/lib/autodna-report-extract";
import { extractCarverticalReport } from "@/lib/carvertical-report-extract";
import { convertAmountTextToEur, setEcbDailyRatesForTests } from "@/lib/currency-eur-convert";
import { parseVendorPdfAgentPayload } from "@/lib/vendor-pdf-agent-payload";
import {
  buildVendorCopilotActions,
  mergeVendorReportExtracts,
  resolveExtractCountries,
} from "@/lib/vendor-pdf-agent-merge";
import { emptyVendorReportExtract } from "@/lib/vendor-report-extract";
import { emptyOutvinDataBundle } from "@/lib/outvin-data-bundle";
import { emptyOutvinDealerReport, emptyOutvinVehicleInfo } from "@/lib/outvin-dealer-types";
import { formatVendorServiceHistoryText } from "@/lib/vendor-service-history";
import { collectWorkspaceCountryTimeline } from "@/lib/workspace-country-timeline";

const TEST_ECB_RATES = {
  date: "2026-10-15",
  rates: { CZK: 25, USD: 1.09, GBP: 0.85, PLN: 4.3, SEK: 11.3 },
} as const;
setEcbDailyRatesForTests(TEST_ECB_RATES);
beforeEach(() => {
  setEcbDailyRatesForTests(TEST_ECB_RATES);
});

const AUTODNA_TEXT = `Transportlīdzekļa vēsture
13.10.2025
Veikta tehniskā apskate
Odometra rādījums
254 941 km
Valsts Latvija
04.2020
Ziņots par odometra rādījumu
Odometra rādījums
169 751 km
06.2023
Transportlīdzekļa zaudējumu apjoms
Summa 510 000 - 520 000 CZK
Valsts Čehijas Republika
24.10.2019
Pārdošanai piedāvātas automašīnas
Odometra rādījums
159 383 km
Virsbūves krāsa Melns
Cena 29 380 EUR
Valsts Čehijas Republika
Datu interpretācijas noteikumi
`;

const AUTODNA_SERVICE_TEXT = `Transportlīdzekļa vēsture
12.2023
Transportlīdzekļu apkalpošana vai apskate
Odometra rādījums
47 521 km
Regulārā apkope
Salona gaisa filtra maiņa
Dzinēja gaisa filtra maiņa
Auto Vēstures Atskaite autoDNA TMBJJ7NXXNYZ00042
Pārbaudiet ziņojuma oriģinalitāti - noskenējiet galvenē redzamo QR kodu.
TMBJJ7NXXNYZ00042
Eļļas maiņa
Valsts Latvija
10.01.2026
Veikta tehniskā apskate
Odometra rādījums
91 038 km
Rezultāts Izgāja
Atrašanās vieta Rīga
Valsts Latvija
01.2022
Transportlīdzekļu apkalpošana vai apskate
Pirms piegādes sagatavošana
Valsts Latvija
Datu interpretācijas noteikumi
`;

const CARVERTICAL_TEXT = `Odometra rādījumu ieraksti
11.2019. 159 394 km
10.2025. 254 827 km
Bojājumu ieraksti
02.2019.Vācija
Novērtējums
Aptuvenā iepriekš gūto bojājumu vērtība
8501 € - 9000 €
Transportlīdzekļa specifikācija
Modelis
A6
Dzinēja kods
CVUA
Transmisijas tips
Automātiskā ātrumkārba
Krāsa
Melns
Laikposms
11.2019. Čehija
10.2025. Latvija
LY8X/Havana Black Metallic/Havana Black Metallic
N5DValcona leather
G1G8-speed automatic transmission for four-wheel drive
WAUZZZ4G8GNZ00065
`;

describe("currency → EUR", () => {
  it("konvertē CZK diapazonu un noapaļo", () => {
    expect(convertAmountTextToEur("510 000 - 520 000 CZK")?.display).toBe("20 400 - 20 800 €");
  });

  it("EUR summu atstāj precīzi kā atskaitē", () => {
    expect(convertAmountTextToEur("8501 € - 9000 €")?.display).toBe("8 501 - 9 000 €");
  });

  it("tekstu bez cipariem neizdomā", () => {
    expect(convertAmountTextToEur("nav datu")).toBeNull();
  });
});

describe("AutoDNA deterministiskā ekstrakcija", () => {
  const extract = extractAutodnaReport(AUTODNA_TEXT);

  it("izvelk nobraukumu ar datumu DD.MM.YYYY un valsti", () => {
    expect(extract.mileage).toEqual([
      { date: "13.10.2025", odometer: "254941", country: "Latvija" },
      { date: "01.04.2020", odometer: "169751", country: "" },
      { date: "24.10.2019", odometer: "159383", country: "Čehija" },
    ]);
  });

  it("negadījuma summu pārrēķina uz EUR", () => {
    expect(extract.incidents).toEqual([
      { csngDate: "06.2023", lossAmount: "20 400 - 20 800 €", incidentNo: "Čehija" },
    ]);
  });

  it("cenas ierakstu neuzskata par negadījumu", () => {
    expect(extract.incidents.some((r) => r.lossAmount.includes("29 380"))).toBe(false);
    expect(extract.notes.some((n) => n.includes("29 380 EUR"))).toBe(true);
  });

  it("sludinājuma valsti neliek countryTimeline (nav fiziska pārvietošanās)", () => {
    expect(extract.countryTimeline.some((e) => e.date === "24.10.2019")).toBe(false);
    expect(extract.countryTimeline.some((e) => e.date === "13.10.2025" && e.country === "Latvija")).toBe(
      true,
    );
  });

  it("katru virsrakstu (TA, odometrs, cena) liek laikposmā; zaudējumu rindu - nē", () => {
    expect(extract.vehicleHistoryTimeline).toEqual([
      {
        date: "13.10.2025",
        country: "Latvija",
        description: "Veikta tehniskā apskate",
        odometer: "254941",
      },
      {
        date: "01.04.2020",
        country: "",
        description: "Ziņots par odometra rādījumu",
        odometer: "169751",
      },
      {
        date: "24.10.2019",
        country: "Čehija",
        description: "Pārdošanai piedāvātas automašīnas (29 380 EUR)",
        odometer: "159383",
        // 03.12: pārējie notikuma lauki (AI kontekstam).
        details: "Virsbūves krāsa Melns",
      },
    ]);
    expect(extract.vehicleHistoryTimeline.some((r) => /zaud[ēe]jumu/i.test(r.description))).toBe(false);
  });
});

describe("AutoDNA apkopes → Servisa vēsture", () => {
  const extract = extractAutodnaReport(AUTODNA_SERVICE_TEXT);

  it("saglabā visus darbus, arī pāri lappuses pārrāvumam", () => {
    expect(extract.serviceHistory).toEqual([
      {
        date: "01.12.2023",
        odometer: "47521",
        country: "Latvija",
        category: "Regulārā apkope",
        location: "",
        works: [
          "Salona gaisa filtra maiņa",
          "Dzinēja gaisa filtra maiņa",
          "Eļļas maiņa",
        ],
      },
      {
        date: "01.01.2022",
        odometer: "",
        country: "Latvija",
        category: "",
        location: "",
        works: ["Pirms piegādes sagatavošana"],
      },
    ]);
  });

  it("neiekļauj tehniskās apskates servisā, bet liek laikposmā ar rezultātu", () => {
    expect(extract.serviceHistory.some((e) => e.date === "10.01.2026")).toBe(false);
    expect(extract.vehicleHistoryTimeline).toEqual([
      {
        date: "10.01.2026",
        country: "Latvija",
        description: "Veikta tehniskā apskate: Izgāja",
        odometer: "91038",
        // 03.12: apskates vieta no «Atrašanās vieta …» (FLASH MAX to neredzēja).
        location: "Rīga",
      },
    ]);
  });

  it("formatē rindas laukam „Servisa vēsture”", () => {
    expect(formatVendorServiceHistoryText(extract.serviceHistory)).toBe(
      [
        "01.12.2023 | 47 521 km | Regulārā apkope: Salona gaisa filtra maiņa, Dzinēja gaisa filtra maiņa, Eļļas maiņa",
        "01.01.2022 | Pirms piegādes sagatavošana",
      ].join("\n"),
    );
  });

  it("aizpilda strukturēto servisa tabulu, nevis rezerves teksta lauku", () => {
    const actions = buildVendorCopilotActions(extract, "autodna");
    const first = applyCopilotActions(createDefaultSourceBlocks(), actions, { onlyAuto: false });
    const rows = first.sourceBlocks.auto_records.serviceWorks;
    expect(rows).toEqual([
      {
        date: "01.12.2023",
        odometer: "47521",
        location: "",
        works: ["Regulārā apkope", "Eļļas maiņa", "Salona gaisa filtra maiņa", "Dzinēja gaisa filtra maiņa"].join(
          "\n",
        ),
      },
      { date: "01.01.2022", odometer: "", location: "", works: "Pirms piegādes sagatavošana" },
    ]);
    expect(first.sourceBlocks.auto_records.serviceHistoryNotes).toBe("");
  });

  it("atkārtota augšupielāde nedublē rindas", () => {
    const actions = buildVendorCopilotActions(extract, "autodna");
    const first = applyCopilotActions(createDefaultSourceBlocks(), actions, { onlyAuto: false });
    const again = applyCopilotActions(first.sourceBlocks, actions, { onlyAuto: false });
    expect(again.sourceBlocks.auto_records.serviceWorks).toEqual(
      first.sourceBlocks.auto_records.serviceWorks,
    );
    expect(again.skipped.map((s) => s.reason)).toContain("service_work_row_exists");
  });

  it("AI „tehniskā apskate” kategoriju atmet, apkopi pieņem", () => {
    const payload = parseVendorPdfAgentPayload(
      JSON.stringify({
        vendor: "autodna",
        mileage: [],
        incidents: [],
        countryTimeline: [],
        serviceHistory: [
          { date: "10.01.2026", category: "Veikta tehniskā apskate", works: ["Rezultāts Izgāja"] },
          {
            date: "05.2025",
            odometer: "75 634 km",
            category: "Regulārā apkope",
            location: "Rīga",
            works: ["Eļļas maiņa"],
          },
        ],
      }),
      "autodna",
    );
    expect(payload.serviceHistory).toEqual([
      {
        date: "01.05.2025",
        odometer: "75634",
        country: "",
        category: "Regulārā apkope",
        location: "Rīga",
        works: ["Eļļas maiņa"],
      },
    ]);
  });

  it("dīlera atbildē servisa punkts nonāk vietas laukā, ne darbos", () => {
    const payload = parseVendorPdfAgentPayload(
      JSON.stringify({
        vendor: "dealer",
        mileage: [],
        incidents: [],
        countryTimeline: [],
        serviceHistory: [
          {
            date: "23.10.2014",
            odometer: "120 475 km",
            location: "Niederlassung Bonn BMW AG, Bonn",
            works: ["Set oil-filter element", "Vehicle check"],
          },
        ],
      }),
      "dealer",
    );
    expect(payload.serviceHistory).toEqual([
      {
        date: "23.10.2014",
        odometer: "120475",
        country: "",
        category: "",
        location: "Niederlassung Bonn BMW AG, Bonn",
        works: ["Eļļas filtra komplekts", "Tehniskā pārbaude servisā"],
      },
    ]);
  });

  it("dīlera Key Read / CBS termiņus no AI servisa vēstures atmet", () => {
    const payload = parseVendorPdfAgentPayload(
      JSON.stringify({
        vendor: "dealer",
        mileage: [{ date: "27.05.2024", odometer: "80021", country: "" }],
        incidents: [],
        countryTimeline: [],
        serviceHistory: [
          {
            date: "27.05.2024",
            odometer: "80021",
            location: "Niederlassung Bonn BMW AG, Bonn",
            works: [
              "Atslēgas nolasījums (CBS): Tehniskā pārbaude servisā - 01.06.2024; Bremžu šķidrums - 01.06.2024",
            ],
          },
        ],
      }),
      "dealer",
    );
    expect(payload.serviceHistory).toEqual([]);
  });
});

describe("CarVertical deterministiskā ekstrakcija", () => {
  const extract = extractCarverticalReport(CARVERTICAL_TEXT);

  it("izvelk odometra rindas bez valsts kolonnas", () => {
    expect(extract.mileage.map((r) => `${r.date}|${r.odometer}`)).toEqual([
      "01.10.2025|254827",
      "01.11.2019|159394",
    ]);
  });

  it("aizpilda valstis no „Laikposms” laika skalas", () => {
    const resolved = resolveExtractCountries(extract);
    expect(resolved.mileage).toEqual([
      { date: "01.10.2025", odometer: "254827", country: "Latvija" },
      { date: "01.11.2019", odometer: "159394", country: "Čehija" },
    ]);
  });

  it("dīlera laukos ņem garāko apzīmējumu ar kodu", () => {
    expect(extract.vehicleInfo.color).toBe("Havana Black Metallic (LY8X)");
    expect(extract.vehicleInfo.interior).toBe("Valcona leather (N5D)");
    expect(extract.vehicleInfo.engineCode).toBe("CVUA");
    expect(extract.vehicleInfo.vinCode).toBe("WAUZZZ4G8GNZ00065");
    expect(extract.vehicleInfo.transmission).toContain("G1G");
  });

  it("bez Funkciju saraksta komplektāciju neaizpilda", () => {
    expect(extract.equipment).toEqual([]);
  });

  it("Funkciju sarakstu liek komplektācijā oriģinālajā valodā", () => {
    const withList = extractCarverticalReport(`${CARVERTICAL_TEXT}
Funkciju saraksts
Informācija saņemta no ražotāja
BS1
Brake callipers with Mercedes-Benz lettering
Bremžu suports ar Mercedes-Benz uzrakstu
CA1
Agility Control suspension
EJ9
COMAND Online
`);
    expect(withList.equipment.find((r) => r.code === "BS1")?.description).toBe(
      "Brake callipers with Mercedes-Benz lettering",
    );
    expect(withList.equipment.map((r) => r.description).join(" ")).not.toMatch(/Bremžu/i);
    expect(withList.equipment.find((r) => r.code === "CA1")?.description).toBe("Agility Control suspension");
    expect(withList.equipment.find((r) => r.code === "EJ9")?.description).toBe("COMAND Online");
  });

  it("valstu „Laikposms” bez notikuma virsraksta nepaliek par iekārtas kodu karti", () => {
    expect(extract.vehicleHistoryTimeline).toEqual([]);
  });

  it("Transportlīdzekļa ierakstu laikposms un datums+valsts virsraksts kļūst par notikumu", () => {
    const titled = extractCarverticalReport(`${CARVERTICAL_TEXT}
Transportlīdzekļa ierakstu laikposms
12.2016. Nezināma valsts Ražots Šī transportlīdzekļa ražošanas gads ir fiksēts.
04.2024. Latvija Reģistrēts citā valstī
02.2024. Čehija
Veikta tehniskā apskate
`);
    expect(titled.vehicleHistoryTimeline.some((r) => r.description === "Ražots")).toBe(true);
    expect(
      titled.vehicleHistoryTimeline.some(
        (r) => r.country === "Latvija" && /Reģistrēts/i.test(r.description),
      ),
    ).toBe(true);
    expect(
      titled.vehicleHistoryTimeline.some(
        (r) => r.date === "01.02.2024" && r.country === "Čehija" && /tehnisk/i.test(r.description),
      ),
    ).toBe(true);
    expect(titled.vehicleHistoryTimeline.some((r) => /LY8X|Havana/i.test(r.description))).toBe(false);
  });
});

describe("CarVertical bojājumi no servera pdf-parse teksta (FABLE 25.10)", () => {
  const CV_TEXT_UNKNOWN = [
    "Bojājumu ieraksti",
    "Bojājumi",
    '"Bojājumu" sadaļas skaidrojums',
    "Aptuvenā iepriekšgūto bojājumu vērtība",
    "Ja transportlīdzeklim ir fiksēti bojājumi, tad remontdarbu izmaksas ir aprēķinātas.",
    "12.2024.Somija",
    "Fiksētie bojājumi",
    "Bojātās detaļas",
    "Fiksēti bojājumi, taču nav atzīmētas bojātās detaļas",
    "Aptuvenā iepriekšgūto bojājumu vērtība",
    "Nezināms",
    "Augstākā cena28500 €",
    "Vidējā cena23145 €",
  ].join("\n");

  it("bojājumu ar „Nezināms” vērtību saglabā, tirgus cenu neņem kā summu, skaidrojumu neskaita", () => {
    expect(extractCarverticalReport(CV_TEXT_UNKNOWN).incidents).toEqual([
      { csngDate: "12.2024", lossAmount: "Dati nav pieejami", incidentNo: "Somija" },
    ]);
  });

  it("salīmētā etiķete „iepriekšgūto” ar summu (Škoda CV)", () => {
    const text = [
      "Bojājumu ieraksti",
      "03.2023.Latvija",
      "Fiksētie bojājumi",
      "Bojātās detaļas",
      "Ārpuse / Nav norādīts",
      "Aptuvenā iepriekšgūto bojājumu vērtība",
      "501 € – 750 €",
    ].join("\n");
    expect(extractCarverticalReport(text).incidents).toEqual([
      { csngDate: "03.2023", lossAmount: "501 - 750 €", incidentNo: "Latvija" },
    ]);
  });

  it("AI payload: bojājums bez summas ar valsti paliek, bez valsts - nē", () => {
    const extract = parseVendorPdfAgentPayload(
      JSON.stringify({
        vendor: "carvertical",
        mileage: [],
        incidents: [
          { date: "12.2024", amountRaw: "", currency: "", country: "Somija" },
          { date: "01.2020", amountRaw: "Nezināms", currency: "", country: "" },
        ],
        countryTimeline: [],
        vehicleInfo: {},
      }),
      "carvertical",
    );
    expect(extract.incidents).toEqual([
      { csngDate: "12.2024", lossAmount: "Dati nav pieejami", incidentNo: "Somija" },
    ]);
  });
});

describe("AI payload → extract", () => {
  it("pārrēķina summu no norādītās valūtas un normalizē datumus", () => {
    const extract = parseVendorPdfAgentPayload(
      JSON.stringify({
        vendor: "autodna",
        mileage: [{ date: "05.2021", odometer: "199 163 km", country: "Čehijas Republika" }],
        incidents: [{ date: "12.2022", amountRaw: "1 500 - 2 000", currency: "CZK", country: "" }],
        countryTimeline: [{ date: "10.2025", country: "Latvija" }],
        vehicleInfo: { color: "Havana Black Metallic (LY8X)", engineCode: "-" },
      }),
      "autodna",
    );
    expect(extract.mileage).toEqual([
      { date: "01.05.2021", odometer: "199163", country: "Čehija" },
    ]);
    expect(extract.incidents).toEqual([
      { csngDate: "12.2022", lossAmount: "60 - 80 €", incidentNo: "" },
    ]);
    expect(extract.countryTimeline).toEqual([{ date: "01.10.2025", country: "Latvija" }]);
    expect(extract.vehicleInfo).toEqual({ color: "Havana Black Metallic (LY8X)" });
  });

  it("AutoDNA specifikāciju tulko angliski", () => {
    const extract = parseVendorPdfAgentPayload(
      JSON.stringify({
        vendor: "autodna",
        mileage: [],
        incidents: [],
        countryTimeline: [],
        vehicleInfo: { color: "Melns", transmission: "Automātiskā ātrumkārba" },
      }),
      "autodna",
    );
    expect(extract.vehicleInfo).toEqual({
      color: "black",
      transmission: "automatic transmission",
    });
  });

  it("nederīgu JSON neapstrādā klusi", () => {
    expect(() => parseVendorPdfAgentPayload("nav json", "carvertical")).toThrow("ai_invalid_json");
  });
});

describe("merge + darbības", () => {
  it("AI rindas pievieno, bet deterministiskā summa vienam datumam paliek", () => {
    const local = emptyVendorReportExtract("autodna");
    local.mileage = [{ date: "13.10.2025", odometer: "254941", country: "Latvija" }];
    local.incidents = [{ csngDate: "01.06.2023", lossAmount: "20 400 - 20 800 €", incidentNo: "Čehija" }];

    const ai = emptyVendorReportExtract("autodna");
    ai.mileage = [
      { date: "13.10.2025", odometer: "254941", country: "" },
      { date: "07.10.2025", odometer: "254827", country: "Latvija" },
    ];
    ai.incidents = [{ csngDate: "01.06.2023", lossAmount: "20 000 €", incidentNo: "Čehija" }];

    const merged = mergeVendorReportExtracts(local, ai);
    expect(merged.mileage).toHaveLength(2);
    expect(merged.incidents).toEqual(local.incidents);
  });

  it("veido nobraukuma, negadījumu un dīlera darbības", () => {
    const extract = emptyVendorReportExtract("carvertical");
    extract.mileage = [{ date: "01.10.2025", odometer: "254827", country: "Latvija" }];
    extract.incidents = [{ csngDate: "01.02.2019", lossAmount: "8 501 - 9 000 €", incidentNo: "Vācija" }];
    extract.vehicleInfo = { color: "Havana Black Metallic (LY8X)" };
    extract.equipment = [{ code: "BS1", description: "Brake callipers with Mercedes-Benz lettering" }];

    const actions = buildVendorCopilotActions(extract, "carvertical");
    expect(actions.map((a) => a.type)).toEqual([
      "upsert_mileage",
      "upsert_incident",
      "set_dealer_vehicle_info",
    ]);
    const dealer = actions.find((a) => a.type === "set_dealer_vehicle_info");
    expect(dealer?.type === "set_dealer_vehicle_info" && dealer.equipment?.[0]?.code).toBe("BS1");
    expect(actions.every((a) => a.confidence === "high")).toBe(true);
  });

  it("veido laikposma darbību no vēsturiskās cenas ieraksta (autodna/carvertical)", () => {
    const extract = emptyVendorReportExtract("autodna");
    extract.vehicleHistoryTimeline = [
      {
        date: "24.10.2019",
        country: "Čehija",
        description: "Pārdošanai piedāvātas automašīnas (29 380 EUR)",
        odometer: "159383",
      },
    ];
    const actions = buildVendorCopilotActions(extract, "autodna");
    expect(actions).toEqual([
      {
        type: "upsert_vehicle_history_timeline_row",
        source: "autodna",
        date: "24.10.2019",
        description: "Pārdošanai piedāvātas automašīnas (29 380 EUR)",
        country: "Čehija",
        odometer: "159383",
        confidence: "high",
        note: "Laikposma fakts no AutoDNA atskaites",
      },
    ]);
  });

  it("apvienojot AI un deterministisko rezultātu, nedublē vienu un to pašu laikposma faktu", () => {
    const local = emptyVendorReportExtract("autodna");
    local.vehicleHistoryTimeline = [
      { date: "24.10.2019", country: "Čehija", description: "Pārdošanai piedāvātas automašīnas (29 380 EUR)" },
    ];
    const ai = emptyVendorReportExtract("autodna");
    ai.vehicleHistoryTimeline = [
      { date: "24.10.2019", country: "Čehija", description: "Pārdošanai piedāvātas automašīnas (29 380 EUR)" },
      { date: "01.06.2018", country: "Vācija", description: "Pārdošanai piedāvātas automašīnas (25 000 EUR)" },
    ];
    const merged = mergeVendorReportExtracts(local, ai);
    expect(merged.vehicleHistoryTimeline).toHaveLength(2);
  });
});

describe("laikposma fakta piemērošana (upsert_vehicle_history_timeline_row)", () => {
  it("pievieno rindu AutoDNA blokam un neblukdublē atkārtotu darbību", () => {
    const blocks = createDefaultSourceBlocks();
    const action = {
      type: "upsert_vehicle_history_timeline_row" as const,
      source: "autodna" as const,
      date: "24.10.2019",
      description: "Pārdošanai piedāvātas automašīnas (29 380 EUR)",
      country: "Čehija",
      odometer: "159383",
      confidence: "high" as const,
    };
    const first = applyCopilotActions(blocks, [action], { onlyAuto: false });
    expect(first.sourceBlocks.autodna.vehicleHistoryTimeline).toEqual([
      {
        date: "24.10.2019",
        country: "Čehija",
        description: "Pārdošanai piedāvātas automašīnas (29 380 EUR)",
        odometer: "159383",
        includeInPdf: false,
      },
    ]);
    const second = applyCopilotActions(first.sourceBlocks, [action], { onlyAuto: false });
    expect(second.sourceBlocks.autodna.vehicleHistoryTimeline).toHaveLength(1);
  });

  it("PDF-off sludinājuma rindu padod kā listingCountryHints, ne kā PDF laikposmu", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.autodna = coerceVendorAvotuBlock({
      serviceHistory: [],
      incidents: [],
      comments: "",
      vehicleHistoryTimeline: [
        {
          date: "15.03.2024",
          country: "Vācija",
          description: "Pārdošanai piedāvātas automašīnas",
          odometer: "148200",
          includeInPdf: false,
        },
      ],
    });
    const autodna = toPdfManualVendorBlocks(blocks).find((v) => v.title === SOURCE_BLOCK_LABELS.autodna);
    expect(autodna?.vehicleHistoryTimeline).toBeUndefined();
    expect(autodna?.listingCountryHints).toEqual([
      { date: "15.03.2024", country: "Vācija", odometer: "148200" },
    ]);
  });

  it("ielasītiem laikposma ierakstiem pēc noklusējuma nav PDF karodziņa, bet odometrs paliek", () => {
    const block = coerceVendorAvotuBlock({
      serviceHistory: [],
      incidents: [],
      comments: "",
      vehicleHistoryTimeline: [
        { date: "13.10.2025", country: "Latvija", description: "Veikta tehniskā apskate", odometer: "254941" },
      ],
    });
    expect(block.vehicleHistoryTimeline).toEqual([
      {
        date: "13.10.2025",
        country: "Latvija",
        description: "Veikta tehniskā apskate",
        odometer: "254941",
        includeInPdf: false,
      },
    ]);
    const blocks = createDefaultSourceBlocks();
    blocks.autodna = block;
    expect(
      toPdfManualVendorBlocks(blocks).find((v) => v.title === SOURCE_BLOCK_LABELS.autodna)?.vehicleHistoryTimeline,
    ).toBeUndefined();
    blocks.autodna = {
      ...block,
      vehicleHistoryTimeline: [{ ...block.vehicleHistoryTimeline![0]!, includeInPdf: true }],
    };
    expect(
      toPdfManualVendorBlocks(blocks).find((v) => v.title === SOURCE_BLOCK_LABELS.autodna)?.vehicleHistoryTimeline,
    ).toEqual([
      {
        date: "13.10.2025",
        country: "Latvija",
        description: "Veikta tehniskā apskate",
        odometer: "254941",
        includeInPdf: true,
      },
    ]);
  });

  it("iekļauj CITI AVOTI laikposma rindas ar PDF karodziņu un Avota nosaukumu", () => {
    const blocks = createDefaultSourceBlocks();
    const section = {
      ...emptyCitiAvotiSection(),
      label: "CarFax",
      vehicleHistoryTimeline: [
        {
          date: "13.10.2025",
          country: "Latvija",
          description: "Veikta tehniskā apskate",
          odometer: "254941",
          includeInPdf: false,
        },
        {
          date: "24.10.2019",
          country: "ASV",
          description: "Pirmā reģistrācija",
          includeInPdf: true,
        },
      ],
    };
    blocks.citi_avoti = { sections: [section] };
    const vendors = toPdfManualVendorBlocks(blocks);
    const citi = vendors.find((v) => v.title === citiAvotiSectionPdfTitle(section, 0, 1));
    expect(citi).toBeDefined();
    expect(citi?.title).toContain("CarFax");
    expect(citi?.listingCountryHints).toBeUndefined();
    expect(citi?.vehicleHistoryTimeline).toEqual([
      {
        date: "24.10.2019",
        country: "ASV",
        description: "Pirmā reģistrācija",
        includeInPdf: true,
      },
    ]);
    const events = buildVehicleLifecycleEvents({ manualVendorBlocks: citi ? [citi] : [] });
    const first = events.find((e) => e.kind === "first_registration");
    expect(first?.sources).toContain(citiAvotiSectionPdfTitle(section, 0, 1));
    expect(events.some((e) => e.date.includes("2025"))).toBe(false);
  });
});

describe("dīlera lauku piemērošana", () => {
  it("aizpilda tukšo un pārraksta tikai ar precīzāku kodu", () => {
    const blocks = createDefaultSourceBlocks();
    const first = applyCopilotActions(
      blocks,
      [
        {
          type: "set_dealer_vehicle_info",
          source: "auto_records",
          vehicleInfo: { color: "BROWN", engineCode: "CVUA" },
          confidence: "high",
        },
      ],
      { onlyAuto: false },
    );
    expect(first.sourceBlocks.auto_records.outvinReport?.vehicleInfo.color).toBe("BROWN");

    const second = applyCopilotActions(
      first.sourceBlocks,
      [
        {
          type: "set_dealer_vehicle_info",
          source: "auto_records",
          vehicleInfo: { color: "Havana Black Metallic (LY8X)", engineCode: "CVUB" },
          confidence: "high",
        },
      ],
      { onlyAuto: false },
    );
    const info = second.sourceBlocks.auto_records.outvinReport?.vehicleInfo;
    expect(info?.color).toBe("Havana Black Metallic (LY8X)");
    expect(info?.engineCode).toBe("CVUA");
  });

  it("CarVertical komplektāciju aizpilda, bet API sarakstu nepārraksta", () => {
    const blocks = createDefaultSourceBlocks();
    const filled = applyCopilotActions(
      blocks,
      [
        {
          type: "set_dealer_vehicle_info",
          source: "auto_records",
          vehicleInfo: {},
          equipment: [
            { code: "BS1", description: "Brake callipers with Mercedes-Benz lettering" },
            { code: "CA1", description: "Agility Control suspension" },
          ],
          confidence: "high",
        },
      ],
      { onlyAuto: false },
    );
    expect(filled.sourceBlocks.auto_records.outvinReport?.equipment.map((r) => r.code)).toEqual(["BS1", "CA1"]);

    const withApi = createDefaultSourceBlocks();
    withApi.auto_records.outvin = {
      ...emptyOutvinDataBundle("WDF447"),
      equipment: [{ code: "PR3L", description: "Panoramic roof" }],
    };
    withApi.auto_records.outvinReport = {
      ...emptyOutvinDealerReport(),
      equipment: [{ code: "PR3L", description: "Panoramic roof" }],
    };
    const skipped = applyCopilotActions(
      withApi,
      [
        {
          type: "set_dealer_vehicle_info",
          source: "auto_records",
          vehicleInfo: {},
          equipment: [{ code: "BS1", description: "Brake callipers with Mercedes-Benz lettering" }],
          confidence: "high",
        },
      ],
      { onlyAuto: false },
    );
    expect(skipped.sourceBlocks.auto_records.outvinReport?.equipment).toEqual([
      { code: "PR3L", description: "Panoramic roof" },
    ]);
  });

  it("AutoDNA nepārraksta API lauku un latviešu vērtību liek angliski", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.auto_records.outvin = {
      ...emptyOutvinDataBundle("WAUZZZ4G8GNZ00065"),
      vehicleInfo: {
        ...emptyOutvinVehicleInfo(),
        color: "Havana Black Metallic (LY8X)",
        transmission: "8-speed automatic (G1G)",
      },
    };
    blocks.auto_records.outvinReport = {
      ...emptyOutvinDealerReport(),
      vehicleInfo: {
        ...emptyOutvinVehicleInfo(),
        color: "black",
        transmission: "automatic",
      },
    };
    const next = applyCopilotActions(
      blocks,
      [
        {
          type: "set_dealer_vehicle_info",
          source: "auto_records",
          vehicleInfo: {
            color: "Melns",
            transmission: "Automātiskā ātrumkārba",
            engineCode: "CVUA",
          },
          confidence: "high",
        },
      ],
      { onlyAuto: false },
    );
    const info = next.sourceBlocks.auto_records.outvinReport?.vehicleInfo;
    expect(info?.color).toBe("Havana Black Metallic (LY8X)");
    expect(info?.transmission).toBe("8-speed automatic (G1G)");
    expect(info?.engineCode).toBe("CVUA");
  });

  it("latviešu AutoDNA krāsu ieraksta angliski, ja API lauks tukšs", () => {
    const blocks = createDefaultSourceBlocks();
    const next = applyCopilotActions(
      blocks,
      [
        {
          type: "set_dealer_vehicle_info",
          source: "auto_records",
          vehicleInfo: { color: "Melns" },
          confidence: "high",
        },
      ],
      { onlyAuto: false },
    );
    expect(next.sourceBlocks.auto_records.outvinReport?.vehicleInfo.color).toBe("black");
  });

  it("parsē AI `set_dealer_vehicle_info` darbību", () => {
    const parsed = parseCopilotAiPayload(
      JSON.stringify({
        reply: "ok",
        clarificationNeeded: "",
        actions: [
          {
            type: "set_dealer_vehicle_info",
            source: "auto_records",
            vehicleInfo: { interior: "Valcona leather (N5D)", color: "" },
            confidence: "high",
          },
        ],
      }),
    );
    expect(parsed.actions).toEqual([
      {
        type: "set_dealer_vehicle_info",
        source: "auto_records",
        vehicleInfo: { interior: "Valcona leather (N5D)" },
        confidence: "high",
      },
    ]);
  });
});

describe("valstu pierādījumi no jau aizpildītajiem avotiem", () => {
  it("savāc datumu + valsts pārus un aizpilda tukšo rindu", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.autodna.serviceHistory = [{ date: "13.10.2025", odometer: "254941", country: "Latvija" }];
    blocks.ltab.rows = [{ csngDate: "01.02.2019", lossAmount: "8 501 €", incidentNo: "Vācija" }];

    const timeline = collectWorkspaceCountryTimeline(blocks);
    expect(timeline).toEqual([
      { date: "13.10.2025", country: "Latvija" },
      { date: "01.02.2019", country: "Vācija" },
    ]);

    const extract = emptyVendorReportExtract("carvertical");
    extract.mileage = [{ date: "13.10.2025", odometer: "254941", country: "" }];
    const resolved = resolveExtractCountries(extract, timeline);
    expect(resolved.mileage[0]?.country).toBe("Latvija");
  });
});
