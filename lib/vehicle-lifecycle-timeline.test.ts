import { describe, expect, it } from "vitest";
import { emptyCsddFields, SOURCE_BLOCK_LABELS } from "@/lib/admin-source-blocks";
import { buildClientReportDocumentHtml, type ClientReportPayload } from "@/lib/client-report-html";
import {
  buildVehicleLifecycleEvents,
  lifecycleCountryIsSoft,
  lifecycleEventProvidesCountryResidence,
  vendorTimelineIsInformational,
} from "@/lib/vehicle-lifecycle-timeline";
import { simultaneousDeNlPlListingVendorBlock } from "@/lib/vendor-timeline-listing.fixture";
import {
  LONG_TIMELINE_BODY_A,
  LONG_TIMELINE_BODY_B,
  longTimelineEntriesVendorBlock,
} from "@/lib/timeline-long-entries.fixture";
import { emptyAsvBlock } from "@/lib/asv-report";
import { countryLabelToIso2 } from "@/lib/country-names-lv";

function minimalPayload(overrides: Partial<ClientReportPayload> = {}): ClientReportPayload {
  return {
    sessionId: "cs_test",
    vin: "WVWZZZ1JZXW000001",
    created: Date.now(),
    amountTotal: 7999,
    currency: "eur",
    paymentStatus: "paid",
    listingUrl: null,
    customerEmail: null,
    customerPhone: null,
    customerName: null,
    contactMethod: null,
    notes: null,
    csdd: "",
    ltab: "",
    tirgus: "",
    citi: "",
    iriss: "",
    apskatesPlāns: "",
    tehniskoRiskuAnalize: "",
    cenasAtbilstiba: "",
    ...overrides,
  } as ClientReportPayload;
}

describe("laikposma sludinājumi nav valstu maiņa", () => {
  it("DE/NL/PL vienlaicīgi sludinājumi nerada importu starp tām valstīm", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [simultaneousDeNlPlListingVendorBlock()],
    });

    const listed = events.filter((e) => e.kind === "listed");
    expect(listed).toHaveLength(3);
    for (const e of listed) {
      expect(e.title).toBe("Sludinājums");
      expect(e.countryUnverified).toBeFalsy();
      expect(e.timelineInformational).toBe(true);
      expect(lifecycleCountryIsSoft(e)).toBe(true);
      expect(lifecycleEventProvidesCountryResidence(e)).toBe(false);
      expect(e.detail).toMatch(/Pārdošanai piedāvātas/);
    }
    expect(listed.map((e) => e.country).sort()).toEqual(["Nīderlande", "Polija", "Vācija"]);

    const firstReg = events.find((e) => e.kind === "first_registration");
    expect(firstReg?.timelineInformational).toBe(true);
    expect(lifecycleEventProvidesCountryResidence(firstReg!)).toBe(false);

    // Laikposma tabula (t.sk. „Reģistrēts” LV) neģenerē valsts maiņu - tikai nobraukums/negadījumi.
    const imports = events.filter((e) => e.kind === "import");
    expect(imports).toHaveLength(0);
  });

  it("PDF-off sludinājumu valstis uz odometra rindām arī neskaitās kā pārvietošanās", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [
        {
          title: SOURCE_BLOCK_LABELS.autodna,
          mileageRows: [
            { date: "10.06.2018", odometer: "5000", country: "Vācija" },
            { date: "15.03.2024", odometer: "148200", country: "Vācija" },
            { date: "18.03.2024", odometer: "148350", country: "Nīderlande" },
            { date: "20.03.2024", odometer: "148410", country: "Polija" },
            { date: "01.06.2024", odometer: "149000", country: "Latvija" },
          ],
          incidentRows: [],
          comments: "",
          vehicleHistoryTimeline: [
            {
              date: "01.06.2018",
              country: "Vācija",
              description: "Pirmā reģistrācija",
              includeInPdf: true,
            },
            {
              date: "15.03.2024",
              country: "Vācija",
              description: "Pārdošanai piedāvātas automašīnas",
              odometer: "148200",
              includeInPdf: false,
            },
            {
              date: "18.03.2024",
              country: "Nīderlande",
              description: "Pārdošanai piedāvātas automašīnas",
              odometer: "148350",
              includeInPdf: false,
            },
            {
              date: "20.03.2024",
              country: "Polija",
              description: "Pārdošanai piedāvātas automašīnas",
              odometer: "148410",
              includeInPdf: false,
            },
          ],
          listingCountryHints: [
            { date: "15.03.2024", country: "Vācija", odometer: "148200" },
            { date: "18.03.2024", country: "Nīderlande", odometer: "148350" },
            { date: "20.03.2024", country: "Polija", odometer: "148410" },
          ],
        },
      ],
    });

    const imports = events.filter((e) => e.kind === "import");
    expect(imports).toHaveLength(1);
    expect(imports[0]!.detail).toBe("Vācija → Latvija");
    expect(events.filter((e) => e.kind === "listed")).toHaveLength(0);
  });

  it("PDF vēstures kopsavilkumā nav DE→NL→PL karšu, sludinājumi paliek kā Sludinājums", () => {
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        manualVendorBlocks: [simultaneousDeNlPlListingVendorBlock()],
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain("Sludinājums");
    // 18.12 (Nils): sludinājumam ar cenu - cena labajā pusē, garais apraksts kartītē netiek rādīts.
    expect(html).toMatch(/pdf-life-km--price|Pārdošanai piedāvātas/);
    expect(html).toContain("pdf-life-country--unverified");
    expect(html).not.toContain("(pēc sludinājuma, nav apstiprināts)");
    expect(html).not.toMatch(/aria-label="Vācija → Latvija"/);
    expect(html).not.toMatch(/aria-label="Vācija → Nīderlande"/);
    expect(html).not.toMatch(/aria-label="Nīderlande → Polija"/);
    expect(html).not.toMatch(/aria-label="Polija → Latvija"/);
    expect((html.match(/pdf-life-item--import/g) ?? []).length).toBe(0);
  });
});

