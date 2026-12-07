/** Bojājumu zonu identifikatori (bez silueta / parsēšanas loģikas - novērš importu ciklu). */

export type DamageZoneId =
  | "front"
  | "front_left"
  | "front_right"
  | "left"
  | "right"
  | "rear"
  | "rear_left"
  | "rear_right"
  | "roof";