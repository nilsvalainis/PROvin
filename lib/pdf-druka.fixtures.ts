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

export const PDF_PRINT_SAMPLES = ["iss", "videjs", "gars", "dileris", "business", "izsoles", "kritums", "maz-datu", "furgons", "arhivs"] as const;
export type PdfPrintSample = (typeof PDF_PRINT_SAMPLES)[number];

export function pdfPrintSampleHtml(sample: PdfPrintSample, photo = PDF_REGRESSION_PHOTO): string {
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
