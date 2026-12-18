/**
 * 17.12 (Nils, BMW 530d B2B PDF): 7. kārtas labojumi.
 * 1) KOPSAVILKUMS u.c. AI komentāri - skaidras rindkopas (saglabājot FlashMax rezultātu un PDF).
 * 2) CSDD apskate ar vērtējumu 2: bez salīmēta CarVertical teksta («apskatiŠim»), ar atkārtotās apskates rezultātu.
 * 3) Odometra krituma kartīte rāda iepriekšējo rādījumu un starpību; 230 000 km paliek redzams;
 *    viena apskate no diviem avotiem (21.08 / 22.08, tie paši km) - viena kartīte.
 * Dati izdomāti (BMW tipa vēsture).
 */
import { describe, expect, it } from "vitest";

import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { adminRichHtmlToPdfSafeHtml, aiExpertSourceCommentToRichHtml } from "@/lib/admin-rich-comment-html";
import { cleanVendorTimelineDescription, tidyVendorTimelineEssay } from "@/lib/vendor-timeline-listing";
import { lifecycleInputFromWorkspaceBlocks } from "@/lib/lifecycle-input-from-blocks";
import { buildPdfCommentBoxes } from "@/lib/pdf-comment-paragraphs";
import { buildVehicleLifecycleEvents, csddRepeatInspectionNote, odometerDropDetail } from "@/lib/vehicle-lifecycle-timeline";

const SUMMARY_PARAS = [
  "Datos fiksēts nobraukuma samazinājums, tāpēc pirms lēmuma visi apstākļi rūpīgi jāizvērtē.",
  "Automašīna no 2015. līdz 2023. gadam ekspluatēta Vācijā, bet kopš 2023. gada augusta reģistrēta Latvijā, kur tai bijuši 3 īpašnieki. Vācijā gada nobraukums sākotnēji bija ap 55 000 km.",
  "Starp pēdējo ierakstu Vācijā (230 000 km 2023. gada maijā) un pirmo reģistrāciju Latvijā (215 078 km 2023. gada augustā) konstatēts odometra rādījuma samazinājums par 14 922 km.",
  "Vācijas perioda nobraukumu var apliecināt TÜV protokoli un servisa grāmatiņa, ko var saņemt no iepriekšējā īpašnieka vai pārdevēja.",
  "Vēsturē fiksēti 7 negadījumi, no kuriem lielākā daļa ir nelieli, tomēr 2023. gada sākumā Vācijā reģistrēti apjomīgi zaudējumi, kas norāda uz būtisku triecienu.",
];

function pdfBlocks(stored: string): string {
  const body = adminRichHtmlToPdfSafeHtml(stored, { keepParagraphBreaks: true });
  const boxes = buildPdfCommentBoxes(body);
  return boxes.first + boxes.rest;
}

