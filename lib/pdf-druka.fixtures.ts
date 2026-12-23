/**
 * Drukas pārbaudes paraugi (23.12.2026): gatavs atskaites HTML katram klienta PDF veidam, izdomāti dati.
 * Lieto CI sargs (`report-pdf-print-palette.test.ts`) un PIRMS/PĒC mērījumi (`pdf-druka.harness.test.ts`).
 */
import type { AuctionArchivePhoto } from "@/lib/auction-archive-offer";
import { buildAuctionArchivePdfHtml } from "@/lib/auction-archive-pdf-html";
import { buildClientReportDocumentHtml } from "@/lib/client-report-html";
import { clientReportDateLocale } from "@/lib/client-report-i18n";
import { lvResidueAuctionRecord, lvResiduePayload } from "@/lib/client-report-lv-residue.fixtures";
import {
  PDF_REGRESSION_CASES,
  PDF_REGRESSION_PHOTO,
  pdfRegressionPayload,
  pdfRegressionPhotos,
  type PdfRegressionCase,
} from "@/lib/pdf-regresija.fixtures";

const byId = (id: string) => PDF_REGRESSION_CASES.find((c) => c.id === id)!;

const SALES: [string, string, string, string, string][] = ["12.12.2022", "03.11.2022", "14.09.2022", "02.06.2022", "20.03.2022", "11.01.2022", "05.11.2021", "19.08.2021", "02.05.2021", "10.03.2021", "15.12.2020", "04.10.2020", "22.07.2020", "09.05.2020"].map(
  (d, i) => [d, i % 2 ? "Openlane" : "Autobid", `${128 - i} 500 km`, `${14 + i} 200 €`, "Pārdots"],
);

function longCase(): PdfRegressionCase {
  const c = byId("bmw-audits-pilns");
  return {
    ...c,
    id: "gars",
    dealer: {
      ...c.dealer!,
      works: Array.from({ length: 26 }, (_, i) => [`14.${String((i % 12) + 1).padStart(2, "0")}.${2017 + Math.floor(i / 6)}`, String(9000 + i * 4300), "BMW Niederlassung Bonn, DE-53113", c.dealer!.works![1 + (i % 4)]![3]]),
      comments: byId("gari-teksti").texts!.risks!,
    },
    autodna: { ...byId("pretruna-negadijumi").autodna, ...c.autodna },
    auctions: { photos: true, sales: SALES },
    texts: Object.fromEntries(Object.entries(byId("gari-teksti").texts!).map(([k, v]) => [k, `${v}\n\n${v}`])),
  };
}

const hexId = (prefix: string, n: number) => `${prefix}_${n.toString(16).padStart(24, "0")}`;

/** Cik foto ir paraugā `foto`: izsoļu arhīvs 3x13, sludinājums 25, ASV 1 + 7, dīleris 9, servisa / citi avoti 8. */
export const PDF_PRINT_PHOTO_COUNT = 89;