describe("laikposma ieraksti ir informatīvi, nobraukums/negadījumi paliek stipri", () => {
  it("atzīst AutoDNA / CarVertical / Citi avoti un neatzīst reģistra hronoloģiju", () => {
    expect(vendorTimelineIsInformational(SOURCE_BLOCK_LABELS.autodna)).toBe(true);
    expect(vendorTimelineIsInformational(SOURCE_BLOCK_LABELS.carvertical)).toBe(true);
    expect(vendorTimelineIsInformational("CITI AVOTI - Avots 1")).toBe(true);
    expect(vendorTimelineIsInformational("CITI AVOTI - Francijas reģistri (HistoVec)")).toBe(false);
    expect(vendorTimelineIsInformational(SOURCE_BLOCK_LABELS.tjekbil)).toBe(false);
    expect(vendorTimelineIsInformational(SOURCE_BLOCK_LABELS.finnik)).toBe(false);
    expect(vendorTimelineIsInformational(SOURCE_BLOCK_LABELS.traficom_fi)).toBe(false);
  });

  it("Citi avoti laikposma rindas (Cesija u.c.) nerada Francija↔Vācija maiņas", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [
        {
          title: "CITI AVOTI - Avots 1",
          mileageRows: [
            { date: "10.01.2020", odometer: "12000", country: "Vācija" },
            { date: "01.08.2022", odometer: "48000", country: "Vācija" },
          ],
          incidentRows: [],
          comments: "",
          vehicleHistoryTimeline: [
            {
              date: "15.03.2021",
              country: "Francija",
              description: "Reģistrēts",
              includeInPdf: true,
            },
            {
              date: "23.06.2021",
              country: "Francija",
              description: "Cesija",
              includeInPdf: true,
            },
            {
              date: "02.02.2022",
              country: "Vācija",
              description: "Mainītas īpašumtiesības",
              includeInPdf: true,
            },
          ],
        },
      ],
    });

    const cesija = events.find((e) => e.title === "Cesija");
    expect(cesija).toBeTruthy();
    expect(cesija!.country).toBe("Francija");
    expect(cesija!.timelineInformational).toBe(true);
    expect(cesija!.countryUnverified).toBeFalsy();
    expect(cesija!.tone).toBe("info");
    expect(lifecycleEventProvidesCountryResidence(cesija!)).toBe(false);

    expect(events.filter((e) => e.kind === "import")).toHaveLength(0);
    expect(events.some((e) => e.kind === "import" && /Francija/.test(e.detail))).toBe(false);
  });

  it("nobraukuma tabulas valsts maiņa paliek, laikposma rinda to nesajauc", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [
        {
          title: SOURCE_BLOCK_LABELS.autodna,
          mileageRows: [
            // 04.12: valsts posms no rādījumiem tikai ilgstošs (≥ 2 ieraksti, ≥ 6 mēn.) vai pēdējais.
            { date: "01.01.2019", odometer: "80000", country: "Vācija" },
            { date: "01.01.2020", odometer: "100000", country: "Vācija" },
            { date: "01.06.2021", odometer: "120000", country: "Latvija" },
          ],
          incidentRows: [],
          comments: "",
          vehicleHistoryTimeline: [
            {
              date: "15.03.2021",
              country: "Francija",
              description: "Cesija",
              includeInPdf: true,
            },
          ],
        },
      ],
    });
    const imports = events.filter((e) => e.kind === "import");
    expect(imports).toHaveLength(1);
    expect(imports[0]!.detail).toBe("Vācija → Latvija");
    expect(events.find((e) => e.title === "Cesija")?.timelineInformational).toBe(true);
  });

  it("negadījumu tabulas valsts joprojām dzen maiņu", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [
        {
          title: SOURCE_BLOCK_LABELS.carvertical,
          // 04.12: viens ārvalsts rādījums nav valsts posms - Vācijā ilgstoši (2 rādījumi, 1 gads).
          mileageRows: [
            { date: "01.01.2019", odometer: "60000", country: "Vācija" },
            { date: "01.01.2020", odometer: "80000", country: "Vācija" },
          ],
          incidentRows: [{ csngDate: "05.06.2021", lossAmount: "1200 €", incidentNo: "Latvija" }],
          comments: "",
          vehicleHistoryTimeline: [
            {
              date: "10.02.2021",
              country: "Francija",
              description: "Cesija",
              includeInPdf: true,
            },
          ],
        },
      ],
    });
    const imports = events.filter((e) => e.kind === "import");
    expect(imports).toHaveLength(1);
    expect(imports[0]!.detail).toBe("Vācija → Latvija");
    expect(events.some((e) => e.kind === "incident")).toBe(true);
  });

  it("neģenerē importu starp neatpazītām valstīm un saplūdina to pašu datumu ar valsts piezīmi", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [
        {
          title: SOURCE_BLOCK_LABELS.carvertical,
          mileageRows: [{ date: "12.03.2023", odometer: "90900", country: "Kanāda" }],
          incidentRows: [],
          comments: "",
        },
      ],
      asvBlock: {
        ...emptyAsvBlock(),
        mileage: [{ date: "12.03.2023", odometer: "91200", country: "Baton Rouge, LA" }],
      },
    });
    const odo = events.filter((e) => e.kind === "odometer");
    expect(odo.length).toBe(1);
    expect(odo[0]?.detail).toMatch(/Avoti atšķiras valstī/);
    expect(countryLabelToIso2(odo[0]!.country)).toBe("US");
    expect(events.filter((e) => e.kind === "import")).toHaveLength(0);
  });

  it("reģistra hronoloģija joprojām dzen valsts maiņu", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [
        {
          title: SOURCE_BLOCK_LABELS.tjekbil,
          mileageRows: [{ date: "18.12.2017", odometer: "29000", country: "Dānija" }],
          incidentRows: [],
          comments: "",
          vehicleHistoryTimeline: [
            { date: "18.12.2013", country: "Vācija", description: "Pirmā reģistrācija", odometer: "17" },
          ],
        },
      ],
    });
    const first = events.find((e) => e.kind === "first_registration");
    expect(first?.timelineInformational).toBeFalsy();
    expect(lifecycleEventProvidesCountryResidence(first!)).toBe(true);
    const imports = events.filter((e) => e.kind === "import");
    expect(imports).toHaveLength(1);
    expect(imports[0]!.detail).toBe("Vācija → Dānija");
  });

  it("attaches same-day CSDD mileageHistory km to a TA event", () => {
    const csdd = {
      ...emptyCsddFields(),
      mileageHistory: [{ date: "12.05.2024", odometer: "148200", country: "Latvija" }],
      technicalInspectionHistory: [
        {
          date: "12.05.2024",
          inspectionType: "TA",
          ratingLabel: "1",
          ratingLevel: 1 as const,
          maxDefectLevel: null,
          smokeCoefficient: "",
          notes: "",
          defects: [],
        },
      ],
    };
    const events = buildVehicleLifecycleEvents({ csddForm: csdd });
    const ta = events.find((e) => e.kind === "inspection" && e.sources.includes("CSDD"));
    expect(ta?.odometer).toBe("148200");
  });
});

