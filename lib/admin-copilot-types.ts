/**
 * Admin Order Copilot — strukturētās darbības (negadījumi / nobraukums / serviss / RAW).
 */
import type { OutvinEquipmentLine, OutvinVehicleInfo } from "@/lib/outvin-dealer-types";
import type { LtabCertificate } from "@/lib/ltab-report-extract";

export const COPILOT_SOURCE_KEYS = [
  "csdd",
  "autodna",
  "carvertical",
  "carfax",
  "ltab",
  "auto_records",
  "cc_vin",
  "citi_avoti",
  "tjekbil",
  "finnik",
  "mnt_ee",
  "lkf_ee",
  "carinfo",
  "traficom_fi",
] as const;

export type CopilotSourceKey = (typeof COPILOT_SOURCE_KEYS)[number];

/** Copilot noklusējuma mērķa avoti (Nils 28.11): tikai dīlera dati. */
export const COPILOT_DEFAULT_SOURCES: readonly CopilotSourceKey[] = ["auto_records"];

export const VIN_REGISTRY_COPILOT_SOURCES = [
  "tjekbil",
  "finnik",
  "mnt_ee",
  "lkf_ee",
  "carinfo",
  "traficom_fi",
] as const;
export type VinRegistryCopilotSource = (typeof VIN_REGISTRY_COPILOT_SOURCES)[number];

export function isVinRegistryCopilotSource(v: string): v is VinRegistryCopilotSource {
  return (VIN_REGISTRY_COPILOT_SOURCES as readonly string[]).includes(v);
}

export type CopilotConfidence = "high" | "medium" | "low";

export type CopilotIncidentAction = {
  type: "upsert_incident";
  source: CopilotSourceKey;
  date: string;
  lossAmount: string;
  country: string;
  confidence: CopilotConfidence;
  note?: string;
};

export type CopilotMileageAction = {
  type: "upsert_mileage";
  source: CopilotSourceKey;
  date: string;
  odometer: string;
  country: string;
  confidence: CopilotConfidence;
  note?: string;
};

/**
 * Vispārīgs laikposma fakts, kas nav nobraukums/negadījums (piem. AutoDNA/CarVertical
 * vēsturiskā cena vai sludinājums ārvalstīs) - "Vēstures kopsavilkums" PDF lentē.
 * Tikai `autodna` / `carvertical` / `carfax`, jo tie ir vienīgie bloki ar `vehicleHistoryTimeline`.
 */
export type CopilotVehicleHistoryTimelineAction = {
  type: "upsert_vehicle_history_timeline_row";
  source: "autodna" | "carvertical" | "carfax";
  date: string;
  description: string;
  country: string;
  odometer?: string;
  /** Notikuma vieta un pārējie avota lauki (īpašnieka veids, dīlera cena, iepriekšējā valsts) - sk. CarVerticalTimelineRow. */
  location?: string;
  details?: string;
  confidence: CopilotConfidence;
  note?: string;
};

/** Darbības izcelsme (tikai servera pusē, AI to nedod). */
export type CopilotRowOrigin = "vendor" | "dealer";

/** Oficiālā dīlera „Servisa vēsture” — faktu rindas (datums + km + darbi). */
export type CopilotServiceHistoryAction = {
  type: "set_service_history";
  source: "auto_records";
  text: string;
  /**
   * Kas rindu ieteica: `vendor` = AutoDNA / CarVertical / Carfax atskaite, `dealer` = oficiālā dīlera izdruka.
   * Ja pasūtījumā ir dīlera API (OneAuto / CheckThisReg), `vendor` servisa rindas netiek ierakstītas (Nils 03.12).
   */
  origin?: CopilotRowOrigin;
  confidence: CopilotConfidence;
  note?: string;
};

/** OFICIĀLĀ DĪLERA DATI → „SERVISA UN REMONTU VĒSTURE” tabulas rinda. */
export type CopilotServiceWorkAction = {
  type: "upsert_service_work";
  source: "auto_records";
  date: string;
  odometer: string;
  /** Servisa punkts („Niederlassung Bonn BMW AG, Bonn”) — atsevišķa kolonna. */
  location: string;
  works: string;
  /**
   * Kas rindu ieteica: `vendor` = AutoDNA / CarVertical / Carfax atskaite, `dealer` = oficiālā dīlera izdruka.
   * Ja pasūtījumā ir dīlera API (OneAuto / CheckThisReg), `vendor` servisa rindas netiek ierakstītas (Nils 03.12).
   */
  origin?: CopilotRowOrigin;
  confidence: CopilotConfidence;
  note?: string;
};

