/**
 * 03.12 (Nils): FLASH MAX apgalvoja «AutoDNA datos tehniskās apskates vieta nav norādīta», lai gan AutoDNA PDF
 * bija «Atrašanās vieta Jelgava». Cēloņi: (1) parseris vietu laikposma rindām neizvilka, (2) FLASH MAX avotu
 * dati AutoDNA blokam tika apgriezti līdz 5 000 zīmēm, bet notikumi PDF tekstā sākas aiz ~5 200 zīmēm
 * (galvenes, juridiskie noteikumi, skaidrojumi), (3) bojājumu zonas AI kontekstā negāja.
 *
 * Fikstūra ir viltota (VIN, hash, datumi, summas izdomāti), struktūra - kā reālajā AutoDNA LV PDF tekstā.
 */
import { describe, expect, it } from "vitest";
import { extractAutodnaReport } from "@/lib/autodna-report-extract";
import {
  mergeSourceBlocksWithDefaults,
  mergeVendorHistoryTimeline,
  vendorAvotuBlockToPlainText,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import { sourceBlockPlainTextExcludingComments } from "@/lib/admin-source-comment-blocks";
import { buildFlashMaxReviewSourceEvidence } from "@/lib/flash-max-review-evidence";
import { FLASH_MAX_FINAL_REVIEW_SYSTEM } from "@/lib/flash-max-final-review";
import { compactVendorPdfTextForAi } from "@/lib/vendor-pdf-text-compact";
import { normalizeCarVerticalTimelineRow } from "@/lib/carvertical-pdf-parse";

const VIN = "WTEST00000000001A";
const HASH = "aa11bb22-cc33dd44-ee55ff66-00112233-44556677";

function page(n: number, body: string): string {
  return [
    `Auto Vēstures Atskaite autoDNA ${VIN}`,
    "Pārbaudiet ziņojuma oriģinalitāti — noskenējiet galvenē redzamo QR kodu.",
    VIN,
    `${HASH}2026-12-0110:00:00 UTC +0200Lapa ${n}`,
    body,
  ].join("\n");
}

const LEGAL = Array.from(
  { length: 18 },
  (_, i) =>
    `Noteikumu punkts ${i + 1}: Ziņojumā ietvertā informācija ir paredzēta tikai kā palīgrīks un ceļvedis, un to nedrīkst izmantot citiem mērķiem bez piekrišanas.`,
).join("\n");

const STOLEN = ["Italija", "Lietuva", "Polija", "Ungārija", "Slovākija", "Zviedrija", "Norvēģija", "Kanāda"]
  .map((c) => `${c}\nZagto automašīnu datubāze - Policija\n Ieraksti netika atrasti`)
  .join("\n");

/** Viltots AutoDNA PDF teksts (struktūra kā reālajā LV atskaitē). */
export const FAKE_AUTODNA_PDF = [
  page(
    1,
    [
      "Auto Vēstures Atskaite autoDNA",
      "Skenēt un apskatīt",
      "ziņojumu tiešsaistē",
      "Testa Marka Modelis",
      VIN,
      "Dīzelis",
      "Pēdējais odometra rādījums 210000 km",
      "Lai pārbaudītu pārskata autentiskumu, noskenējiet galvenē redzamo QR kodu.",
      "Vēstures pārskats",
      "Zādzība Ieraksti netika atrastiValsts kasesķīla Ieraksti netika atrasti",
      "Bojājumi ReģistrētsOdometra neatbilstība Ieraksti netika atrasti",
      "Īss transportlīdzekļa vēstures informācijas kopsavilkums. Zaļās pozīcijas pircējam signalizē, ka automašīna neslēpj",
      "nepatīkamus pārsteigumus autoDNA datubāzēs, savukārt pārdevējam tas ir arguments, kas veido uzticību un paātrina",
      "darījumu.",
    ].join("\n"),
  ),
  page(2, ["Transportlīdzekļa informācija", "Šasijas krāsa", "GREY", "Ātrumkārbas veids", "AUTOMĀTS"].join("\n")),
  page(3, ["Zagto transportlīdzekļu datubāzes", "Pārbaudītas datubāzēs 8Ieraksti netika atrasti", STOLEN].join("\n")),
  page(
    4,
    [
      "Odometra lasījumi",
      "Sadaļas mērķis:",
      "Grafikā attēloti vēsturiskie odometra rādījumi – tie ir \"attēli no pagātnes, tie neveido nepārtrauktu",
      "transportlīdzekļa nobraukuma uzraudzību\".",
      "Verifikācija: Šaubu gadījumā ieteicams salīdzināt datus ar transportlīdzekļa fizisko apkopes",
      "grāmatiņu un lūgt ekspertam pārbaudīt detaļu nolietojumu.",
      LEGAL,
      "Uzmanību: Ierakstu trūkums noteiktā laika posmā nenozīmē, ka transportlīdzeklis netika",
      "izmantots.",
    ].join("\n"),
  ),
  page(
    5,
    [
      "Transportlīdzekļa vēsture",
      " ",
      "2026",
      "10.10.2026",
      " ",
      "Veikta tehniskā apskate",
      "Odometra rādījums",
      "210000 km",
      "Rezultāts Izgāja ar piezīmi",
      "Atrašanās vieta Jelgava",
      "Valsts Latvija",
      " ",
      "15.09.2026",
      " ",
      "Transportlīdzeklis reģistrēts",
      "Iepriekšējās reģistrācijas valsts Vācija",
      "Valsts Latvija",
      " ",
      "2019",
      "03.2019",
      " ",
      "Transportlīdzekļa zaudējumu apjoms",
      "Summa 900 - 1000 EUR",
      "Rezultāts",
      "VIRSBŪVES BOJĀJUMS",
      "Bojājumu zona",
      "- Priekšpuse",
      "- Kreisā sāna",
      "priekšpuse",
      "Valsts Vācija",
      " ",
      "Datu interpretācijas noteikumi:",
      "Neierakstīti notikumi:",
      "Transportlīdzeklis, iespējams, ir bijis iesaistīts sadursmēs vai remontdarbos, par kuriem netika",
      "ziņots autoDNA sistēmai vai kas notikuši reģionos, par kuriem nav ziņots.",
      "Ieteikums:",
      "AutoDNA ziņojumi un tajos ietvertā informācija ir jāuzskata par vadlīnijām un ir viens no",
      "transportlīdzekļa iegādes vai pārdošanas posmiem. AutoDNA ziņojumi ir paredzēti",
      "kā atbalsta rīks.",
      "Iepriekšējie meklējumi",
      "Pārbaudīts, dati nav reģistrēti",
    ].join("\n"),
  ),
  page(
    6,
    [
      "Aprīkojums",
      "Pārbaudīts, dati nav reģistrēti",
      "Noteikumi un nosacījumi",
      LEGAL,
      "autoDNA pakalpojuma noteikumi ir pieejami autoDNA tīmekļa vietnē.",
    ].join("\n"),
  ),
].join("\n\n");

const AI_RAW = `=== PDF teksts (automātiski): AutoDNA · 01.12.2026 ===\n${FAKE_AUTODNA_PDF}\n=== /PDF teksts (automātiski): AutoDNA ===`;

/** Vecs pasūtījums: strukturētajā rindā vietas nav (ielasīts pirms labojuma), PDF teksts - AI kontekstā. */
function oldOrderBlocks(): WorkspaceSourceBlocks {
  const blocks = mergeSourceBlocksWithDefaults({} as WorkspaceSourceBlocks);
  blocks.autodna = {
    ...blocks.autodna,
    serviceHistory: [{ date: "10.10.2026", odometer: "210000", country: "Latvija" }],
    incidents: [{ incidentNo: "Vācija", csngDate: "03.2019", lossAmount: "900 - 1 000 €" }],
    vehicleHistoryTimeline: [
      { date: "10.10.2026", country: "Latvija", description: "Veikta tehniskā apskate: Izgāja ar piezīmi", odometer: "210000", includeInPdf: true },
    ],
    aiContextRaw: AI_RAW,
  };
  return blocks;
}

describe("AutoDNA notikumu vieta un detaļas (03.12)", () => {
  it("parseris izvelk apskates vietu un pārējos notikuma laukus", () => {
    const ex = extractAutodnaReport(FAKE_AUTODNA_PDF);
    const ta = ex.vehicleHistoryTimeline.find((r) => r.date === "10.10.2026");
    expect(ta).toMatchObject({ description: "Veikta tehniskā apskate: Izgāja ar piezīmi", location: "Jelgava", odometer: "210000" });
    const reg = ex.vehicleHistoryTimeline.find((r) => r.date === "15.09.2026");
    expect(reg?.details).toBe("Iepriekšējās reģistrācijas valsts Vācija");
    // Zaudējumu notikums laikposmā neiet (tas ir negadījumu tabulā).
    expect(ex.vehicleHistoryTimeline.some((r) => /zaud[ēe]jumu/i.test(r.description))).toBe(false);
  });

  it("vieta un detaļas saglabājas normalizācijā un AI tekstā", () => {
    const row = normalizeCarVerticalTimelineRow({
      date: "10.10.2026",
      country: "Latvija",
      description: "Veikta tehniskā apskate",
      location: "  Jelgava ",
      details: "Tehniskā apskate derīga līdz 2027-10-10",
    });
    expect(row.location).toBe("Jelgava");
    const text = vendorAvotuBlockToPlainText({
      serviceHistory: [],
      incidents: [],
      comments: "",
      aiContextRaw: "",
      photos: [],
      photoGroups: [],
      vehicleHistoryTimeline: [row],
    });
    expect(text).toContain("Vieta: Jelgava");
    expect(text).toContain("Tehniskā apskate derīga līdz 2027-10-10");
  });

  it("atkārtota ielase esošajai rindai papildina vietu, PDF karodziņu nemaina", () => {
    const merged = mergeVendorHistoryTimeline(
      [{ date: "10.10.2026", country: "Latvija", description: "Veikta tehniskā apskate", includeInPdf: false }],
      [{ date: "10.10.2026", country: "Latvija", description: "Veikta tehniskā apskate", location: "Jelgava" }],
    );
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ location: "Jelgava", includeInPdf: false });
  });
});

