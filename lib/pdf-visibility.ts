/**
 * Admin darba zonas iestatījumi: kuri bloki iekļauti klienta PDF (noklusējums - visi ieslēgti).
 */

import { isPartnerHighlightAdminOrder } from "@/lib/b2b-partner-orders";
import {
  normalizePdfFieldToggles,
  normalizePdfFieldValues,
  type PdfFieldToggles,
  type PdfFieldValues,
} from "@/lib/pdf-field-toggles";

/** e.csdd papildu bloki klienta PDF (23.11.2026) - pēc noklusējuma izslēgti visos režīmos. */
export const CSDD_PDF_BLOK_KEYS = [
  "csddPdfWarnings",
  "csddPdfRestrictions",
  "csddPdfMeasurements",
  "csddPdfTaAnalysis",
] as const;
export type CsddPdfBlokKey = (typeof CSDD_PDF_BLOK_KEYS)[number];
export type CsddPdfBlokiFlags = Record<CsddPdfBlokKey, boolean>;

export const CSDD_PDF_BLOKI_OFF: CsddPdfBlokiFlags = {
  csddPdfWarnings: false,
  csddPdfRestrictions: false,
  csddPdfMeasurements: false,
  csddPdfTaAnalysis: false,
};

export type PdfVisibilitySettings = {
  payment: boolean;
  vehicle: boolean;
  client: boolean;
  notes: boolean;
  portfolio: boolean;
  alerts: boolean;
  /** Apvienotā „NOBRAUKUMA VĒSTURE” zona (visi avoti, kas atļauti atsevišķi). */
  unifiedMileage: boolean;
  /** CSDD rindas apvienotajā nobraukuma tabulā (CSDD strukturētie lauki var būt ieslēgti atsevišķi). */
  csddMileageTable: boolean;
  unifiedIncidents: boolean;
  csdd: boolean;
  autodna: boolean;
  carvertical: boolean;
  carfax: boolean;
  auto_records: boolean;
  oneauto: boolean;
  cc_vin: boolean;
  asv: boolean;
  tjekbil: boolean;
  finnik: boolean;
  mnt_ee: boolean;
  lkf_ee: boolean;
  carinfo: boolean;
  traficom_fi: boolean;
  ltab: boolean;
  citi_avoti: boolean;
  sludinajums: boolean;
  iriss: boolean;
  /** PDF: Tehnisko risku analīze. */
  irissTechnicalRisks: boolean;
  /** PDF: Ieteikumi. */
  irissInspection: boolean;
  /** PDF: Kopsavilkums. */
  irissSummary: boolean;
  /** NOBRAUKUMA VĒSTURES KOMENTĀRS zem nobraukuma grafika. */
  mileageComment: boolean;
  /** BOJĀJUMU VĒSTURES KOPSAVILKUMS zem negadījumu kartītēm. */
  incidentsSummary: boolean;
  /** Negadījuma fotogrāfijas PDF. */
  incidentPhotos: boolean;
  /** OFICIĀLĀ DĪLERA DATI: eļļas maiņas intervālu tabula un komentārs. Noklusējums: rādīt. */
  autoRecordsOilInterval: boolean;
  /** OFICIĀLĀ DĪLERA DATI: aprīkojums / komplektācija. Noklusējums: rādīt. */
  autoRecordsEquipment: boolean;
  /** «Izvilkums» (25.11): ūdenszīme, kājenes piezīme, produkta vārds. Nav lauka = izslēgts. */
  izvilkums?: boolean;
  /**
   * Lauku / rindu PDF slēdži avotu blokos (02.12.2026, `lib/pdf-field-toggles.ts`).
   * Tikai atšķirības no noklusējuma; nav lauka = viss pēc noklusējuma.
   */
  fields?: PdfFieldToggles;
  /** Admina vērtību labojumi API / PDF ielasītiem laukiem (02.12.2026); oriģināls paliek avota datos. */
  values?: PdfFieldValues;
} & CsddPdfBlokiFlags;

const IRISS_SUBSECTIONS_ON = {
  irissTechnicalRisks: true,
  irissInspection: true,
  irissSummary: true,
  mileageComment: true,
  incidentsSummary: true,
  incidentPhotos: true,
} as const;

const IRISS_BLOCK_OFF = {
  irissTechnicalRisks: false,
  irissInspection: false,
  irissSummary: false,
} as const;

/** Tikai OFICIĀLĀ DĪLERA DATI. Netiek merģēts caur `mergePdfVisibility` (tas piespiedu kārtā ieslēdz hubu). */
export const DEALER_ONLY_PDF_VISIBILITY: PdfVisibilitySettings = {
  payment: false,
  vehicle: false,
  client: false,
  notes: false,
  portfolio: false,
  alerts: false,
  unifiedMileage: false,
  csddMileageTable: false,
  unifiedIncidents: false,
  csdd: false,
  autodna: false,
  carvertical: false,
  carfax: false,
  auto_records: true,
  oneauto: true,
  cc_vin: false,
  asv: false,
  tjekbil: false,
  finnik: false,
  mnt_ee: false,
  lkf_ee: false,
  carinfo: false,
  traficom_fi: false,
  ltab: false,
  citi_avoti: false,
  sludinajums: false,
  iriss: false,
  ...IRISS_BLOCK_OFF,
  mileageComment: false,
  incidentsSummary: false,
  incidentPhotos: false,
  autoRecordsOilInterval: true,
  autoRecordsEquipment: true,
  ...CSDD_PDF_BLOKI_OFF,
};