describe("gari laikposma teksti", () => {
  it("īsais virsraksts paliek title, garais teksts iet body", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [longTimelineEntriesVendorBlock()],
    });
    const cesija = events.find((e) => e.title === "Cesija");
    expect(cesija).toBeTruthy();
    expect(cesija?.body).toBeFalsy();

    const longA = events.find((e) => e.body === LONG_TIMELINE_BODY_A);
    expect(longA?.title).toBe("Ieraksts reģistrā");
    expect(longA?.detail).toBe("");
    expect(longA?.odometer).toBe("118400");

    const longB = events.find((e) => e.body === LONG_TIMELINE_BODY_B);
    expect(longB?.title).toBe("Ieraksts reģistrā");
    expect(longB?.detail).toBe("");

    const listed = events.find((e) => e.kind === "listed");
    expect(listed?.title).toBe("Sludinājums");
    expect(listed?.detail).toMatch(/18 900/);
    expect(listed?.body).toBeFalsy();
  });
});

describe("Histovec (Francijas SIV) ir oficiāls reģistrs laika joslā", () => {
  const HV = "CITI AVOTI - Histovec (Francija)";
  const fr = (date: string, description: string) => ({ date, country: "Francija", description, includeInPdf: true });
  const histovec = () => ({
    title: HV,
    mileageRows: [
      { date: "15.01.2019", odometer: "122366", country: "Francija" },
      { date: "17.05.2023", odometer: "150095", country: "Francija" },
      { date: "02.06.2023", odometer: "150260", country: "Francija" },
    ],
    incidentRows: [],
    comments: "",
    vehicleHistoryTimeline: [
      fr("06.04.2011", "Pirmā reģistrācija"),
      fr("12.09.2011", "Īpašnieka maiņa"),
      fr("08.10.2012", "Īpašnieka maiņa"),
      fr("31.07.2013", "Īpašnieka maiņa"),
      fr("15.01.2019", "Tehniskā apskate: izturēta"),
      fr("16.01.2019", "Īpašnieka maiņa"),
      fr("17.05.2023", "Tehniskā apskate: nenokārtota - būtiski defekti"),
      fr("02.06.2023", "Tehniskā apskate: atkārtotā - izturēta"),
    ],
  });
  // Agregatori: „Reģistrēts” 01.2019 (tikai mēnesis) un AutoDNA tās pašas dienas reģistrācija.
  const aggregators = () => [
    {
      title: SOURCE_BLOCK_LABELS.carvertical,
      mileageRows: [],
      incidentRows: [],
      comments: "",
      ownerChangeHints: [{ date: "01.01.2019", country: "Francija", description: "Reģistrēts" }],
    },
    {
      title: SOURCE_BLOCK_LABELS.autodna,
      mileageRows: [],
      incidentRows: [],
      comments: "",
      ownerChangeHints: [{ date: "16.01.2019", country: "Francija", description: "Transportlīdzeklis reģistrēts" }],
    },
  ];
  const build = () => buildVehicleLifecycleEvents({ manualVendorBlocks: [histovec(), ...aggregators()] });

  it("rāda visas reģistra īpašnieku maiņas, arī agregatora „Reģistrēts” mēnesī", () => {
    const owners = build().filter((e) => e.kind === "owner_change");
    expect(owners.map((e) => e.date)).toEqual(["12.09.2011", "08.10.2012", "31.07.2013", "16.01.2019"]);
    for (const o of owners) {
      expect(o.country).toBe("Francija");
      expect(o.timelineInformational).toBeFalsy();
    }
  });

  it("tās pašas dienas odometra rādījums pievienojas apskatei, nevis dublējas", () => {
    const events = build();
    for (const [date, km] of [
      ["15.01.2019", "122366"],
      ["17.05.2023", "150095"],
      ["02.06.2023", "150260"],
    ] as const) {
      const sameDay = events.filter((e) => e.date === date);
      expect(sameDay.filter((e) => e.kind === "odometer")).toHaveLength(0);
      const insp = sameDay.find((e) => e.kind === "inspection");
      expect(insp?.odometer?.replace(/\D/g, "")).toBe(km);
    }
  });

  it("nenokārtota apskate ir brīdinājuma tonī, izturētā - neitrālā", () => {
    const events = build();
    expect(events.find((e) => e.kind === "inspection" && e.date === "17.05.2023")?.tone).toBe("warn");
    expect(events.find((e) => e.kind === "inspection" && e.date === "02.06.2023")?.tone).toBe("info");
  });

  it("agregatora „Reģistrēts” joprojām aizsedz tikai agregatora īpašnieka maiņu tajā mēnesī", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [
        {
          title: SOURCE_BLOCK_LABELS.autodna,
          mileageRows: [],
          incidentRows: [],
          comments: "",
          ownerChangeHints: [{ date: "05.03.2018", country: "Vācija", description: "Transportlīdzeklis reģistrēts" }],
          vehicleHistoryTimeline: [
            { date: "20.03.2018", country: "Vācija", description: "Īpašnieka maiņa", includeInPdf: true },
          ],
        },
      ],
    });
    expect(events.filter((e) => e.kind === "owner_change")).toHaveLength(0);
  });
});

