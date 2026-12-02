/**
 * «Titulbilde» ar vienu klikšķi (Nils 02.12): jebkura pasūtījuma ielasītā bilde (izsoļu arhīvs, sludinājuma vēsture,
 * AutoDNA / CarVertical arhīvs, CheckCar, dīleris, ASV, negadījumi, sludinājuma foto) -> sludinājuma sadaļas
 * titulbilde (`listing_analysis.coverPhoto`), ko PDF liek titullapā. Bilde tiek nokopēta sludinājuma krātuvē
 * (jauns `la_ph_` id), avota bilde paliek savā vietā. `from` - avota bildes id (lai galerijā redzētu, kura ir titulbilde),
 * `manual` - Nila izvēle: PDF titullapā tā ir pirmajā vietā (pirms jaunākās izsoles foto).
 */

export type ListingCoverSourceStore = "listing_analysis" | "cc_vin" | "source_block" | "auto_records" | "asv" | "incident";

const STORE_BY_PREFIX: [RegExp, ListingCoverSourceStore][] = [
  [/^la_ph_[a-f0-9]{24}$/, "listing_analysis"],
  [/^ih_ph_[a-f0-9]{24}$/, "cc_vin"],
  [/^sbp_ph_[a-f0-9]{24}$/, "source_block"],
  [/^ar_ph_[a-f0-9]{24}$/, "auto_records"],
  [/^asv_ph_[a-f0-9]{24}$/, "asv"],
  [/^inc_ph_[a-f0-9]{24}$/, "incident"],
];

/** Kurā krātuvē ir bilde (pēc id priekšvārda); null - nezināms / nedrošs id. */
export function listingCoverSourceStore(photoId: string | null | undefined): ListingCoverSourceStore | null {
  const id = String(photoId ?? "").trim();
  for (const [re, store] of STORE_BY_PREFIX) if (re.test(id)) return store;
  return null;
}

/** Vai šī galerijas bilde ir pašreizējā titulbilde. */
export function isCurrentListingCover(cover: { id?: string; from?: string } | null | undefined, photoId: string): boolean {
  if (!cover || !photoId) return false;
  return cover.from === photoId || cover.id === photoId;
}

/** PDF titullapas uzraksts manuālai titulbildei: izsoļu arhīva bilde - «izsoles foto», citādi «sludinājuma foto». */
export function manualCoverPdfKind(from: string | null | undefined): "auction" | "listing" {
  return listingCoverSourceStore(from) === "cc_vin" ? "auction" : "listing";
}
