/**
 * 04.12 (Nils, Audi RS6 WUAZZZF21MN901013): valsts maiņa laika joslā tikai no reģistrācijas datiem;
 * car.info modeļa paziņojumi un angļu frāzes - nerāda / latviski.
 */
import { describe, expect, it } from "vitest";
import {
  emptyAutoRecordsBlock,
  emptyCsddFields,
  SOURCE_BLOCK_LABELS,
  type ClientManualVendorBlockPdf,
} from "@/lib/admin-source-blocks";
import {
  buildVehicleLifecycleEvents,
  lifecycleCountryTimelineEntries,
  type LifecycleInput,
} from "@/lib/vehicle-lifecycle-timeline";
import {
  CARINFO_MODEL_RISK_NOTICE_LV,
  carinfoEventIsModelNotice,
  cleanCarinfoEventText,
} from "@/lib/vin-sources/carinfo-event-text";
import { parseCarinfoHistoryEvents } from "@/lib/vin-sources/carinfo-parse";
import { translateClientReportLvTerms } from "@/lib/client-report-lv-terms-i18n";
import { buildPdfLifecycleTimelineHtml, type ClientReportPayload } from "@/lib/client-report-html";

type Row = { date: string; description: string; country?: string };

function registry(title: string, country: string, rows: Row[]): ClientManualVendorBlockPdf {
  return {
    title,
    mileageRows: [],
    incidentRows: [],
    comments: "",
    vehicleHistoryTimeline: rows.map((r) => ({
      date: r.date,
      country: r.country ?? country,
      description: r.description,
      includeInPdf: true,
    })),
  };
}

function nlService(date: string, odometer: string) {
  return {
    service: { date, odometer, country: "Nīderlande" },
    work: { date, odometer, location: "Vallei Auto Groep, Galileistraat 27, 3902 HR Veenendaal", works: "Apkope" },
  };
}

function dealer(rows: ReturnType<typeof nlService>[]): LifecycleInput["autoRecordsBlock"] {
  return {
    ...emptyAutoRecordsBlock(),
    serviceHistory: rows.map((r) => r.service),
    serviceWorks: rows.map((r) => r.work),
  };
}

const imports = (input: LifecycleInput) =>
  buildVehicleLifecycleEvents(input)
    .filter((e) => e.kind === "import")
    .map((e) => e.title);