/** Īsta kļūda 23.12 bija tieši te: daudz dažādu proporciju foto vairākās galerijās (2 kolonnas, pilns platums, pielikums). */
function photoReportHtml(at: (i: number) => string): string {
  let i = 0;
  const group = (pre: string, n: number, title: string, urls: Map<string, string>) => {
    const photos = Array.from({ length: n }, () => {
      const id = hexId(`${pre}_ph`, i + 1);
      urls.set(id, at(i++));
      return { id };
    });
    return { id: hexId(`${pre}_phg`, i), title, photos };
  };
  const cc = new Map<string, string>();
  const la = new Map<string, string>();
  const asv = new Map<string, string>();
  const ar = new Map<string, string>();
  const sbp = new Map<string, string>();
  const p = pdfRegressionPayload({ ...byId("bmw-audits-pilns"), auctions: { sales: SALES.slice(0, 3) }, citi: [{ label: "Cits avots", comments: "Foto no cita avota" }] }) as unknown as Record<string, Record<string, unknown>>;
  const payload = {
    ...p,
    ccVinBlock: { ...p.ccVinBlock, photoGroups: SALES.slice(0, 3).map(([d, v]) => group("ih", 13, `${v} · ${d.split(".").reverse().join("-")}`, cc)) },
    listingAnalysis: { ...p.listingAnalysis, photoGroups: [group("la", 25, "Sludinājuma foto", la)] },
    asvBlock: { ...p.asvBlock, photoGroups: [group("asv", 1, "Viens foto", asv), group("asv", 7, "Pārējie foto", asv)] },
    autoRecordsBlock: { ...p.autoRecordsBlock, photoGroups: [group("ar", 9, "Dīlera foto", ar)] },
    citiAvoti: { sections: (p.citiAvoti!.sections as Record<string, unknown>[]).map((s) => ({ ...s, photoGroups: [group("sbp", 8, "Cita avota foto", sbp)] })) },
  };
  return buildClientReportDocumentHtml({
    payload: payload as unknown as Parameters<typeof buildClientReportDocumentHtml>[0]["payload"],
    lang: "lv",
    portfolio: [],
    pdfInsights: [],
    dateFmt: new Intl.DateTimeFormat(clientReportDateLocale("lv"), { dateStyle: "short", timeZone: "UTC" }),
    formatBytes: (n) => `${n} B`,
    ccVinPhotoDataUrls: cc,
    listingAnalysisPhotoDataUrls: la,
    asvPhotoDataUrls: asv,
    autoRecordsPhotoDataUrls: ar,
    sourceBlockPhotoDataUrls: sbp,
  });
}

export const PDF_PRINT_SAMPLES = ["iss", "videjs", "gars", "dileris", "business", "izsoles", "kritums", "maz-datu", "furgons", "foto", "arhivs"] as const;
export type PdfPrintSample = (typeof PDF_PRINT_SAMPLES)[number];

export function pdfPrintSampleHtml(sample: PdfPrintSample, photoSrc: string | ((i: number) => string) = PDF_REGRESSION_PHOTO): string {
  const at = typeof photoSrc === "string" ? () => photoSrc : photoSrc;
  const photo = at(0);
  if (sample === "foto") return photoReportHtml(at);
  if (sample === "arhivs") {
    const record = lvResidueAuctionRecord();
    const photos = Array.from({ length: 6 }, (_, i) => ({ id: `ih_ph_${String(i).padStart(24, "0")}`, auctionKey: `auto1:${record.id}`, date: "2026-10-07", site: "auto1" })) as unknown as AuctionArchivePhoto[];
    return buildAuctionArchivePdfHtml({
      summary: {
        vin: "WDC00000000000002",
        title: "Mercedes-Benz GLE 350 d",
        auctions: [{ key: `auto1:${record.id}`, date: "2026-10-07", platform: "AUTO1", country: "Vācija", km: 226760, priceEur: 12409, photos: 6 }],
        photoCount: 6,
        manualSources: [],
      },
      records: [record],
      photos,
      dataUrls: new Map(photos.map((p) => [p.id, photo])),
      translations: new Map(),
      marks: [],
      showPrices: true,
      lang: "lv",
    } as unknown as Parameters<typeof buildAuctionArchivePdfHtml>[0]);
  }
  const reg: Record<string, () => PdfRegressionCase> = {
    iss: () => byId("toyota-audits-latvija"),
    videjs: () => ({ ...byId("bmw-audits-pilns"), auctions: { photos: true, sales: SALES.slice(0, 2) } }),
    gars: longCase,
    dileris: () => byId("mercedes-dileris-ru-darbi"),
    business: () => byId("bmw-business"),
    kritums: () => byId("odometra-kritums"),
    furgons: () => byId("furgons-komercauto"),
    "maz-datu": () => byId("nekadu-datu"),
  };
  const c = sample === "izsoles" ? null : reg[sample]!();
  return buildClientReportDocumentHtml({
    payload: c ? pdfRegressionPayload(c) : lvResiduePayload({ measurements: true, auctions: true }),
    lang: "lv",
    portfolio: [],
    pdfInsights: [],
    dateFmt: new Intl.DateTimeFormat(clientReportDateLocale("lv"), { dateStyle: "short", timeZone: "UTC" }),
    formatBytes: (n) => `${n} B`,
    ccVinPhotoDataUrls: c ? pdfRegressionPhotos(c, photo) : new Map([0, 1, 2].map((n) => [`ih_ph_${n}`, photo] as [string, string])),
  });
}
