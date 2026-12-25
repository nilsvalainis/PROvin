import { describe, expect, it } from "vitest";

import { compactListingPhotoText, listingPhotoFindingSentences, listingPhotoKeepsFindings } from "@/lib/listing-photo-length";

const LONG_CLEAN =
  "Virsbūves stāvoklis\nAttēlos virsbūve ir spīdīga un bez acīmredzamiem defektiem. Spraugas izskatās vienādas.\n\nSalons\nSēdekļi un stūre ir ar vecumam atbilstošu nolietojumu. Redzama panorāmas lūka.";
const LONG_DAMAGE =
  "Virsbūves stāvoklis\nAttēlos virsbūve ir spīdīga. Uz kreisā sliekšņa redzama rūsa.\n\nSalons\nSēdekļi ir ar nolietojumu. Aizmugurējā bamperī redzams skrāpējums. Redzama panorāmas lūka.";

describe("AI foto analīze: 1-2 teikumi", () => {
  it("īsākais variants pazaudē atradumu vai pusi - paliek sākotnējie veselie teikumi ar visiem atradumiem", () => {
    const both = "Uz kreisā sliekšņa redzama rūsa. Aizmugurējā bamperī redzams skrāpējums.";
    for (const bad of ["Virsbūve ir kopta. Salonā nolietojums.", "Redzama rūsa un skrāpējums.", "Uz labā sliekšņa redzama rūsa. Aizmugurējā bamperī skrāpējums."]) {
      expect(compactListingPhotoText(LONG_DAMAGE, bad)).toBe(both);
    }
    const short = "Uz kreisā sliekšņa redzama rūsa, bet aizmugurējā bamperī - skrāpējums. Salonā redzams nolietojums.";
    expect(compactListingPhotoText(LONG_DAMAGE, short)).toBe(short);
  });

  it("bez atradumiem - pirmie divi veselie teikumi", () => {
    expect(compactListingPhotoText(LONG_CLEAN, null)).toBe("Attēlos virsbūve ir spīdīga un bez acīmredzamiem defektiem. Spraugas izskatās vienādas.");
  });

  it("trīs atradumi netiek nogriezti līdz diviem", () => {
    const t = "Uz jumta ir krusas pēdas. Priekšējais stikls ir ieplaisājis. Kreisais spogulis ir salauzts.";
    expect(compactListingPhotoText(t, null)).toBe(t);
  });

  it("noliegums, vispārīgas frāzes un datu bāzu ieraksti nav redzams bojājums", () => {
    for (const s of [
      "Bez skrāpējumiem, plaisām un rūsas.",
      "Nav redzami skrāpējumi, plaisas vai rūsa.",
      "Datos fiksēts neliels bojājums priekšējā bamperī 2019. gadā.",
      "Virsbūve bez acīmredzamiem defektiem.",
    ]) expect(listingPhotoFindingSentences(s), s).toEqual([]);
    expect(listingPhotoFindingSentences("Bez lieliem defektiem, taču uz kreisā sliekšņa redzama rūsa.")).toHaveLength(1);
    expect(listingPhotoKeepsFindings("Uz kreisā sliekšņa redzama rūsa.", "Rūsas uz kreisā sliekšņa nav.")).toBe(false);
  });
});