describe("valsts maiņa tikai no reģistrācijas datiem", () => {
  it("SE reģistrs + viens serviss Nīderlandē -> nav valsts maiņas (servisa rinda ar NL karogu paliek)", () => {
    const input: LifecycleInput = {
      autoRecordsBlock: dealer([nlService("08.02.2022", "35789")]),
      manualVendorBlocks: [
        registry(SOURCE_BLOCK_LABELS.carinfo, "Zviedrija", [
          { date: "06.10.2020", description: "Pirmā reģistrācija" },
          { date: "30.03.2023", description: "Tehniskā apskate, izieta" },
        ]),
      ],
    };
    expect(imports(input)).toEqual([]);
    const events = buildVehicleLifecycleEvents(input);
    const service = events.find((e) => e.kind === "service");
    expect(service?.country).toBe("Nīderlande");
    expect(service?.city).toBe("Veenendaal");
    // Admin laika josla / valstu posmi - tā pati ķēde: tikai Zviedrija.
    expect([...new Set(lifecycleCountryTimelineEntries(events).map((p) => p.country))]).toEqual(["Zviedrija"]);
  });

  it("ilgstoši servisi Nīderlandē starp diviem SE reģistra ierakstiem (bez eksporta) - arī nav maiņas", () => {
    const input: LifecycleInput = {
      autoRecordsBlock: dealer([nlService("08.02.2021", "20000"), nlService("13.02.2022", "40000"), nlService("21.02.2023", "60000")]),
      manualVendorBlocks: [
        registry(SOURCE_BLOCK_LABELS.carinfo, "Zviedrija", [
          { date: "06.10.2020", description: "Pirmā reģistrācija" },
          { date: "30.03.2024", description: "Tehniskā apskate, izieta" },
        ]),
      ],
    };
    expect(imports(input)).toEqual([]);
  });

  it("reāls imports (NL reģistra pirmā reģistrācija Nīderlandē) -> Zviedrija → Nīderlande", () => {
    const input: LifecycleInput = {
      autoRecordsBlock: dealer([nlService("08.02.2022", "35789"), nlService("13.02.2023", "67409")]),
      manualVendorBlocks: [
        registry(SOURCE_BLOCK_LABELS.carinfo, "Zviedrija", [{ date: "06.10.2020", description: "Pirmā reģistrācija" }]),
        registry(SOURCE_BLOCK_LABELS.finnik, "Nīderlande", [{ date: "06.02.2021", description: "Pirmā reģistrācija Nīderlandē" }]),
      ],
    };
    expect(imports(input)).toEqual(["Zviedrija → Nīderlande"]);
  });

  it("izņēmums: bez reģistra pretrunas ilgstoši (≥ 6 mēn., vairāki) ieraksti citā valstī ir reāls posms", () => {
    const input: LifecycleInput = {
      autoRecordsBlock: dealer([nlService("08.02.2021", "20000"), nlService("13.02.2022", "40000"), nlService("21.02.2023", "60000")]),
      manualVendorBlocks: [
        registry(SOURCE_BLOCK_LABELS.carinfo, "Zviedrija", [{ date: "06.10.2020", description: "Pirmā reģistrācija" }]),
      ],
    };
    expect(imports(input)).toEqual(["Zviedrija → Nīderlande"]);
  });

  it("sākuma virkne: viens serviss Polijā pirms pirmā reģistra ieraksta -> «Polija → Vācija», ne «Nav zināma»", () => {
    const input: LifecycleInput = {
      manualVendorBlocks: [
        {
          title: SOURCE_BLOCK_LABELS.autodna,
          mileageRows: [{ date: "01.03.2017", odometer: "15000", country: "Polija" }],
          incidentRows: [],
          comments: "",
        },
        registry(SOURCE_BLOCK_LABELS.finnik, "Vācija", [{ date: "01.07.2020", description: "Tehniskā apskate" }]),
      ],
    };
    expect(imports(input)).toEqual(["Polija → Vācija"]);
  });

  it("bez sākuma valsts pierādījuma pārejas nav vispār - nekad «Nav zināma →»", () => {
    const csdd = emptyCsddFields();
    csdd.firstRegistration = "20.08.2004";
    const events = buildVehicleLifecycleEvents({
      csddForm: csdd,
      manualVendorBlocks: [
        registry(SOURCE_BLOCK_LABELS.finnik, "Nīderlande", [
          { date: "13.11.2015", description: "Tehniskā apskate" },
          { date: "13.11.2016", description: "Tehniskā apskate" },
        ]),
      ],
    });
    expect(events.filter((e) => e.kind === "import")).toEqual([]);
    expect(events.some((e) => /nav zināma/i.test(`${e.title} ${e.detail}`))).toBe(false);
  });

  it("CSDD iepriekšējā valsts ir reģistra pierādījums: Vācija → Latvija bez ārvalstu rādījumiem", () => {
    const csdd = emptyCsddFields();
    csdd.previousRegistrationCountry = "Vācija";
    csdd.ownerRegistrationEvents = [{ date: "03.02.2021", label: "Reģistrēts uz jaunu īpašnieku" }];
    expect(imports({ csddForm: csdd })).toEqual(["Vācija → Latvija"]);
  });

  it("tās pašas dienas «noņemts no uzskaites Zviedrijā» pēc NL īpašnieka nerada SE → NL → SE", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [
        registry(SOURCE_BLOCK_LABELS.carinfo, "Zviedrija", [
          { date: "07.10.2020", description: "Pirmā reģistrācija" },
          { date: "07.01.2021", description: "Transportlīdzekļa noņemšana no uzskaites" },
        ]),
        registry(SOURCE_BLOCK_LABELS.finnik, "Nīderlande", [{ date: "07.01.2021", description: "Pirmā reģistrācija Nīderlandē" }]),
      ],
    });
    expect(events.filter((e) => e.kind === "import").map((e) => e.title)).toEqual(["Zviedrija → Nīderlande"]);
    expect(events.some((e) => e.title === "Vienas dienas valsts maiņa apvienota")).toBe(false);
  });
});