/** Tikai ASV vēsture - atsevišķs produkts / PROVIN BUSINESS US atskaite. */
export const ASV_ONLY_PDF_VISIBILITY: PdfVisibilitySettings = {
  payment: false,
  vehicle: false,
  client: false,
  notes: false,
  portfolio: false,
  alerts: true,
  unifiedMileage: true,
  csddMileageTable: false,
  unifiedIncidents: true,
  csdd: false,
  autodna: false,
  carvertical: false,
  carfax: false,
  auto_records: false,
  oneauto: false,
  cc_vin: false,
  asv: true,
  tjekbil: false,
  finnik: false,
  mnt_ee: false,
  lkf_ee: false,
  carinfo: false,
  traficom_fi: false,
  ltab: false,
  citi_avoti: false,
  sludinajums: false,
  iriss: false,
  ...IRISS_BLOCK_OFF,
  mileageComment: true,
  incidentsSummary: true,
  incidentPhotos: true,
  autoRecordsOilInterval: true,
  autoRecordsEquipment: true,
  ...CSDD_PDF_BLOKI_OFF,
};

/**
 * MINI (39,99 €): AutoDNA / CarVertical / oficiālā dīlera nav iekļauti cenā.
 * Pēc noklusējuma izslēgti; operators var ieslēgt manuāli.
 */
export const MINI_DEFAULT_PDF_VISIBILITY: PdfVisibilitySettings = {
  payment: true,
  vehicle: true,
  client: true,
  notes: true,
  portfolio: true,
  alerts: true,
  unifiedMileage: true,
  csddMileageTable: true,
  unifiedIncidents: true,
  csdd: true,
  autodna: false,
  carvertical: false,
  carfax: false,
  auto_records: false,
  oneauto: false,
  cc_vin: true,
  asv: false,
  tjekbil: true,
  finnik: true,
  mnt_ee: true,
  lkf_ee: true,
  carinfo: true,
  traficom_fi: true,
  ltab: true,
  citi_avoti: true,
  sludinajums: true,
  iriss: true,
  ...IRISS_SUBSECTIONS_ON,
  autoRecordsOilInterval: true,
  autoRecordsEquipment: true,
  ...CSDD_PDF_BLOKI_OFF,
};

export function isMiniPdfVisibilityOrder(args: {
  checkoutLine?: string | null;
  amountTotalCents?: number | null;
}): boolean {
  const line = (args.checkoutLine ?? "").trim().toLowerCase();
  if (line === "mini" || line === "plus" || line === "listing_filter") return true;
  return args.amountTotalCents === 3999;
}

/** Partneru VIN darbi: PDF nenes maksājuma summu / statusu. */
export function isB2bClientPdfVisibilityOrder(args: {
  checkoutLine?: string | null;
  partnerId?: string | null;
  partnerCompanyName?: string | null;
  notes?: string | null;
}): boolean {
  if (isPartnerHighlightAdminOrder(args)) return true;
  return (args.checkoutLine ?? "").trim().toLowerCase() === "business";
}

export type PdfVisibilityOrderArgs = {
  checkoutLine?: string | null;
  amountTotalCents?: number | null;
  partnerId?: string | null;
  partnerCompanyName?: string | null;
  notes?: string | null;
};

export function applyOrderPdfVisibilityDefaults(
  vis: PdfVisibilitySettings,
  args: PdfVisibilityOrderArgs,
): PdfVisibilitySettings {
  if (!isB2bClientPdfVisibilityOrder(args)) return vis;
  if (vis.payment === false) return vis;
  return { ...vis, payment: false };
}

export function defaultPdfVisibilityForOrder(args: PdfVisibilityOrderArgs): PdfVisibilitySettings {
  const base = isMiniPdfVisibilityOrder(args)
    ? { ...MINI_DEFAULT_PDF_VISIBILITY }
    : { ...DEFAULT_PDF_VISIBILITY };
  return applyOrderPdfVisibilityDefaults(base, args);
}

export const DEFAULT_PDF_VISIBILITY: PdfVisibilitySettings = {
  payment: true,
  vehicle: true,
  client: true,
  notes: true,
  portfolio: true,
  alerts: true,
  unifiedMileage: true,
  csddMileageTable: true,
  unifiedIncidents: true,
  csdd: true,
  autodna: true,
  carvertical: true,
  carfax: true,
  auto_records: true,
  oneauto: true,
  cc_vin: true,
  asv: true,
  tjekbil: true,
  finnik: true,
  mnt_ee: true,
  lkf_ee: true,
  carinfo: true,
  traficom_fi: true,
  ltab: true,
  citi_avoti: true,
  sludinajums: true,
  iriss: true,
  ...IRISS_SUBSECTIONS_ON,
  autoRecordsOilInterval: true,
  autoRecordsEquipment: true,
  ...CSDD_PDF_BLOKI_OFF,
};