/**
 * OFICIĀLĀ DĪLERA DATI — transporta informācijas lauki (VIN, dzinējs, ātrumkārba, krāsa,
 * interjērs, rūpnīcas kodi) no avotu atskaišu specifikācijas sadaļām.
 */
export type CopilotDealerVehicleInfoAction = {
  type: "set_dealer_vehicle_info";
  source: "auto_records";
  vehicleInfo: Partial<OutvinVehicleInfo>;
  /** Rūpnīcas komplektācija (tikai oficiālā dīlera izdrukas). */
  equipment?: OutvinEquipmentLine[];
  accidentCheck?: string;
  stolenCheck?: string;
  /**
   * `true` — oficiālā dīlera / rūpnīcas izdruka: šie lauki ir primārais avots un pārraksta
   * arī jau aizpildītās vērtības (piem. no AutoDNA vai CarVertical).
   */
  override?: boolean;
  /**
   * Kas rindu ieteica: `vendor` = AutoDNA / CarVertical / Carfax atskaite, `dealer` = oficiālā dīlera izdruka.
   * Ja pasūtījumā ir dīlera API (OneAuto / CheckThisReg), `vendor` servisa rindas netiek ierakstītas (Nils 03.12).
   */
  origin?: CopilotRowOrigin;
  confidence: CopilotConfidence;
  note?: string;
};

/** Būtiska papildu info → avota RAW žurnāls. */
export type CopilotAppendRawAction = {
  type: "append_raw";
  source: CopilotSourceKey;
  text: string;
  confidence: CopilotConfidence;
  note?: string;
};

/** tjekbil / mnt / lkf / car.info — īpašnieki, statusi, īsas piezīmes. */
export type CopilotRegistryFieldsAction = {
  type: "set_registry_fields";
  source: VinRegistryCopilotSource;
  ownersSummary: string;
  statusRecords: string;
  autoNotes: string;
  confidence: CopilotConfidence;
  note?: string;
};

/** LTAB OCTA izziņas strukturētā kopija + CSNg rindas (datums / summa / Latvija). */
export type CopilotLtabCertificateAction = {
  type: "set_ltab_certificate";
  source: "ltab";
  certificate: LtabCertificate;
  confidence: CopilotConfidence;
  note?: string;
};

/**
 * Teksta lauki, ko operators drīkst likt Copilotam iztīrīt. Apzināts allowlist:
 * viss, kas nav sarakstā, netiek dzēsts pat tad, ja modelis to pieprasa.
 */
export const COPILOT_CLEARABLE_FIELDS = [
  "comments",
  "rawUnprocessedData",
  "aiContextRaw",
  "pdfImportRaw",
  "serviceHistoryNotes",
  "oilChangeIntervalNotes",
  "ownersSummary",
  "statusRecords",
  "autoNotes",
] as const;

export type CopilotClearableField = (typeof COPILOT_CLEARABLE_FIELDS)[number];

export function isCopilotClearableField(v: string): v is CopilotClearableField {
  return (COPILOT_CLEARABLE_FIELDS as readonly string[]).includes(v);
}

/** BOJĀJUMU VĒSTURE — rindas dzēšana. Bez `lossAmount` dzēš visas rindas ar šo datumu. */
export type CopilotDeleteIncidentAction = {
  type: "delete_incident";
  source: CopilotSourceKey;
  date: string;
  lossAmount?: string;
  confidence: CopilotConfidence;
  note?: string;
};

/** NOBRAUKUMS — rindas dzēšana. Bez `odometer` dzēš visas rindas ar šo datumu. */
export type CopilotDeleteMileageAction = {
  type: "delete_mileage";
  source: CopilotSourceKey;
  date: string;
  odometer?: string;
  confidence: CopilotConfidence;
  note?: string;
};

/** SERVISA UN REMONTU VĒSTURE — rindas dzēšana. */
export type CopilotDeleteServiceWorkAction = {
  type: "delete_service_work";
  source: "auto_records";
  date: string;
  odometer?: string;
  confidence: CopilotConfidence;
  note?: string;
};