describe("car.info reģistra ieraksti klientam", () => {
  it("modeļa paziņojums «Model added to EU:s risk database» laika joslā nav un neveido NL → SE", () => {
    const input: LifecycleInput = {
      autoRecordsBlock: dealer([nlService("08.02.2022", "35789"), nlService("13.02.2023", "67409")]),
      manualVendorBlocks: [
        registry(SOURCE_BLOCK_LABELS.carinfo, "Zviedrija", [
          { date: "06.10.2020", description: "Pirmā reģistrācija" },
          { date: "30.03.2022", description: 'Reģistra ieraksts (car.info: "Model added to EU:s risk database, Read more")' },
        ]),
        registry(SOURCE_BLOCK_LABELS.finnik, "Nīderlande", [{ date: "06.02.2021", description: "Pirmā reģistrācija Nīderlandē" }]),
      ],
    };
    const events = buildVehicleLifecycleEvents(input);
    expect(events.some((e) => /risk database|bīstamo produktu/i.test(`${e.title} ${e.detail} ${e.body ?? ""}`))).toBe(false);
    expect(imports(input)).toEqual(["Zviedrija → Nīderlande"]);
  });

  it("neatpazīts car.info ieraksts: īss virsraksts «Reģistra ieraksts», oriģināls zem tā bez artefaktiem", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [
        registry(SOURCE_BLOCK_LABELS.carinfo, "Zviedrija", [
          { date: "01.04.2023", description: 'Reģistra ieraksts (car.info: "Something new happened, Read more")' },
        ]),
      ],
    });
    const e = events.find((x) => x.date === "01.04.2023")!;
    expect(e.title).toBe("Reģistra ieraksts");
    expect(e.body).toBe("Something new happened");
  });

  it("tīrītājs: modelis, apskate citā valstī, pieņemta īpašnieka maiņa, apdrošināšana, artefakti", () => {
    expect(carinfoEventIsModelNotice('Reģistra ieraksts (car.info: "Model added to EU:s risk database, Read more")')).toBe(true);
    expect(cleanCarinfoEventText('Reģistra ieraksts (car.info: "Model added to EU:s risk database, Read more")')).toBe(
      CARINFO_MODEL_RISK_NOTICE_LV,
    );
    expect(cleanCarinfoEventText('Reģistra ieraksts (car.info: "Inspected, in Lithuania, 123 456 km")')).toBe(
      "Tehniskā apskate, Lietuva, 123 456 km",
    );
    expect(cleanCarinfoEventText('Reģistra ieraksts (car.info: "Assumed change of ownership")')).toBe("Iespējama īpašnieka maiņa");
    expect(cleanCarinfoEventText('Reģistra ieraksts (car.info: "Show classified")')).toBe("Reģistra ieraksts");
    expect(cleanCarinfoEventText("Insured, TOPDANMARK A/S")).toBe("Apdrošināšana sākta: TOPDANMARK A/S");
    expect(cleanCarinfoEventText("Insurance ended, Alm. Brand")).toBe("Apdrošināšana beigusies: Alm. Brand");
    expect(cleanCarinfoEventText("Īpašnieka maiņa: To an individual in Netherlands")).toBe("Īpašnieka maiņa (privātpersonai Nīderlandē)");
    expect(cleanCarinfoEventText("Īpašnieka maiņa: To a company in Täby")).toBe("Īpašnieka maiņa (uzņēmumam, Täby)");
    expect(cleanCarinfoEventText("Īpašnieka maiņa: To an individual in Gävle municipality")).toBe("Īpašnieka maiņa (privātpersonai, Gävle)");
    // Uzņēmuma nosaukums paliek (personu vārdu filtrs PDF to noņem atsevišķi).
    expect(cleanCarinfoEventText("Īpašnieka maiņa: Bilia Personbilar")).toBe("Īpašnieka maiņa: Bilia Personbilar");
    expect(cleanCarinfoEventText("Eksportēts (Zviedrija)")).toBe("Eksportēts (Zviedrija)");
  });

  it("parseris jaunām lapām uzreiz dod latvisku tekstu", () => {
    const text = [
      "Vehicle history",
      "2022-03-30",
      "Model added to EU:s risk database",
      "Read more",
      "2021-01-07",
      "Change of owner",
      "To an individual in Netherlands",
      "Similar cars",
    ].join("\n");
    const rows = parseCarinfoHistoryEvents(text, "Zviedrija");
    expect(rows.map((r) => r.event)).toEqual([CARINFO_MODEL_RISK_NOTICE_LV, "Īpašnieka maiņa (privātpersonai Nīderlandē)"]);
  });

  it("4 valodas: LV teksts un EN/RU/DE tulkojums", () => {
    expect(translateClientReportLvTerms(CARINFO_MODEL_RISK_NOTICE_LV, "en")).toBe("Model added to the EU dangerous products database");
    expect(translateClientReportLvTerms(CARINFO_MODEL_RISK_NOTICE_LV, "ru")).toBe("Модель внесена в базу данных опасных продуктов ЕС");
    expect(translateClientReportLvTerms(CARINFO_MODEL_RISK_NOTICE_LV, "de")).toBe(
      "Modell in die EU-Datenbank für gefährliche Produkte aufgenommen",
    );
    expect(translateClientReportLvTerms("Reģistra ieraksts", "en")).toBe("Registry record");
    expect(translateClientReportLvTerms("Iespējama īpašnieka maiņa", "de")).toBe("Möglicher Halterwechsel");
  });

  it("PDF laika joslā nav angļu teksta, pēdiņu artefaktu un valsts ping-ponga", () => {
    const html = buildPdfLifecycleTimelineHtml({
      autoRecordsBlock: dealer([nlService("08.02.2022", "35789"), nlService("13.02.2023", "67409")]),
      manualVendorBlocks: [
        registry(SOURCE_BLOCK_LABELS.carinfo, "Zviedrija", [
          { date: "06.10.2020", description: "Pirmā reģistrācija" },
          { date: "06.07.2021", description: 'Reģistra ieraksts (car.info: "Model added to EU:s risk database, Read more")' },
          { date: "30.03.2022", description: 'Reģistra ieraksts (car.info: "Model added to EU:s risk database, Read more")' },
        ]),
        registry(SOURCE_BLOCK_LABELS.finnik, "Nīderlande", [{ date: "06.02.2021", description: "Pirmā reģistrācija Nīderlandē" }]),
      ],
    } as unknown as ClientReportPayload);
    expect(html).not.toMatch(/Read more|risk database|car\.info|&quot;/i);
    expect((html.match(/pdf-life-item--import/g) ?? []).length).toBe(1);
  });
});