describe("tās pašas dienas odometrs pie informatīvas apskates (stingri)", () => {
  const inspection = (km: string, country = "Lietuva", date = "02.06.2025") => ({
    title: SOURCE_BLOCK_LABELS.autodna,
    mileageRows: [] as { date: string; odometer: string; country: string }[],
    incidentRows: [],
    comments: "",
    vehicleHistoryTimeline: [{ date, country, description: "Tehniskā apskate: izgāja", odometer: km, includeInPdf: true }],
  });
  const reading = (title: string, date: string, odometer: string, country = "Lietuva") => ({
    title,
    mileageRows: [{ date, odometer, country }],
    incidentRows: [],
    comments: "",
  });
  const odo = (events: ReturnType<typeof buildVehicleLifecycleEvents>) => events.filter((e) => e.kind === "odometer");

  it("tā pati diena, tas pats km un valsts - viens ieraksts, avotu punkti apvienoti", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [inspection("177533"), reading(SOURCE_BLOCK_LABELS.oneauto, "02.06.2025", "177533")],
    });
    expect(odo(events)).toHaveLength(0);
    const insp = events.find((e) => e.kind === "inspection")!;
    expect(insp.sources).toEqual(expect.arrayContaining([SOURCE_BLOCK_LABELS.autodna, SOURCE_BLOCK_LABELS.oneauto]));
    expect(insp.timelineInformational).toBe(true);
  });

  it("±1 km uzskata par to pašu rādījumu", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [inspection("177533"), reading(SOURCE_BLOCK_LABELS.autodna, "02.06.2025", "177534")],
    });
    expect(odo(events)).toHaveLength(0);
  });

  it("tā pati diena, cits km - abi paliek", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [inspection("177533"), reading(SOURCE_BLOCK_LABELS.autodna, "02.06.2025", "175000")],
    });
    expect(odo(events)).toHaveLength(1);
    expect(odo(events)[0]!.odometer.replace(/\D/g, "")).toBe("175000");
  });

  it("mēnesis pret dienu - neapvieno", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [inspection("177533"), reading(SOURCE_BLOCK_LABELS.carvertical, "06.2025", "177533")],
    });
    expect(odo(events)).toHaveLength(1);
  });

  it("cita valsts - neapvieno", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [inspection("177533"), reading(SOURCE_BLOCK_LABELS.autodna, "02.06.2025", "177533", "Polija")],
    });
    expect(odo(events)).toHaveLength(1);
  });

  it("cita diena tajā pašā mēnesī - neapvieno", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [inspection("177533"), reading(SOURCE_BLOCK_LABELS.autodna, "05.06.2025", "177533")],
    });
    expect(odo(events)).toHaveLength(1);
  });
});