/** Teksta lauka iztīrīšana (komentāri, RAW, servisa vēsture u.c.). */
export type CopilotClearFieldAction = {
  type: "clear_field";
  source: CopilotSourceKey;
  field: CopilotClearableField;
  confidence: CopilotConfidence;
  note?: string;
};

export type CopilotAction =
  | CopilotIncidentAction
  | CopilotMileageAction
  | CopilotVehicleHistoryTimelineAction
  | CopilotServiceHistoryAction
  | CopilotServiceWorkAction
  | CopilotDealerVehicleInfoAction
  | CopilotAppendRawAction
  | CopilotRegistryFieldsAction
  | CopilotLtabCertificateAction
  | CopilotDeleteIncidentAction
  | CopilotDeleteMileageAction
  | CopilotDeleteServiceWorkAction
  | CopilotClearFieldAction;

export const COPILOT_DESTRUCTIVE_ACTION_TYPES = [
  "delete_incident",
  "delete_mileage",
  "delete_service_work",
  "clear_field",
] as const;

/**
 * Dzēšošās darbības nekad neizpildās automātiski. Tās prasa `allowDestructive`
 * apply slānī, ko uzstāda tikai operatora apstiprinājuma ceļš.
 */
export function isDestructiveCopilotAction(action: { type: string }): boolean {
  return (COPILOT_DESTRUCTIVE_ACTION_TYPES as readonly string[]).includes(action.type);
}

export type CopilotChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type CopilotAiResponse = {
  reply: string;
  actions: CopilotAction[];
  /** Ja avots nav skaidrs — īss jautājums operatoram. */
  clarificationNeeded: string;
};

export function isCopilotSourceKey(v: string): v is CopilotSourceKey {
  return (COPILOT_SOURCE_KEYS as readonly string[]).includes(v);
}

export type CopilotApplyMode = "auto" | "preview";

/** Noklusējums: priekšskatījums. Automātiska ierakstīšana tikai ar skaidru `auto`. */
export function parseCopilotApplyMode(raw: unknown): CopilotApplyMode {
  return typeof raw === "string" && raw.trim() === "auto" ? "auto" : "preview";
}

/* ------------------------------------------------------------------ */
/* Gudrais režīms: lauku priekšlikumi (raksta tikai pēc apstiprināšanas) */
/* ------------------------------------------------------------------ */

/** Audita teksta lauki (klienta PDF un iekšējie komentāri). */
export const COPILOT_AUDIT_FIELD_KEYS = [
  "iriss",
  "apskatesPlāns",
  "tehniskoRiskuAnalize",
  "cenasAtbilstiba",
  "internalComment",
  "mileageComment",
  "sourcesComparisonComment",
] as const;

export type CopilotAuditFieldKey = (typeof COPILOT_AUDIT_FIELD_KEYS)[number];

export const COPILOT_AUDIT_FIELD_LABELS: Record<CopilotAuditFieldKey, string> = {
  iriss: "3. Kopsavilkums",
  apskatesPlāns: "2. Ieteikumi klātienes apskatei",
  tehniskoRiskuAnalize: "1. Tehniskie riski",
  cenasAtbilstiba: "Cenas atbilstība",
  internalComment: "Bojājumu kopsavilkums",
  mileageComment: "Nobraukuma komentārs",
  sourcesComparisonComment: "Avotu salīdzinājums",
};

export function isCopilotAuditFieldKey(v: string): v is CopilotAuditFieldKey {
  return (COPILOT_AUDIT_FIELD_KEYS as readonly string[]).includes(v);
}

/**
 * Lauka priekšlikums no gudrā režīma. Nekad netiek ierakstīts automātiski:
 * UI rāda priekšskatījumu un raksta tikai pēc «Apstiprināt laukus».
 */
export type CopilotFieldProposal =
  | {
      kind: "source_field";
      /** Jebkurš avota bloks (arī csdd, tirgus, oneauto), izņemot listing_analysis. */
      source: string;
      field: string;
      value: string;
      previous: string;
      label: string;
    }
  | {
      kind: "audit_field";
      field: CopilotAuditFieldKey;
      value: string;
      previous: string;
      label: string;
    };

export type CopilotMode = "cheap" | "smart";

export function parseCopilotMode(raw: unknown): CopilotMode {
  return typeof raw === "string" && raw.trim() === "smart" ? "smart" : "cheap";
}