/** Katras rindkopas sākums PDF ir bloka elementa sākumā (nevis aiz `<br />` iepriekšējā rindkopā). */
function expectSeparateParagraphs(html: string) {
  for (const p of SUMMARY_PARAS) {
    const head = p.slice(0, 24);
    const at = html.indexOf(head);
    expect(at, head).toBeGreaterThan(0);
    // Bloka sākums (`pdf-cmt-p` / `pdf-cmt-lead`) vai aiz īsā ievada bloka (`</span>`, display:block) - ne aiz `<br />`.
    expect(html.slice(0, at)).toMatch(/(?:<div class="pdf-cmt-p[^"]*">|<span class="pdf-cmt-lead">|<\/span>)$/);
  }
}

describe("1) KOPSAVILKUMS rindkopas", () => {
  it("FlashMax rezultāts ar tukšām rindām -> PDF 5 atsevišķas rindkopas", () => {
    const stored = aiExpertSourceCommentToRichHtml(SUMMARY_PARAS.join("\n\n"));
    expect(stored.match(/<br \/><br \/>/g)?.length).toBe(4);
    expectSeparateParagraphs(pdfBlocks(stored));
  });

  it("AI rindkopas atdala ar vienu rindas pārnesumu -> saglabā kā rindkopas (adminā un PDF)", () => {
    const stored = aiExpertSourceCommentToRichHtml(SUMMARY_PARAS.join("\n"));
    expect(stored.match(/<br \/><br \/>/g)?.length).toBe(4);
    expectSeparateParagraphs(pdfBlocks(stored));
  });

  it("jau saglabāts teksts ar <br /><br /> (BMW) PDF vairs netiek saspiests vienā rindkopā", () => {
    const stored = SUMMARY_PARAS.join("<br /><br />");
    expectSeparateParagraphs(pdfBlocks(stored));
  });

  it("virsraksts + teksts formāts paliek («<strong>» rindkopas)", () => {
    const stored = "<strong>Nobraukums</strong><br />Teksts par nobraukumu.<br /><br /><strong>Bojājumi</strong><br />Teksts par bojājumiem.";
    const html = pdfBlocks(stored);
    expect(html.match(/class="pdf-cmt-h"/g)?.length).toBe(2);
  });

  it("noklusējumā (citi PDF lauki) tukšās rindas joprojām saspiež", () => {
    expect(adminRichHtmlToPdfSafeHtml("A<br /><br />B")).toBe("A<br />B");
  });
});

describe("2) CSDD apskate ar vērtējumu 2", () => {
  it("salīmēts CarVertical teksts -> tikai virsraksts", () => {
    const raw = "Nenokārtoja tehnisko apskatiŠim transportlīdzeklim ir fiksēta nenokārtota apskate. Tas var būt noticis neizietu";
    expect(tidyVendorTimelineEssay(raw)).toBe("Nenokārtoja tehnisko apskati");
    expect(cleanVendorTimelineDescription(raw)).toBe("Nenokārtoja tehnisko apskati");
    expect(
      cleanVendorTimelineDescription(
        'Fiksēts bojājumsMēs atradām ierakstu, kas liecina, kašis transportlīdzeklis ir bojāts. Ieskaties sadaļā "Bojājumi"',
      ),
    ).toBe("Fiksēts bojājums");
    expect(tidyVendorTimelineEssay("Veikta tehniskā apskate")).toBe("Veikta tehniskā apskate");
  });

  it("atkārtotās apskates piezīme", () => {
    expect(
      csddRepeatInspectionNote({ date: "17.09.2025" }, [
        { date: "15.10.2025", inspectionType: "atkārtota pārbaude", ratingLevel: null, ratingLabel: "0 - Teicamā tehniskā stāvoklī" },
        { date: "06.09.2024", inspectionType: "pamatpārbaude", ratingLevel: null, ratingLabel: "0 - Teicamā tehniskā stāvoklī" },
      ]),
    ).toBe("atkārtotā apskatē 15.10.2025 - vērtējums 0");
    expect(csddRepeatInspectionNote({ date: "17.09.2025" }, [])).toBe("");
  });
});

function ta(date: string, ratingLabel: string, ratingLevel: number | null, inspectionType: string) {
  return { date, inspectionType, ratingLabel, ratingLevel, maxDefectLevel: ratingLevel, smokeCoefficient: "", notes: "", defects: [] };
}

const BLOCKS = {
  csdd: {
    registrationNumber: "AA0000",
    firstRegistration: "09.10.2015",
    firstRegistrationLatvia: "21.08.2023",
    previousRegistrationCountry: "VĀCIJA",
    mileageHistory: [
      { date: "15.10.2025", odometer: "272574", country: "Latvija" },
      { date: "17.09.2025", odometer: "270629", country: "Latvija" },
      { date: "06.09.2024", odometer: "244636", country: "Latvija" },
      { date: "22.08.2023", odometer: "215078", country: "Latvija" },
    ],
    technicalInspectionHistory: [
      ta("15.10.2025", "0 - Teicamā tehniskā stāvoklī", null, "atkārtota pārbaude"),
      ta("17.09.2025", "2 - Ar mēneša laikā labojamiem defektiem", 2, "pamatpārbaude"),
      ta("06.09.2024", "0 - Teicamā tehniskā stāvoklī", null, "pamatpārbaude"),
      ta("22.08.2023", "1 - Ar pieļaujamiem defektiem", 1, "pamatpārbaude"),
    ],
  },
  autodna: {
    serviceHistory: [
      { date: "22.08.2023", odometer: "215078", country: "Latvija" },
      { date: "21.08.2023", odometer: "215078", country: "Latvija" },
      { date: "01.05.2023", odometer: "230000", country: "Vācija" },
      { date: "01.01.2023", odometer: "223500", country: "Vācija" },
      { date: "01.08.2019", odometer: "180000", country: "Vācija" },
    ],
    incidents: [
      { incidentNo: "Vācija", csngDate: "05.2023", lossAmount: "800 - 900 €" },
      { incidentNo: "Vācija", csngDate: "01.2023", lossAmount: "20 000 - 21 000 €" },
    ],
    vehicleHistoryTimeline: [
      { date: "21.08.2023", country: "Latvija", description: "Veikta tehniskā apskate", odometer: "215078", includeInPdf: true },
      { date: "22.08.2023", country: "Latvija", description: "Veikta tehniskā apskate: Izgāja ar piezīmi", odometer: "215078", includeInPdf: true },
    ],
  },
  carvertical: {
    vehicleHistoryTimeline: [
      { date: "01.09.2025", country: "Latvija", description: "Veikta tehniskā apskate", includeInPdf: true },
      {
        date: "01.09.2025",
        country: "Latvija",
        description: "Nenokārtoja tehnisko apskatiŠim transportlīdzeklim ir fiksēta nenokārtota apskate. Tas var būt noticis neizietu",
        includeInPdf: true,
      },
      { date: "01.10.2025", country: "Latvija", description: "Veikta tehniskā apskate", includeInPdf: true },
    ],
  },
} as unknown as WorkspaceSourceBlocks;

describe("2)+3) laika josla (BMW tipa vēsture)", () => {
  const events = buildVehicleLifecycleEvents(lifecycleInputFromWorkspaceBlocks(BLOCKS));
  const all = JSON.stringify(events);

  it("vērtējums 2: korekts teksts, bez «nenokārtota» un salīmēta teksta", () => {
    const e = events.find((x) => x.kind === "inspection" && x.date === "17.09.2025")!;
    expect(e.detail).toBe("2 - Ar mēneša laikā labojamiem defektiem; atkārtotā apskatē 15.10.2025 - vērtējums 0");
    expect(e.body ?? "").toBe("");
    expect(all).not.toMatch(/apskatiŠim|nenokārtota apskate|neizietu/);
  });

  it("odometra krituma kartīte: iepriekšējais rādījums -> šis, starpība", () => {
    const a = events.filter((x) => x.kind === "anomaly");
    expect(a).toHaveLength(1);
    expect(a[0]!.detail).toBe("230 000 km · Vācija · 01.05.2023 → 215 078 km · -14 922 km");
  });

  it("iepriekšējais rādījums 230 000 km redzams kā nobraukuma ieraksts (ne «izšķīdis» negadījumā)", () => {
    const odo = events.filter((x) => x.kind === "odometer" && x.odometer === "230000");
    expect(odo).toHaveLength(1);
    expect(odo[0]!.country).toBe("Vācija");
  });

  it("21.08.2023 un 22.08.2023 «Tehniskā apskate 215 078 km» - viena kartīte (CSDD dienas datums)", () => {
    const insp = events.filter((x) => x.kind === "inspection" && x.odometer === "215078");
    expect(insp).toHaveLength(1);
    expect(insp[0]!.date).toBe("22.08.2023");
    expect(insp[0]!.sources).toContain("CSDD");
    expect(insp[0]!.sources).toContain("AutoDNA");
  });

  it("divas CSDD apskates ar vienādu km netiek apvienotas", () => {
    const blocks = {
      csdd: {
        mileageHistory: [
          { date: "12.05.2023", odometer: "330130", country: "Latvija" },
          { date: "10.05.2023", odometer: "330130", country: "Latvija" },
        ],
        technicalInspectionHistory: [
          ta("12.05.2023", "0 - Teicamā tehniskā stāvoklī", null, "atkārtota pārbaude"),
          ta("10.05.2023", "2 - Ar mēneša laikā labojamiem defektiem", 2, "pamatpārbaude"),
        ],
      },
    } as unknown as WorkspaceSourceBlocks;
    const ev = buildVehicleLifecycleEvents(lifecycleInputFromWorkspaceBlocks(blocks)).filter((x) => x.kind === "inspection");
    expect(ev).toHaveLength(2);
  });

  it("odometerDropDetail bez atsauces / bez krituma - tukšs", () => {
    expect(odometerDropDetail(undefined, "215078")).toBe("");
    expect(odometerDropDetail({ km: 200000, date: "01.05.2023" }, "215078")).toBe("");
  });
});
