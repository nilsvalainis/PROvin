/**
 * Zināmais tulkojumu parāds (CI baseline). Jaunu ierakstu šeit nepievieno bez apzināta lēmuma.
 * Samazināt skaitu drīkst tikai kopā ar faktisku tulkojuma labojumu JSON failos.
 */
export const KNOWN_MESSAGE_QUALITY_DEBT_IDS = [
  "empty_value|ru|hero.json|Hero.h1Sludinajuma",
  "lv_residue|de|iriss.json|Iriss.videoTitle",
] as const;

export const KNOWN_MESSAGE_QUALITY_DEBT_COUNT = KNOWN_MESSAGE_QUALITY_DEBT_IDS.length;