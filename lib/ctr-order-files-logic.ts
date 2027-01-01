/** Dīlera izdruku PDF pievienošana klienta e-pastam (Nils 01.01.2027, Audi RS5) - tīrā loģika. */

/** Tikai faila nosaukums - bez ceļiem. */
export function isSafeCtrFileName(name: string): boolean {
  return /^[\p{L}\p{N} ()._-]{1,90}\.pdf$/iu.test(name) && !name.includes("..");
}

/**
 * Pašas pievienojas tikai ražotāja servisa grāmatas izdrukas (VW grupa): tās ir klientam saprotamas.
 * Citas (darbnīcas iekšējās izdrukas) pievieno Nils ar roku.
 */
export function ctrFilesAutoAttach(formats: readonly string[]): boolean {
  return formats.length > 0 && formats.every((f) => f === "vag_service_record");
}
