import { describe, expect, it } from "vitest";
import {
  citiAvotiToPlainText,
  emptyCitiAvotiSection,
  mergeSourceBlocksWithDefaults,
  SELLER_PROVIDED_AI_NOTE,
  SELLER_PROVIDED_NOTE_LV,
  type CitiAvotiBlockState,
} from "@/lib/admin-source-blocks";
import { buildUnifiedMileageTableHtml } from "@/lib/client-report-html";
import { collectSellerProvidedMileageRows, collectUnifiedMileageRows } from "@/lib/unified-mileage";

/** 31.12 (Nils): pārdevēja iesniegtie dati PDF pelēki, tikai salīdzināšanai, aprēķinos neskaitās. */
const seller = (sellerProvided: boolean): CitiAvotiBlockState => ({
  sections: [
    {
      ...emptyCitiAvotiSection(),
      label: "Pārdevēja dokumenti",
      serviceHistory: [
        { date: "10.09.2020", odometer: "137670", country: "Vācija" },
        { date: "25.03.2024", odometer: "90000", country: "Vācija" },
      ],
      comments: "Zobsiksnas maiņa.",
      ...(sellerProvided ? { sellerProvided: true } : {}),
    },
  ],
});
const csddForm = {
  mileageHistory: [
    { date: "08.10.2025", odometer: "201063", country: "Vācija" },
    { date: "01.10.2021", odometer: "149772", country: "Vācija" },
    { date: "10.07.2019", odometer: "122210", country: "Vācija" },
  ],
} as never;

describe("pārdevēja iesniegtie dati", () => {
  it("neietekmē kopējās nobraukuma rindas, bet ir pieejami atsevišķi", () => {
    expect(collectUnifiedMileageRows({ csddForm, citiAvotiBlock: seller(true) })).toHaveLength(3);
    expect(collectUnifiedMileageRows({ csddForm, citiAvotiBlock: seller(false) })).toHaveLength(5);
    expect(collectSellerProvidedMileageRows(seller(true)).map((r) => r.odometer.replace(/\D/g, ""))).toEqual(["137670", "90000"]);
    expect(collectSellerProvidedMileageRows(seller(false))).toEqual([]);
  });

  it("PDF: pelēkas rindas, apzīmējums un punkti; zemāks rādījums nav kritums", () => {
    const html = buildUnifiedMileageTableHtml({ csddForm, citiAvotiBlock: seller(true) });
    expect(html.match(/pdf-mh-row--seller/g)).toHaveLength(2);
    expect(html.match(/pdf-mh-seller-pt/g)).toHaveLength(2);
    expect(html).toContain("pārdevēja iesniegts, oficiāli nav apstiprināts");
    expect(html).not.toContain("pdf-mh-row--drop");
    expect(html).not.toContain("pdf-mh-alert-wrap");
    const plain = buildUnifiedMileageTableHtml({ csddForm });
    expect(plain).not.toContain("seller");
  });

  it("atzīme saglabājas un AI saņem atrunu", () => {
    const parsed = mergeSourceBlocksWithDefaults({ citi_avoti: seller(true) } as never);
    expect(parsed.citi_avoti.sections[0]!.sellerProvided).toBe(true);
    expect(citiAvotiToPlainText(parsed.citi_avoti)).toContain(SELLER_PROVIDED_AI_NOTE);
    expect(citiAvotiToPlainText(seller(false))).not.toContain("PĀRDEVĒJA");
    expect(SELLER_PROVIDED_NOTE_LV).not.toMatch(/[–—]/);
  });
});