function isBool(v: unknown): v is boolean {
  return typeof v === "boolean";
}

/** Saglabāta JSON / daļēji objekti - saplūst ar noklusējumu. */
export function mergePdfVisibility(raw: unknown): PdfVisibilitySettings {
  const d = DEFAULT_PDF_VISIBILITY;
  if (!raw || typeof raw !== "object") return { ...d };
  const o = raw as Record<string, unknown>;
  return {
    payment: isBool(o.payment) ? o.payment : d.payment,
    vehicle: isBool(o.vehicle) ? o.vehicle : d.vehicle,
    client: isBool(o.client) ? o.client : d.client,
    notes: isBool(o.notes) ? o.notes : d.notes,
    portfolio: isBool(o.portfolio) ? o.portfolio : d.portfolio,
    alerts: isBool(o.alerts) ? o.alerts : d.alerts,
    /**
     * Vēstures kopsavilkums / NOBRAUKUMA VĒSTURE / BOJĀJUMU VĒSTURE vienmēr
     * drukājas, ja datos ir rindas. Saglabāts `false` (CSDD soļa ķekši pie
     * nereģistrēta importa) vairs nedrīkst izdzēst AutoDNA/CarVertical/dīlera vēsturi.
     */
    unifiedMileage: d.unifiedMileage,
    csddMileageTable: isBool(o.csddMileageTable) ? o.csddMileageTable : d.csddMileageTable,
    unifiedIncidents: d.unifiedIncidents,
    csdd: isBool(o.csdd) ? o.csdd : d.csdd,
    autodna: isBool(o.autodna) ? o.autodna : d.autodna,
    carvertical: isBool(o.carvertical) ? o.carvertical : d.carvertical,
    carfax: isBool(o.carfax) ? o.carfax : d.carfax,
    auto_records: isBool(o.auto_records) ? o.auto_records : d.auto_records,
    oneauto: isBool(o.oneauto) ? o.oneauto : d.oneauto,
    cc_vin: isBool(o.cc_vin) ? o.cc_vin : d.cc_vin,
    asv: isBool(o.asv) ? o.asv : d.asv,
    tjekbil: isBool(o.tjekbil) ? o.tjekbil : d.tjekbil,
    finnik: isBool(o.finnik) ? o.finnik : d.finnik,
    mnt_ee: isBool(o.mnt_ee) ? o.mnt_ee : d.mnt_ee,
    lkf_ee: isBool(o.lkf_ee) ? o.lkf_ee : d.lkf_ee,
    carinfo: isBool(o.carinfo) ? o.carinfo : d.carinfo,
    traficom_fi: isBool(o.traficom_fi) ? o.traficom_fi : d.traficom_fi,
    ltab: isBool(o.ltab) ? o.ltab : d.ltab,
    citi_avoti: isBool(o.citi_avoti) ? o.citi_avoti : d.citi_avoti,
    sludinajums: isBool(o.sludinajums) ? o.sludinajums : d.sludinajums,
    iriss: isBool(o.iriss) ? o.iriss : d.iriss,
    irissTechnicalRisks: inheritIrissSubsection(o, "irissTechnicalRisks", d.irissTechnicalRisks),
    irissInspection: inheritIrissSubsection(o, "irissInspection", d.irissInspection),
    irissSummary: inheritIrissSubsection(o, "irissSummary", d.irissSummary),
    mileageComment: isBool(o.mileageComment) ? o.mileageComment : d.mileageComment,
    incidentsSummary: isBool(o.incidentsSummary) ? o.incidentsSummary : d.incidentsSummary,
    incidentPhotos: isBool(o.incidentPhotos) ? o.incidentPhotos : d.incidentPhotos,
    autoRecordsOilInterval: isBool(o.autoRecordsOilInterval)
      ? o.autoRecordsOilInterval
      : d.autoRecordsOilInterval,
    autoRecordsEquipment: isBool(o.autoRecordsEquipment)
      ? o.autoRecordsEquipment
      : d.autoRecordsEquipment,
    csddPdfWarnings: o.csddPdfWarnings === true,
    csddPdfRestrictions: o.csddPdfRestrictions === true,
    csddPdfMeasurements: o.csddPdfMeasurements === true,
    csddPdfTaAnalysis: o.csddPdfTaAnalysis === true,
    izvilkums: o.izvilkums === true,
    ...(() => {
      const fields = normalizePdfFieldToggles(o.fields);
      return fields ? { fields } : {};
    })(),
    ...(() => {
      const values = normalizePdfFieldValues(o.values);
      return values ? { values } : {};
    })(),
  };
}

function inheritIrissSubsection(
  o: Record<string, unknown>,
  key: "irissTechnicalRisks" | "irissInspection" | "irissSummary",
  fallback: boolean,
): boolean {
  if (isBool(o[key])) return o[key];
  if (isBool(o.iriss)) return o.iriss;
  return fallback;
}
