/** Aprīkojuma PDF tipi (bez klasifikācijas loģikas - kopīgi ar OEM build sheet). */

export type EquipmentGroupId = "safety" | "comfort" | "media" | "drive" | "other";

export type EquipmentFeatureId =
  | "sport"
  | "roof"
  | "lights"
  | "cruise"
  | "assist"
  | "hud"
  | "audio"
  | "camera360"
  | "suspension"
  | "awd"
  | "tow"
  | "seatsPremium"
  | "powerDoors"
  | "navigation"
  | "leather"
  | "climate"
  | "camera"
  | "parking"
  | "gearbox"
  | "keyless"
  | "seatHeat"
  | "alloys"
  | "cruiseBasic";

/** Admina manuālā izcelšana: «on» - vienmēr svarīgajā, «off» - nekad; nav - automātiski. */
export type EquipmentHighlightOverride = "on" | "off";