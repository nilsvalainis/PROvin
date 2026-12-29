import { describe, expect, it } from "vitest";
import { applyCopilotActions } from "@/lib/admin-copilot-apply";
import { parseCopilotAiPayload } from "@/lib/admin-copilot-parse";
import { createDefaultSourceBlocks, mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import {
  autoRecordsServiceWorkRowsToPlainText,
  formatServiceWorkOdometer,
  mergeAutoRecordsServiceWorkRow,
  mergeAutoRecordsServiceWorkRows,
  normalizeAutoRecordsServiceWorkRows,
  parseAutoRecordsServiceWorkLines,
  parseDealerNarrativeServiceWorks,
} from "@/lib/auto-records-service-works";
import { looksLikeNarrativeServiceWorkLine } from "@/lib/service-works-lines";

describe("servisa darbu rindas", () => {
  it("normalizē datumu, odometru, vietu un darbus", () => {
    const rows = normalizeAutoRecordsServiceWorkRows([
      {
        date: "12.2023",
        odometer: "47 521 km",
        location: "  Niederlassung Bonn BMW AG,  Bonn ",
        works: "  Regulārā apkope:  eļļas maiņa ",
      },
      { date: "", odometer: "", location: "", works: "" },
    ]);
    expect(rows).toEqual([
      {
        date: "01.12.2023",
        odometer: "47521",
        location: "Niederlassung Bonn BMW AG, Bonn",
        works: "Regulārā apkope: Eļļas maiņa",
      },
    ]);
  });

  it("vietas kolonā pacel pirmo burtu", () => {
    const rows = normalizeAutoRecordsServiceWorkRows([
      {
        date: "27.01.2012",
        odometer: "60755",
        location: "d.velop AG - Office Space, Sutthauser Straße 287, 49080 Osnabrück, Germany",
        works: "Rubber valve (36121116326)., GEWICHTE (FT99990111).",
      },
    ]);
    expect(rows[0]?.location).toBe(
      "D.velop AG - Office Space, Sutthauser Straße 287, 49080 Osnabrück, Germany",
    );
    expect(rows[0]?.works).toBe("Rubber valve (36121116326)\nGEWICHTE (FT99990111)");
  });

  it("tukšai vērtībai atgriež vienu tukšu ievades rindu", () => {
    expect(normalizeAutoRecordsServiceWorkRows(undefined)).toEqual([
      { date: "", odometer: "", location: "", works: "" },
    ]);
  });

  it("kārto jaunāko augšā un aizpilda tukšo slotu", () => {
    let rows = [{ date: "", odometer: "", location: "", works: "" }];
    rows = mergeAutoRecordsServiceWorkRow(rows, {
      date: "01.06.2023",
      odometer: "26276",
      location: "",
      works: "Eļļas maiņa",
    });
    rows = mergeAutoRecordsServiceWorkRow(rows, {
      date: "12.2023",
      odometer: "47 521",
      location: "BMW Bonn",
      works: "Bremžu šķidruma maiņa",
    });
    expect(rows.map((r) => r.date)).toEqual(["01.12.2023", "01.06.2023"]);
    expect(rows[0]!.location).toBe("BMW Bonn");
  });

  it("apvieno vienāda nobraukuma vizītes un atsijā pārklājošos darbus", () => {
    const rows = normalizeAutoRecordsServiceWorkRows([
      {
        date: "05.02.2025",
        odometer: "199228",
        location: "Zenter Autohaus Bernau GmbH",
        works: [
          "Ātrumkārbas eļļa",
          "Daļiņu filtrs",
          "Sveces",
          "Gaisa filtra elements",
        ].join("\n"),
      },
      {
        date: "01.02.2025",
        odometer: "199228",
        location: "",
        works: [
          "Regulārā apkope/Eļļas maiņa",
          "Apkope ar eļļas maiņu",
          "Degvielas filtra maiņa",
          "Gaisa filtra elements",
        ].join("\n"),
      },
      {
        date: "07.08.2023",
        odometer: "30680",
        location: "Maximillianallee 25",
        works: "Apkope ar eļļas maiņu",
      },
      {
        date: "01.08.2023",
        odometer: "30680",
        location: "",
        works: "Regulārā apkope/Eļļas maiņa",
      },
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      date: "05.02.2025",
      odometer: "199228",
      location: "Zenter Autohaus Bernau GmbH",
    });
    expect(rows[0]!.works.split("\n")).toEqual(
      expect.arrayContaining([
        "Apkope ar eļļas maiņu",
        "Ātrumkārbas eļļa",
        "Daļiņu filtrs",
        "Sveces",
        "Gaisa filtra elements",
        "Degvielas filtra maiņa",
      ]),
    );
    expect(rows[0]!.works.split("\n").filter((w) => /eļļas maiņ|regul[āa]r/i.test(w))).toHaveLength(1);
    expect(rows[1]).toEqual({
      date: "07.08.2023",
      odometer: "30680",
      location: "Maximillianallee 25",
      works: "Apkope ar eļļas maiņu",
    });
  });

  it("vienā rindā AutoDNA rindkopu izmet, ja blakus ir API saraksts", () => {
    const narrative =
      "Eļļas un eļļas filtra maiņa. Dzesēšanas šķidruma maiņa. Bremžu šķidruma maiņa. Bremžu šķidruma maiņa. Aizmugurējo bremžu maiņa. Zobsiksnas maiņa. Papildierīču piedziņas siksnas maiņa. Elektroniskā transportlīdzekļa veselības pārbaude (eVHCE). 1820000 Km / 84 mēnešu apkope. Salona filtra maiņa. AdBlue papildiņāšana.";
    const rows = normalizeAutoRecordsServiceWorkRows([
      {
        date: "16.08.2023",
        odometer: "179144",
        location: "British Motor Group Land Rover København A/S",
        works: [
          narrative,
          "Eļļas filtru maiņa",
          "Bremžu šķidruma maiņa",
          "Dzinēja dzesēšanas šķidruma maiņa",
          "Elastīgo bremžu šļūteņu nomaiņa",
          "Aizmugurējo bremžu nomaiņa",
          "AdBlue papildiņāšana",
          "Renewal of ancillary drive belt",
        ].join("\n"),
      },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.works).not.toMatch(/eļļas un eļļas filtra maiņa|1820000|eVHCE|ancillary drive belt/i);
    expect(rows[0]!.works.split("\n")).toEqual(
      expect.arrayContaining([
        "Eļļas filtru maiņa",
        "Bremžu šķidruma maiņa",
        "Dzinēja dzesēšanas šķidruma maiņa",
        "Aizmugurējo bremžu nomaiņa",
      ]),
    );
  });

  it("īsās AutoDNA rindkopas visās vizītēs zaudē pret API sarakstu", () => {
    const rows = normalizeAutoRecordsServiceWorkRows([
      {
        date: "26.10.2021",
        odometer: "122090",
        location: "British Motor Group",
        works: [
          "Eļļas un eļļas filtra maiņa. Elektroniskā transportlīdzekļa veselības pārbaude (eVHCE). 1200000 km / 60 mēnešu apkope. Salona filtra maiņa.",
          "Eļļas un eļļas filtra maiņa",
        ].join("\n"),
      },
      {
        date: "24.10.2019",
        odometer: "97576",
        location: "British Motor Group",
        works: [
          "Gaisa filtra maiņa. Bremžu šķidruma maiņa. 760000 km / 36 mēnešu apkope. Salona filtra maiņa.",
          "Gaisa filtra maiņa",
          "Bremžu šķidruma maiņa",
        ].join("\n"),
      },
      {
        date: "12.12.2017",
        odometer: "60364",
        location: "British Motor Group",
        works: [
          "Eļļas un eļļas filtra maiņa. 200000 km / 12 mēnešu apkope. Salona filtra maiņa.",
          "Eļļas un eļļas filtra maiņa",
          "Eļļas filtru maiņa",
        ].join("\n"),
      },
    ]);
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row.works).not.toMatch(/mēnešu apkope|eVHCE|200000 km|760000|1200000/i);
      expect(row.works.split("\n").every((line) => !line.includes(". "))).toBe(true);
    }
    expect(rows[1]!.works.split("\n")).toEqual(
      expect.arrayContaining(["Gaisa filtra maiņa", "Bremžu šķidruma maiņa"]),
    );
  });

  it("visā servisa vēsturē API saraksts uzvar īso AutoDNA rindkopu", () => {
    const rows = normalizeAutoRecordsServiceWorkRows([
      {
        date: "16.08.2023",
        odometer: "179148",
        location: "British Motor Group Land Rover København A/S",
        works: [
          "Eļļas un eļļas filtra maiņa. Dzesēšanas šķidruma maiņa. Bremžu šķidruma maiņa. Aizmugurējo bremžu maiņa. Zobsiksnas maiņa. Papildierīču piedziņas siksnas maiņa. Elektroniskā transportlīdzekļa veselības pārbaude (eVHCE). 1820000 Km / 84 mēnešu apkope. Salona filtra maiņa. AdBlue papildiņāšana.",
          "Eļļas filtru maiņa",
          "Bremžu šķidruma maiņa",
          "Dzinēja dzesēšanas šķidruma maiņa",
          "Aizmugurējo bremžu nomaiņa",
          "AdBlue papildiņāšana",
          "Renewal of ancillary drive belt",
        ].join("\n"),
      },
      {
        date: "29.09.2022",
        odometer: "140380",
        location: "British Motor Group",
        works: ["Eļļas un eļļas filtra maiņa", "Salona gaisa filtra maiņa", "Drenāža gaisa filtra maiņa"].join("\n"),
      },
      {
        date: "26.10.2021",
        odometer: "122090",
        location: "British Motor Group",
        works: [
          "Eļļas un eļļas filtra maiņa. Elektroniskā transportlīdzekļa veselības pārbaude (eVHCE). 1200000 km / 60 mēnešu apkope. Salona filtra maiņa.",
          "Eļļas un eļļas filtra maiņa",
          "Salona filtra maiņa",
        ].join("\n"),
      },
      {
        date: "24.11.2020",
        odometer: "93236",
        location: "British Motor Group",
        works: [
          "Eļļas un eļļas filtra maiņa",
          "Salona gaisa filtra maiņa",
          "Drenāža gaisa filtra maiņa",
          "Gaisa kondicionēšanas apkope",
        ].join("\n"),
      },
      {
        date: "24.10.2019",
        odometer: "97576",
        location: "British Motor Group",
        works: [
          "Gaisa filtra maiņa. Bremžu šķidruma maiņa. 760000 km / 36 mēnešu apkope. Salona filtra maiņa.",
          "Gaisa filtra maiņa",
          "Bremžu šķidruma maiņa",
        ].join("\n"),
      },
      {
        date: "04.12.2018",
        odometer: "74050",
        location: "British Motor Group",
        works: [
          "Eļļas un eļļas filtra maiņa. 520000 km / 24 mēnešu apkope. Degvielas filtra maiņa.",
          "Eļļas un eļļas filtra maiņa",
          "Salona gaisa filtra maiņa",
          "Drenāža gaisa filtra maiņa",
        ].join("\n"),
      },
      {
        date: "12.12.2017",
        odometer: "60364",
        location: "British Motor Group",
        works: [
          "Eļļas un eļļas filtra maiņa. 200000 km / 12 mēnešu apkope. Salona filtra maiņa.",
          "Eļļas un eļļas filtra maiņa",
          "Eļļas filtru maiņa",
        ].join("\n"),
      },
      {
        date: "19.12.2016",
        odometer: "17",
        location: "Terminalen Aarhus Nord",
        works: ["Pirmā pārdošana / pārbaude", "Pirmā piegādes sagatavošana"].join("\n"),
      },
    ]);
    expect(rows).toHaveLength(8);
    for (const row of rows) {
      expect(row.works).not.toMatch(/mēnešu apkope|eVHCE|1820000|1200000|760000|520000|200000 km|ancillary drive belt/i);
      expect(row.works.split("\n").every((line) => !looksLikeNarrativeServiceWorkLine(line))).toBe(true);
    }
    expect(rows[2]!.works.split("\n")).toEqual(
      expect.arrayContaining(["Eļļas un eļļas filtra maiņa", "Salona filtra maiņa"]),
    );
    expect(rows[4]!.works.split("\n")).toEqual(
      expect.arrayContaining(["Gaisa filtra maiņa", "Bremžu šķidruma maiņa"]),
    );
  });

  it("vienādā km API saraksts aizstāj AutoDNA rindkopu", () => {
    const rows = normalizeAutoRecordsServiceWorkRows([
      {
        date: "01.02.2025",
        odometer: "199228",
        location: "",
        works:
          "The vehicle underwent scheduled maintenance including oil and filter change. Brake fluid was flushed and the cabin filter was replaced. Additional inspection of the chassis was performed.",
      },
      {
        date: "05.02.2025",
        odometer: "199228",
        location: "Zenter Autohaus Bernau GmbH",
        works: ["Eļļas maiņa", "Gaisa filtra elements", "Bremžu šķidrums"].join("\n"),
      },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      date: "05.02.2025",
      odometer: "199228",
      location: "Zenter Autohaus Bernau GmbH",
    });
    expect(rows[0]!.works.split("\n")).toEqual(["Eļļas maiņa", "Gaisa filtra elements", "Bremžu šķidrums"]);
    expect(rows[0]!.works).not.toMatch(/underwent scheduled|chassis was performed/i);
  });

  it("Copilot rindkopa neaizstāj jau ielasīto API sarakstu", () => {
    const rows = mergeAutoRecordsServiceWorkRow(
      [
        {
          date: "05.02.2025",
          odometer: "199228",
          location: "Zenter Autohaus Bernau GmbH",
          works: "Eļļas maiņa\nGaisa filtra elements",
        },
      ],
      {
        date: "05.02.2025",
        odometer: "199228",
        location: "",
        works:
          "The vehicle underwent scheduled maintenance including oil and filter change. Brake fluid was flushed and the cabin filter was replaced.",
      },
    );
    expect(rows[0]!.works.split("\n")).toEqual(["Eļļas maiņa", "Gaisa filtra elements"]);
    expect(rows[0]!.works).not.toMatch(/underwent scheduled/i);
  });

  it("27.12: vienā ielādē divi notikumi ar vienu datumu + km + vietu - otrā notikuma darbi netiek izmesti", () => {
    const visit = { date: "29.11.2019", odometer: "120 345", location: "Autohaus Musterstadt" };
    const rows = mergeAutoRecordsServiceWorkRows(
      [],
      [
        { ...visit, works: "Eļļas maiņa\nEļļas filtrs" },
        { ...visit, works: "Servisa piezīme: pārbaudīts akumulators" },
      ],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.works).toMatch(/Eļļas maiņa/);
    expect(rows[0]!.works).toMatch(/Servisa piezīme: pārbaudīts akumulators/);
  });

  it("atkārtota ielāde neaiztiek operatora labotu rindu un nepievieno jau esošu vizīti otrreiz", () => {
    const visit = { date: "29.11.2019", odometer: "120 345", location: "Autohaus Musterstadt" };
    const edited = [{ ...visit, works: "Operatora teksts" }];
    const rows = mergeAutoRecordsServiceWorkRows(edited, [
      { ...visit, works: "Eļļas maiņa" },
      { ...visit, works: "Servisa piezīme" },
      { date: "02.03.2021", odometer: "150 000", location: "", works: "Bremžu šķidrums" },
    ]);
    expect(rows.find((r) => r.date === "29.11.2019")?.works).toBe("Operatora teksts");
    expect(rows.map((r) => r.date)).toEqual(["02.03.2021", "29.11.2019"]);
  });

  it("ingestā vienāds nobraukums ar citu datumu paliek vienā rindā", () => {
    let rows = mergeAutoRecordsServiceWorkRow([], {
      date: "05.02.2025",
      odometer: "199228",
      location: "Zenter Autohaus Bernau GmbH",
      works: "Sveces",
    });
    rows = mergeAutoRecordsServiceWorkRow(rows, {
      date: "01.02.2025",
      odometer: "199228",
      location: "",
      works: "Apkope ar eļļas maiņu",
    });
    expect(rows).toEqual([
      {
        date: "05.02.2025",
        odometer: "199228",
        location: "Zenter Autohaus Bernau GmbH",
        works: "Apkope ar eļļas maiņu\nSveces",
      },
    ]);
  });

  it("neaizvieto operatora labotu rindu ar to pašu datumu un odometru", () => {
    const rows = mergeAutoRecordsServiceWorkRow(
      [{ date: "01.12.2023", odometer: "47521", location: "Operatora vieta", works: "Operatora teksts" }],
      {
        date: "01.12.2023",
        odometer: "47521",
        location: "BMW Bonn",
        works: "Regulārā apkope: eļļas maiņa",
      },
    );
    expect(rows).toEqual([
      { date: "01.12.2023", odometer: "47521", location: "Operatora vieta", works: "Operatora teksts" },
    ]);
  });

  it("tukšu vietas kolonnu papildina no jaunās apstrādes", () => {
    const rows = mergeAutoRecordsServiceWorkRow(
      [{ date: "01.12.2023", odometer: "47521", location: "", works: "Operatora teksts" }],
      { date: "01.12.2023", odometer: "47521", location: "BMW Bonn", works: "Eļļas maiņa" },
    );
    expect(rows).toEqual([
      { date: "01.12.2023", odometer: "47521", location: "BMW Bonn", works: "Operatora teksts" },
    ]);
  });

  it("izceļ dīlera punktu no darbu teksta pirms kolona", () => {
    expect(
      normalizeAutoRecordsServiceWorkRows([
        {
          date: "05.09.2019",
          odometer: "198833",
          location: "",
          works: "B&K Deutschland GmbH, Osnabrück: detalizēts darbu saraksts atskaitē nav pieejams",
        },
        {
          date: "12.04.2012",
          odometer: "80000",
          location: "",
          works:
            "BMW Mobiler Service Einsatzleitzentrale, München: detalizēts darbu saraksts atskaitē nav pieejams",
        },
        {
          date: "01.01.2010",
          odometer: "1000",
          location: "",
          works: "Dīlera ID: 00863 - 3: detalizēts darbu saraksts atskaitē nav pieejams",
        },
        {
          date: "23.10.2014",
          odometer: "120475",
          location: "",
          works: "B&K Deutschland GmbH, Osnabrück: Update DVD Road Map Europe Professional",
        },
        {
          date: "01.12.2023",
          odometer: "47521",
          location: "",
          works: "Regulārā apkope: eļļas maiņa",
        },
      ]),
    ).toEqual([
      {
        date: "01.12.2023",
        odometer: "47521",
        location: "",
        works: "Regulārā apkope: Eļļas maiņa",
      },
      {
        date: "05.09.2019",
        odometer: "198833",
        location: "B&K Deutschland GmbH, Osnabrück",
        works: "Detalizēts darbu saraksts atskaitē nav pieejams",
      },
      {
        date: "23.10.2014",
        odometer: "120475",
        location: "B&K Deutschland GmbH, Osnabrück",
        works: "Update DVD Road Map Europe Professional",
      },
      {
        date: "12.04.2012",
        odometer: "80000",
        location: "BMW Mobiler Service Einsatzleitzentrale, München",
        works: "Detalizēts darbu saraksts atskaitē nav pieejams",
      },
      {
        date: "01.01.2010",
        odometer: "1000",
        location: "Dīlera ID: 00863 - 3",
        works: "Detalizēts darbu saraksts atskaitē nav pieejams",
      },
    ]);
  });

  it("pārnes teksta rindas uz tabulu, atdalot vietu", () => {
    const rows = parseAutoRecordsServiceWorkLines(
      [
        "01.12.2023 | 47 521 km | Regulārā apkope: eļļas maiņa | Vieta: BMW Bonn",
        "06.2023 | 26 276 km | Eļļas maiņa",
        "Nav servisa rinda",
      ].join("\n"),
    );
    expect(rows).toEqual([
      {
        date: "01.12.2023",
        odometer: "47521",
        location: "BMW Bonn",
        works: "Regulārā apkope: Eļļas maiņa",
      },
      { date: "01.06.2023", odometer: "26276", location: "", works: "Eļļas maiņa" },
    ]);
  });

  it("dīlera narratīva ielīmē saglabā veiktos darbus", () => {
    const rows = parseDealerNarrativeServiceWorks(
      [
        "02.2026. (278 484 km | Vācija): Veikta regulārā apkope, eļļas maiņa;",
        "08.2025. (265 100 km | Vācija): Bremžu disku maiņa",
        "Nav rinda",
      ].join("\n"),
    );
    expect(rows).toEqual([
      {
        date: "01.02.2026",
        odometer: "278484",
        location: "",
        works: "Eļļas maiņa\nVeikta regulārā apkope",
      },
      { date: "01.08.2025", odometer: "265100", location: "", works: "Bremžu disku maiņa" },
    ]);
  });

  it("formatē odometru ar tūkstošu atstarpi", () => {
    expect(formatServiceWorkOdometer("47521")).toBe("47 521 km");
    expect(formatServiceWorkOdometer("")).toBe("");
  });

  it("saglabājas caur mergeSourceBlocksWithDefaults", () => {
    const merged = mergeSourceBlocksWithDefaults({
      auto_records: {
        serviceHistory: [],
        serviceWorks: [
          { date: "12.2023", odometer: "47521", location: "BMW Bonn", works: "Eļļas maiņa" },
        ],
      },
    });
    expect(merged.auto_records.serviceWorks).toEqual([
      { date: "01.12.2023", odometer: "47521", location: "BMW Bonn", works: "Eļļas maiņa" },
    ]);
  });

  it("Copilot upsert_service_work → tabula ar vietas kolonnu", () => {
    const payload = parseCopilotAiPayload(
      JSON.stringify({
        reply: "ok",
        actions: [
          {
            type: "upsert_service_work",
            source: "auto_records",
            date: "12.2023",
            odometer: "47 521",
            location: "Niederlassung Bonn BMW AG, Bonn",
            works: "Regulārā apkope: eļļas maiņa",
            confidence: "high",
          },
        ],
      }),
    );
    const result = applyCopilotActions(createDefaultSourceBlocks(), payload.actions, {
      onlyAuto: true,
    });
    expect(result.sourceBlocks.auto_records.serviceWorks).toEqual([
      {
        date: "01.12.2023",
        odometer: "47521",
        location: "Niederlassung Bonn BMW AG, Bonn",
        works: "Regulārā apkope: Eļļas maiņa",
      },
    ]);
    expect(autoRecordsServiceWorkRowsToPlainText(result.sourceBlocks.auto_records.serviceWorks)).toBe(
      "01.12.2023 | 47 521 km | Regulārā apkope: Eļļas maiņa | Vieta: Niederlassung Bonn BMW AG, Bonn",
    );
  });

  it("Copilot rindu bez darbiem atmet", () => {
    const payload = parseCopilotAiPayload(
      JSON.stringify({
        reply: "ok",
        actions: [
          {
            type: "upsert_service_work",
            source: "auto_records",
            date: "01.12.2023",
            odometer: "47521",
            location: "BMW Bonn",
            works: "",
            confidence: "high",
          },
        ],
      }),
    );
    expect(payload.actions).toHaveLength(0);
  });
});
