import { describe, expect, it } from "vitest";

import { listingCoverFromRaw, parseListingCoverPhoto } from "@/lib/listing-analysis-photo-types";
import { isCurrentListingCover, listingCoverSourceStore, manualCoverPdfKind } from "@/lib/listing-cover-photo";

const hex = (c: string) => c.repeat(24);

describe("Titulbilde ar vienu klikšķi", () => {
  it("krātuve pēc bildes id (visas pasūtījuma galerijas)", () => {
    expect(listingCoverSourceStore(`ih_ph_${hex("a")}`)).toBe("cc_vin");
    expect(listingCoverSourceStore(`sbp_ph_${hex("b")}`)).toBe("source_block");
    expect(listingCoverSourceStore(`ar_ph_${hex("c")}`)).toBe("auto_records");
    expect(listingCoverSourceStore(`asv_ph_${hex("d")}`)).toBe("asv");
    expect(listingCoverSourceStore(`inc_ph_${hex("e")}`)).toBe("incident");
    expect(listingCoverSourceStore(`la_ph_${hex("f")}`)).toBe("listing_analysis");
    expect(listingCoverSourceStore("ih_ph_../../x")).toBeNull();
    expect(listingCoverSourceStore("")).toBeNull();
  });

  it("pašreizējā titulbilde pēc avota vai paša id", () => {
    const cover = { id: `la_ph_${hex("1")}`, from: `ih_ph_${hex("2")}` };
    expect(isCurrentListingCover(cover, `ih_ph_${hex("2")}`)).toBe(true);
    expect(isCurrentListingCover(cover, `la_ph_${hex("1")}`)).toBe(true);
    expect(isCurrentListingCover(cover, `ih_ph_${hex("3")}`)).toBe(false);
    expect(isCurrentListingCover(null, `ih_ph_${hex("2")}`)).toBe(false);
  });

  it("PDF uzraksts: izsoļu arhīvs - izsoles foto, citādi sludinājuma foto", () => {
    expect(manualCoverPdfKind(`ih_ph_${hex("2")}`)).toBe("auction");
    expect(manualCoverPdfKind(`sbp_ph_${hex("2")}`)).toBe("listing");
    expect(manualCoverPdfKind(undefined)).toBe("listing");
  });

  it("saglabāšana: avots un Nila izvēle paliek, nederīgais izkrīt", () => {
    const id = `la_ph_${hex("1")}`;
    expect(parseListingCoverPhoto({ id, from: `ih_ph_${hex("2")}`, manual: true })).toEqual({ id, from: `ih_ph_${hex("2")}`, manual: true });
    expect(parseListingCoverPhoto({ id, from: "javascript:x", manual: "yes" })).toEqual({ id });
    expect(listingCoverFromRaw(null)).toBeNull();
    expect(listingCoverFromRaw(undefined)).toBeUndefined();
  });
});