describe("FLASH MAX avotu dati redz AutoDNA notikumus (03.12)", () => {
  it("fikstūrā vieta ir aiz 5 000 zīmēm - vecie griesti to nogrieza", () => {
    const full = sourceBlockPlainTextExcludingComments("autodna", oldOrderBlocks());
    expect(full.indexOf("Atrašanās vieta Jelgava")).toBeGreaterThan(5_000);
  });

  it("FLASH MAX AutoDNA sadaļā ir vieta, bez juridiskā teksta un lapu galvenēm", () => {
    const ev = buildFlashMaxReviewSourceEvidence(oldOrderBlocks());
    const autodna = ev.split("\n### ").find((s) => /AutoDNA/i.test(s.split("\n")[0] ?? "")) ?? "";
    expect(autodna).toContain("Atrašanās vieta Jelgava");
    expect(autodna).toContain("Rezultāts Izgāja ar piezīmi");
    expect(autodna).toContain("Ieraksti netika atrasti");
    expect(autodna).not.toContain("Noteikumu punkts");
    expect(autodna).not.toContain("Pārbaudiet ziņojuma oriģinalitāti");
    expect(autodna).not.toContain("Sadaļas mērķis");
  });

  it("bojājumu zonas AI kontekstā atvasina no PDF teksta, ja blokā tās nav saglabātas", () => {
    const text = sourceBlockPlainTextExcludingComments("autodna", oldOrderBlocks());
    expect(text).toMatch(/Zonas: Priekšpuse/);
    expect(text).toContain("Kreisā sāna priekšpuse");
  });

  it("noslēguma pārbaudes norādes: vieta ir fakts no avota; apgriezts bloks nav pierādījums «nav norādīts»", () => {
    expect(FLASH_MAX_FINAL_REVIEW_SYSTEM).toMatch(/a place \(city, inspection station, workshop, address\)/);
    expect(FLASH_MAX_FINAL_REVIEW_SYSTEM).toMatch(/does NOT state something/);
  });
});

