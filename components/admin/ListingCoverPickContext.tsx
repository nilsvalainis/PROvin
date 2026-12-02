"use client";

import { createContext, useContext } from "react";

/**
 * «Titulbilde» poga galerijās: pašreizējā titulbilde un tās izvēle. Bez nodrošinātāja (piem. IRISS) poga nav redzama.
 */
export type ListingCoverPick = {
  /** Pašreizējā titulbilde (`la_ph_` id un avota bildes id). */
  cover: { id?: string; from?: string } | null;
  /** Bilde, kuru šobrīd kopē. */
  busyPhotoId: string | null;
  /** Bilde, kurai pēdējā izvēle neizdevās. */
  errorPhotoId: string | null;
  disabled: boolean;
  /** Uzliek bildi par titulbildi; atkārtots klikšķis uz pašreizējās - noņem. */
  pick: (photoId: string) => void;
};

export const ListingCoverPickContext = createContext<ListingCoverPick | null>(null);

export function useListingCoverPick(): ListingCoverPick | null {
  return useContext(ListingCoverPickContext);
}
