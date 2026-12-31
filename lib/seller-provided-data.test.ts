import { describe, expect, it } from "vitest";
import {
  emptyListingAnalysisBlock,
  listingAnalysisToPlainText,
  mergeSourceBlocksWithDefaults,
  SELLER_RECORDS_AI_NOTE,
  SELLER_RECORDS_NOTE_LV,
  type ListingAnalysisBlockState,
} from "@/lib/admin-source-blocks";
import { buildUnifiedMileageTableHtml } from "@/lib/client-report-html";
import { collectSellerMileageRows, collectUnifiedMileageRows } from "@/lib/unified-mileage";

/** 31.12 (Nils): pārdevēja iesniegtie dati - «Sludinājuma analīzē», PDF pelēki, tikai salīdzināšanai. */
const listing: ListingAnalysisBlockState = {
  ...emptyListingAnalysisBlock(),
  sellerRecords: [
    { date: "10.09.2020", odometer: "137670", country: "Vācija", works: "Zobsiksna" },
    { date: "25.03.2024", odometer: "90000", country: "Vācija", works: "Eļļa" },
  ],
  sellerRecordsNote: "Pretrunu nav.",
};
const csddForm = {
  mileageHistory: [
    { date: "08.10.2025", odometer: "201063", country: "Vācija" },
    { date: "01.10.2021", odometer: "149772", country: "Vācija" },
    { date: "10.07.2019", odometer: "122210", country: "Vācija" },
  ],
} as never;

describe("pārdevēja iesniegtie dati", () => {
  it("nav kopējās nobraukuma rindās, bet ir pieejami atsevišķi", () => {
    expect(collectUnifiedMileageRows({ csddForm })).toHaveLength(3);
    expect(collectSellerMileageRows(listing).map((r) => r.odometer.replace(/\D/g, ""))).toEqual(["137670", "90000"]);
    expect(collectSellerMileageRows(emptyListingAnalysisBlock())).toEqual([]);
    expect(collectSellerMileageRows(null)).toEqual([]);
  });

  it("PDF: pelēkas rindas, apzīmējums un punkti; zemāks rādījums nav kritums", () => {
    const html = buildUnifiedMileageTableHtml({ csddForm, listingAnalysis: listing });
    expect(html.match(/pdf-mh-row--seller/g)).toHaveLength(2);
    expect(html.match(/pdf-mh-seller-pt/g)).toHaveLength(2);
    expect(html).toContain("pārdevēja iesniegts, oficiāli nav apstiprināts");
    expect(html).not.toContain("pdf-mh-row--drop");
    expect(html).not.toContain("pdf-mh-alert-wrap");
    expect(buildUnifiedMileageTableHtml({ csddForm })).not.toContain("seller");
  });

  it("ieraksti saglabājas, vecos datos lauka nav, AI saņem atrunu", () => {
    const parsed = mergeSourceBlocksWithDefaults({ listing_analysis: listing }).listing_analysis;
    expect(parsed.sellerRecords).toEqual(listing.sellerRecords);
    expect(parsed.sellerRecordsNote).toBe("Pretrunu nav.");
    expect("sellerRecords" in mergeSourceBlocksWithDefaults({}).listing_analysis).toBe(false);
    expect(listingAnalysisToPlainText(parsed)).toContain(SELLER_RECORDS_AI_NOTE);
    expect(listingAnalysisToPlainText(emptyListingAnalysisBlock())).toBe("");
    expect(SELLER_RECORDS_NOTE_LV).not.toMatch(/[–—]/);
  });
});