describe("compactVendorPdfTextForAi - CarVertical (03.12)", () => {
  const footer = [
    `VIN numurs:${VIN}Ģenerēšanas datums:01.12.2026Derīguma termiņšbeidzas31.12.2026`,
    "Šajā PDF atskaitē ir iekļauti transportlīdzekļa vēstures svarīgākie dati. Lai iegūtu jaunāko informāciju, ieskaties digitālajā versijā.",
    "rūpējamies par to, lai PDF failaģenerācijas brīdī tiktu atainoti precīzi un uzticami dati.",
    "numurs: 00000000-0000-4000-8000-000000000000",
  ].join("\n");
  const cv = [
    "=== PDF teksts (automātiski): CarVertical · 01.12.2026 ===",
    "Bojājumi",
    "Transportlīdzeklim atrasto bojājumu skaits: 1",
    "Nav datu, kas liecinātu, kašī automašīna pašlaik būtu reģistrēta kā zagta un izsludināta meklēšanā.",
    "Odometra rādījumu ieraksti",
    "06.2024.200000 km",
    "Nobraukums",
    ...Array.from({ length: 20 }, (_, i) => String(i % 10)),
    footer,
    "Vai ir izieta tehniskā apskate (TA)?",
    "Nokārtots",
    "10.2026.",
    "Latvija",
    footer,
    "Aprīkojums",
    ...Array.from({ length: 60 }, (_, i) => `${i}AB Kods ${i} aprīkojuma apraksts`),
    footer,
    "Laikposms",
    "Atradām 2 ierakstus",
    "Transportlīdzekļa ierakstu laikposms",
    "06.2024.Vācija",
    "Veikta apkope",
    "Šim transportlīdzeklim ir fiksēts ieraksts par apkopi. Tas var attiekties uz remontdarbiem, pārbaudi vai",
    "ikgadējo apkopi.",
    "10.2026.Latvija",
    "Veikta tehniskā apskate",
    footer,
    "Noderīgi padomi pēc atskaites izlasīšanas",
    "Pavaicā pārdevējam auto apkopes grāmatiņu vai vēsturi.",
    footer,
    "=== /PDF teksts (automātiski): CarVertical ===",
  ].join("\n");

  const out = compactVendorPdfTextForAi(cv);

  it("laikposmu pārceļ uz sākumu, fakti paliek", () => {
    const lines = out.split("\n");
    expect(lines[1]).toBe("Laikposms");
    expect(out).toContain("06.2024.Vācija\nVeikta apkope");
    expect(out).toContain("Nokārtots");
    expect(out).toContain("Nav datu, kas liecinātu, kašī automašīna pašlaik būtu reģistrēta kā zagta");
    expect(out).toContain("59AB Kods 59 aprīkojuma apraksts");
  });

  it("izmet kājenes, grafika ciparus, skaidrojumus un padomus", () => {
    expect(out).not.toContain("VIN numurs:");
    expect(out).not.toContain("rūpējamies par to");
    expect(out).not.toMatch(/\n0\n1\n2\n/);
    expect(out).not.toContain("Šim transportlīdzeklim ir fiksēts ieraksts");
    expect(out).not.toContain("ikgadējo apkopi.");
    expect(out).not.toContain("Noderīgi padomi");
    expect(out.endsWith("=== /PDF teksts (automātiski): CarVertical ===")).toBe(true);
  });
});
