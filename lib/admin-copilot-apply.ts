/**
 * Piemēro Order Copilot darbības WorkspaceSourceBlocks (serveris + klients).
 */
import {
  emptyLtabRow,
  emptyAutoRecordsServiceRow,
  emptyCitiAvotiSection,
  emptyVendorAvotuBlock,
  emptyVinRegistryIncidentRow,
  emptyVinRegistryMileageRow,
  ltabRowHasData,
  mergeSourceBlocksWithDefaults,
  repairVinRegistryBlock,
  sortVinRegistryMileage,
  vinRegistryIncidentRowHasData,
  vinRegistryMileageRowHasData,
  type LtabIncidentRow,
  type WorkspaceSourceBlocks,
  type VendorAvotuBlockState,
  type LtabBlockState,
  type AutoRecordsBlockState,
  type CitiAvotiBlockState,
  type CitiAvotiSectionState,
  type VinRegistryBlockState,
  type VinRegistryIncidentRow,
  type VinRegistryMileageRow,
} from "@/lib/admin-source-blocks";
import {
  ADMIN_MILEAGE_PASTE_RAW_MAX_LEN,
  ADMIN_PDF_IMPORT_RAW_MAX_LEN,
  ADMIN_RAW_UNPROCESSED_MAX_LEN,
} from "@/lib/admin-raw-field-limits";
import { clipAiContextRaw } from "@/lib/admin-ai-context-raw";
import {
  autoRecordsMileageRowHasData,
  formatAutoRecordsDateForOutput,
  formatSourceDatePreservingMonth,
  normalizeAutoRecordsOdometer,
  sortAutoRecordsDescending,
  type AutoRecordsServiceRow,
} from "@/lib/auto-records-paste-parse";
import { vendorTimelineRowDefaultInPdf, type CarVerticalTimelineRow } from "@/lib/carvertical-pdf-parse";
import { normalizeCountryNameLv } from "@/lib/country-names-lv";
import { sanitizeVinRegistryClientText } from "@/lib/vin-registry-client-text";
import {
  ltabCertificateHasContent,
  ltabCertificateToIncidentRows,
  type LtabCertificate,
} from "@/lib/ltab-report-extract";
import { csddFuelOverrideForVendor, sanitizeDealerVehicleInfo, toDealerVehicleInfoEnglish } from "@/lib/dealer-vehicle-info-en";
import { normalizeLossAmountEurDisplay } from "@/lib/loss-amount-format";
import {
  emptyOutvinDealerReport,
  outvinEquipmentLineHasData,
  OUTVIN_VEHICLE_INFO_ROWS,
  type OutvinEquipmentLine,
  type OutvinVehicleInfo,
} from "@/lib/outvin-dealer-types";
import { mergeServiceHistoryFieldText } from "@/lib/vendor-service-history";
import {
  dealerApiServiceEvents,
  hasDealerApiData,
  hasDealerApiServiceHistory,
  matchDealerApiServiceEvent,
} from "@/lib/dealer-api-service-priority";
import {
  autoRecordsServiceWorkRowHasData,
  autoRecordsServiceWorkRowsToPlainText,
  emptyAutoRecordsServiceWorkRow,
  mergeAutoRecordsServiceWorkRow,
  type AutoRecordsServiceWorkRow,
} from "@/lib/auto-records-service-works";
import {
  ccVinDamageRowHasData,
  emptyCcVinDamageRow,
  emptyCcVinMileageRow,
  type CcVinBlockState,
  type CcVinDamageRow,
} from "@/lib/cc-vin-report";
import type {
  CopilotAction,
  CopilotAppendRawAction,
  CopilotClearableField,
  CopilotClearFieldAction,
  CopilotConfidence,
  CopilotDealerVehicleInfoAction,
  CopilotDeleteIncidentAction,
  CopilotDeleteMileageAction,
  CopilotIncidentAction,
  CopilotMileageAction,
  CopilotRegistryFieldsAction,
  CopilotServiceHistoryAction,
  CopilotSourceKey,
  CopilotVehicleHistoryTimelineAction,
} from "@/lib/admin-copilot-types";
import {
  isCopilotSourceKey,
  isDestructiveCopilotAction,
  isVinRegistryCopilotSource,
} from "@/lib/admin-copilot-types";

export type CopilotApplyResult = {
  sourceBlocks: WorkspaceSourceBlocks;
  applied: CopilotAction[];
  skipped: { action: CopilotAction; reason: string }[];
  changedKeys: CopilotSourceKey[];
};

function normalizeIncidentRow(a: CopilotIncidentAction): LtabIncidentRow | null {
  const csngDate = formatSourceDatePreservingMonth(a.date.trim());
  const rawLoss = a.lossAmount.trim();
  const lossAmount = normalizeLossAmountEurDisplay(rawLoss) || rawLoss;
  const incidentNo = normalizeCountryNameLv(a.country.trim()) || a.country.trim();
  const row: LtabIncidentRow = { csngDate, lossAmount, incidentNo };
  if (!ltabRowHasData(row)) return null;
  return row;
}

function normalizeMileageRow(a: CopilotMileageAction): AutoRecordsServiceRow | null {
  const date = formatAutoRecordsDateForOutput(a.date.trim());
  const odometer = normalizeAutoRecordsOdometer(a.odometer.trim()) || a.odometer.replace(/\D/g, "");
  const country = normalizeCountryNameLv(a.country.trim()) || a.country.trim();
  const row: AutoRecordsServiceRow = { date, odometer, country };
  // Mazi reģistru rādījumi (0 km, 14 km) ir derīgi, ja ir datums.
  if (!date.trim() || odometer === "") return null;
  if (!autoRecordsMileageRowHasData(row)) return null;
  return row;
}

function normalizeHistoryTimelineRow(a: CopilotVehicleHistoryTimelineAction): CarVerticalTimelineRow | null {
  const date = formatAutoRecordsDateForOutput(a.date.trim());
  const description = a.description.trim();
  if (!date || !description) return null;
  const country = normalizeCountryNameLv(a.country.trim()) || a.country.trim();
  const odometer = a.odometer?.trim() ? normalizeAutoRecordsOdometer(a.odometer.trim()) : "";
  const location = a.location?.trim() ?? "";
  const details = a.details?.trim() ?? "";
  return {
    date,
    country,
    description,
    ...(odometer ? { odometer } : {}),
    ...(location ? { location } : {}),
    ...(details ? { details } : {}),
    includeInPdf: vendorTimelineRowDefaultInPdf(description),
  };
}

function historyTimelineRowKey(r: CarVerticalTimelineRow): string {
  return `${r.date}|${r.description.replace(/\s+/g, " ").trim().toLowerCase()}`;
}

function incidentKey(r: LtabIncidentRow): string {
  return `${r.csngDate}|${r.lossAmount}|${r.incidentNo}`;
}

function mileageKey(r: AutoRecordsServiceRow): string {
  return `${r.date}|${r.odometer}|${r.country}`;
}

function normDateKey(raw: string): string {
  return formatAutoRecordsDateForOutput(raw.trim()) || raw.trim();
}

function normLossKey(raw: string): string {
  const t = normalizeLossAmountEurDisplay(raw.trim()) || raw.trim();
  return t.replace(/\s+/g, " ").toLowerCase();
}

function normOdoKey(raw: string): string {
  return normalizeAutoRecordsOdometer(raw.trim()) || raw.replace(/\D/g, "");
}

function normCountryKey(raw: string): string {
  return normalizeCountryNameLv(raw.trim()) || raw.trim();
}

/** Collect confirmed countries for event keys from existing tables + this action batch. */
function collectConfirmedCountryMaps(
  blocks: WorkspaceSourceBlocks,
  actions: CopilotAction[],
): { byIncident: Map<string, string>; byMileage: Map<string, string> } {
  const byIncident = new Map<string, string>();
  const byMileage = new Map<string, string>();
  const incidentConflict = new Set<string>();
  const mileageConflict = new Set<string>();

  const putIncident = (date: string, loss: string, country: string) => {
    const c = normCountryKey(country);
    if (!c || !date) return;
    const key = `${normDateKey(date)}|${normLossKey(loss)}`;
    if (incidentConflict.has(key)) return;
    const prev = byIncident.get(key);
    if (prev && prev !== c) {
      byIncident.delete(key);
      incidentConflict.add(key);
      return;
    }
    byIncident.set(key, c);
  };
  const putMileage = (date: string, odo: string, country: string) => {
    const c = normCountryKey(country);
    if (!c || !date || !odo) return;
    const key = `${normDateKey(date)}|${normOdoKey(odo)}`;
    if (mileageConflict.has(key)) return;
    const prev = byMileage.get(key);
    if (prev && prev !== c) {
      byMileage.delete(key);
      mileageConflict.add(key);
      return;
    }
    byMileage.set(key, c);
  };

  const b = mergeSourceBlocksWithDefaults(blocks);
  for (const r of b.autodna.incidents.filter(ltabRowHasData)) putIncident(r.csngDate, r.lossAmount, r.incidentNo);
  for (const r of b.carvertical.incidents.filter(ltabRowHasData)) putIncident(r.csngDate, r.lossAmount, r.incidentNo);
  for (const r of b.carfax.incidents.filter(ltabRowHasData)) putIncident(r.csngDate, r.lossAmount, r.incidentNo);
  for (const r of b.ltab.rows.filter(ltabRowHasData)) putIncident(r.csngDate, r.lossAmount, r.incidentNo);
  const citi0 = b.citi_avoti.sections[0];
  if (citi0) {
    for (const r of citi0.incidents.filter(ltabRowHasData)) putIncident(r.csngDate, r.lossAmount, r.incidentNo);
  }

  const ccVin0 = b.cc_vin;
  for (const r of (ccVin0.damages ?? []).filter(ccVinDamageRowHasData)) {
    putIncident(r.date, r.amount, r.region);
  }

  const mileRows = [
    ...b.autodna.serviceHistory,
    ...b.carvertical.serviceHistory,
    ...b.carfax.serviceHistory,
    ...b.auto_records.serviceHistory,
    ...(citi0?.serviceHistory ?? []),
    ...(b.csdd.mileageHistory ?? []),
    ...(ccVin0.mileage ?? []),
  ];
  for (const r of mileRows) {
    if (autoRecordsMileageRowHasData(r)) putMileage(r.date, r.odometer, r.country);
  }

  for (const a of actions) {
    if (a.type === "upsert_incident" && a.country.trim()) {
      putIncident(a.date, a.lossAmount, a.country);
    }
    if (a.type === "upsert_mileage" && a.country.trim()) {
      putMileage(a.date, a.odometer, a.country);
    }
  }

  return { byIncident, byMileage };
}

/**
 * Fill empty country on incident/mileage actions when another source (or sibling
 * action) already confirms the same event at 100% (unique date+loss / date+km).
 */
export function enrichCopilotActionCountries(
  blocks: WorkspaceSourceBlocks,
  actions: CopilotAction[],
): CopilotAction[] {
  const { byIncident, byMileage } = collectConfirmedCountryMaps(blocks, actions);
  return actions.map((a) => {
    if (a.type === "upsert_incident" && !a.country.trim()) {
      const found = byIncident.get(`${normDateKey(a.date)}|${normLossKey(a.lossAmount)}`);
      if (found) return { ...a, country: found };
    }
    if (a.type === "upsert_mileage" && !a.country.trim()) {
      const found = byMileage.get(`${normDateKey(a.date)}|${normOdoKey(a.odometer)}`);
      if (found) return { ...a, country: found };
    }
    return a;
  });
}

function mergeIncidentRows(existing: LtabIncidentRow[], incoming: LtabIncidentRow): LtabIncidentRow[] {
  const withData = existing.filter(ltabRowHasData);
  const key = incidentKey(incoming);
  if (withData.some((r) => incidentKey(r) === key)) return existing.length ? existing : [incoming];
  const emptyIdx = existing.findIndex((r) => !ltabRowHasData(r));
  if (emptyIdx >= 0) {
    const next = [...existing];
    next[emptyIdx] = incoming;
    return next;
  }
  return [...withData, incoming];
}

function mergeMileageRows(
  existing: AutoRecordsServiceRow[],
  incoming: AutoRecordsServiceRow,
): AutoRecordsServiceRow[] {
  const withData = existing.filter(autoRecordsMileageRowHasData);
  const key = mileageKey(incoming);
  if (withData.some((r) => mileageKey(r) === key)) {
    return sortAutoRecordsDescending(withData.length ? withData : [incoming]);
  }
  const emptyIdx = existing.findIndex((r) => !autoRecordsMileageRowHasData(r));
  let next: AutoRecordsServiceRow[];
  if (emptyIdx >= 0) {
    next = [...existing];
    next[emptyIdx] = incoming;
  } else {
    next = [...withData, incoming];
  }
  return sortAutoRecordsDescending(next);
}

function ensureVendor(b: VendorAvotuBlockState | undefined): VendorAvotuBlockState {
  return b ? { ...emptyVendorAvotuBlock(), ...b } : emptyVendorAvotuBlock();
}

function applyIncidentToVendor(b: VendorAvotuBlockState, row: LtabIncidentRow): VendorAvotuBlockState {
  const base = ensureVendor(b);
  return { ...base, incidents: mergeIncidentRows(base.incidents ?? [emptyLtabRow()], row) };
}

function applyMileageToVendor(b: VendorAvotuBlockState, row: AutoRecordsServiceRow): VendorAvotuBlockState {
  const base = ensureVendor(b);
  return {
    ...base,
    serviceHistory: mergeMileageRows(base.serviceHistory ?? [emptyAutoRecordsServiceRow()], row),
  };
}

function applyHistoryTimelineToVendor(
  b: VendorAvotuBlockState,
  row: CarVerticalTimelineRow,
): VendorAvotuBlockState {
  const base = ensureVendor(b);
  const existing = base.vehicleHistoryTimeline ?? [];
  const key = historyTimelineRowKey(row);
  const idx = existing.findIndex((r) => historyTimelineRowKey(r) === key);
  if (idx >= 0) {
    // Atkārtota ielase papildina vietu / detaļas; operatora «PDF» izvēli un esošos laukus nemaina.
    const cur = existing[idx]!;
    if ((cur.location || !row.location) && (cur.details || !row.details)) return base;
    const merged = {
      ...cur,
      ...(!cur.location && row.location ? { location: row.location } : {}),
      ...(!cur.details && row.details ? { details: row.details } : {}),
    };
    return { ...base, vehicleHistoryTimeline: existing.map((r, i) => (i === idx ? merged : r)) };
  }
  return { ...base, vehicleHistoryTimeline: [...existing, row] };
}

function vinRegistryMileageKey(r: VinRegistryMileageRow): string {
  return `${r.date}|${r.odometer}|${r.country}`;
}

function vinRegistryIncidentKey(r: VinRegistryIncidentRow): string {
  return `${r.date}|${r.amount}|${r.country}|${r.note}`;
}

function mergeVinRegistryMileage(
  existing: VinRegistryMileageRow[],
  incoming: VinRegistryMileageRow,
): VinRegistryMileageRow[] {
  const withData = existing.filter(vinRegistryMileageRowHasData);
  const key = vinRegistryMileageKey(incoming);
  if (withData.some((r) => vinRegistryMileageKey(r) === key)) {
    return sortVinRegistryMileage(withData.length ? withData : [incoming]);
  }
  const emptyIdx = existing.findIndex((r) => !vinRegistryMileageRowHasData(r));
  let next: VinRegistryMileageRow[];
  if (emptyIdx >= 0) {
    next = [...existing];
    next[emptyIdx] = incoming;
  } else {
    next = [...withData, incoming];
  }
  return sortVinRegistryMileage(next);
}

function mergeVinRegistryIncidents(
  existing: VinRegistryIncidentRow[],
  incoming: VinRegistryIncidentRow,
): VinRegistryIncidentRow[] {
  const withData = existing.filter(vinRegistryIncidentRowHasData);
  const key = vinRegistryIncidentKey(incoming);
  if (withData.some((r) => vinRegistryIncidentKey(r) === key)) {
    return withData.length ? existing : [incoming];
  }
  const emptyIdx = existing.findIndex((r) => !vinRegistryIncidentRowHasData(r));
  if (emptyIdx >= 0) {
    const next = [...existing];
    next[emptyIdx] = incoming;
    return next;
  }
  return [...withData, incoming];
}

function mergeRegistryText(existing: string, incoming: string): string {
  const inc = sanitizeVinRegistryClientText(incoming);
  if (!inc) return sanitizeVinRegistryClientText(existing);
  const cur = sanitizeVinRegistryClientText(existing);
  if (!cur) return inc;
  if (cur.includes(inc)) return cur;
  if (inc.includes(cur) && inc.length >= cur.length) return inc;
  return sanitizeVinRegistryClientText(`${cur}\n${inc}`);
}

function applyVinRegistryMileage(
  block: VinRegistryBlockState,
  action: CopilotMileageAction,
): VinRegistryBlockState | null {
  const date = formatAutoRecordsDateForOutput(action.date.trim()) || action.date.trim();
  const odometer = normalizeAutoRecordsOdometer(action.odometer.trim()) || action.odometer.replace(/\D/g, "");
  const country = normalizeCountryNameLv(action.country.trim()) || action.country.trim();
  if (!odometer) return null;
  const row: VinRegistryMileageRow = {
    date,
    odometer,
    country,
    origin: action.note?.trim() || "",
  };
  if (!vinRegistryMileageRowHasData(row)) return null;
  const base = repairVinRegistryBlock(block);
  return {
    ...base,
    mileage: mergeVinRegistryMileage(base.mileage ?? [emptyVinRegistryMileageRow()], row),
  };
}

function applyVinRegistryIncident(
  block: VinRegistryBlockState,
  action: CopilotIncidentAction,
): VinRegistryBlockState | null {
  const date = formatAutoRecordsDateForOutput(action.date.trim()) || action.date.trim();
  const amount = normalizeLossAmountEurDisplay(action.lossAmount.trim()) || action.lossAmount.trim();
  const country = normalizeCountryNameLv(action.country.trim()) || action.country.trim();
  const note = action.note?.trim() || "";
  const row: VinRegistryIncidentRow = { date, amount, country, note };
  if (!vinRegistryIncidentRowHasData(row)) return null;
  const base = repairVinRegistryBlock(block);
  return {
    ...base,
    incidents: mergeVinRegistryIncidents(base.incidents ?? [emptyVinRegistryIncidentRow()], row),
  };
}

function applyVinRegistryFields(
  block: VinRegistryBlockState,
  action: CopilotRegistryFieldsAction,
): VinRegistryBlockState {
  const base = repairVinRegistryBlock(block);
  return {
    ...base,
    ownersSummary: mergeRegistryText(base.ownersSummary, action.ownersSummary),
    statusRecords: mergeRegistryText(base.statusRecords, action.statusRecords),
    autoNotes: mergeRegistryText(base.autoNotes, action.autoNotes),
  };
}

function applyIncidentToLtab(b: LtabBlockState, row: LtabIncidentRow): LtabBlockState {
  return { ...b, rows: mergeIncidentRows(b.rows ?? [emptyLtabRow()], row) };
}

function applyLtabCertificate(b: LtabBlockState, cert: LtabCertificate): LtabBlockState {
  let rows = b.rows ?? [emptyLtabRow()];
  for (const row of ltabCertificateToIncidentRows(cert)) {
    rows = mergeIncidentRows(rows, row);
  }
  return { ...b, certificate: cert, rows };
}

function applyMileageToAutoRecords(b: AutoRecordsBlockState, row: AutoRecordsServiceRow): AutoRecordsBlockState {
  return {
    ...b,
    serviceHistory: mergeMileageRows(b.serviceHistory ?? [emptyAutoRecordsServiceRow()], row),
  };
}

function resolveCitiSectionIndex(index?: number): number {
  if (typeof index === "number" && Number.isInteger(index) && index >= 0) return index;
  return 0;
}

function citiSectionsForWrite(
  b: CitiAvotiBlockState,
  index?: number,
): { sections: CitiAvotiSectionState[]; index: number } {
  const sections = [...(b.sections ?? [])];
  const i = resolveCitiSectionIndex(index);
  while (sections.length <= i) sections.push(emptyCitiAvotiSection());
  return { sections, index: i };
}

function applyIncidentToCiti(
  b: CitiAvotiBlockState,
  row: LtabIncidentRow,
  sectionIndex?: number,
): CitiAvotiBlockState {
  const { sections, index } = citiSectionsForWrite(b, sectionIndex);
  sections[index] = applyIncidentToVendor(sections[index]!, row);
  return { sections };
}

function applyMileageToCiti(
  b: CitiAvotiBlockState,
  row: AutoRecordsServiceRow,
  sectionIndex?: number,
): CitiAvotiBlockState {
  const { sections, index } = citiSectionsForWrite(b, sectionIndex);
  sections[index] = applyMileageToVendor(sections[index]!, row);
  return { sections };
}

function damageKey(r: CcVinDamageRow): string {
  return `${r.date}|${r.amount}|${r.region}|${r.description}`.toLowerCase();
}

function mergeCcVinDamageRows(existing: CcVinDamageRow[], incoming: CcVinDamageRow): CcVinDamageRow[] {
  const withData = existing.filter(ccVinDamageRowHasData);
  const key = damageKey(incoming);
  if (withData.some((r) => damageKey(r) === key)) return existing.length ? existing : [incoming];
  const emptyIdx = existing.findIndex((r) => !ccVinDamageRowHasData(r));
  if (emptyIdx >= 0) {
    const next = [...existing];
    next[emptyIdx] = incoming;
    return next;
  }
  return [...withData, incoming];
}

function applyMileageToCcVin(b: CcVinBlockState, row: AutoRecordsServiceRow): CcVinBlockState {
  return {
    ...b,
    mileage: mergeMileageRows(b.mileage ?? [emptyCcVinMileageRow()], row),
  };
}

function applyIncidentToCcVin(
  b: CcVinBlockState,
  action: CopilotIncidentAction,
  row: LtabIncidentRow,
): CcVinBlockState {
  const damage: CcVinDamageRow = {
    date: row.csngDate,
    region: row.incidentNo,
    amount: row.lossAmount,
    description: action.note?.trim() || "Negadījums",
  };
  return {
    ...b,
    damages: mergeCcVinDamageRows(b.damages ?? [emptyCcVinDamageRow()], damage),
  };
}

function appendText(existing: string, incoming: string, maxLen: number): string {
  const add = incoming.trim();
  if (!add) return existing;
  const base = existing.trim();
  if (!base) return add.slice(0, maxLen);
  if (base.includes(add)) return base.slice(0, maxLen);
  return `${base}\n\n${add}`.slice(0, maxLen);
}

function applyServiceHistoryNotes(
  b: AutoRecordsBlockState,
  action: CopilotServiceHistoryAction,
): AutoRecordsBlockState {
  return {
    ...b,
    serviceHistoryNotes: mergeServiceHistoryFieldText(b.serviceHistoryNotes ?? "", action.text),
  };
}

function sameServiceWorkRows(
  a: AutoRecordsServiceWorkRow[],
  b: AutoRecordsServiceWorkRow[],
): boolean {
  if (a.length !== b.length) return false;
  return a.every((r, i) => {
    const other = b[i]!;
    return (
      r.date === other.date &&
      r.odometer === other.odometer &&
      r.location === other.location &&
      r.works === other.works
    );
  });
}

/** Precīzāks apzīmējums = ar iekavās norādītu rūpnīcas kodu („Havana Black Metallic (LY8X)”). */
function hasSpecCode(value: string): boolean {
  return /\([0-9A-Za-z][0-9A-Za-z /-]{1,20}\)/.test(value.trim());
}

/**
 * Tukšos dīlera laukus aizpilda no AutoDNA / CarVertical (tikai angliski).
 * API (Outvin `outvin.vehicleInfo`) aizpildītu lauku pārraksta tikai oficiālā dīlera izdruka (`override`).
 * Starp AutoDNA un CarVertical paliek specifiskāks kods, ja API šo lauku nav aizpildījis.
 */
function applyDealerVehicleInfo(
  b: AutoRecordsBlockState,
  action: CopilotDealerVehicleInfoAction,
  opts?: { fillOnlyEmpty?: boolean; forceFuel?: boolean },
): AutoRecordsBlockState {
  const fillOnlyEmpty = opts?.fillOnlyEmpty === true;
  const report = b.outvinReport ?? emptyOutvinDealerReport();
  const vehicleInfo: OutvinVehicleInfo = { ...report.vehicleInfo };
  const apiInfo = b.outvin?.vehicleInfo;
  const incomingInfo = action.override ? action.vehicleInfo : sanitizeDealerVehicleInfo(action.vehicleInfo);
  let changed = false;

  for (const { key } of OUTVIN_VEHICLE_INFO_ROWS) {
    const current = vehicleInfo[key].trim();
    if (!action.override) {
      const apiVal = (apiInfo?.[key] ?? "").trim();
      if (apiVal) {
        const apiEn = toDealerVehicleInfoEnglish(key, apiVal) || apiVal;
        if (current !== apiEn) {
          vehicleInfo[key] = apiEn.slice(0, 500);
          changed = true;
        }
        continue;
      }
    }
    const incoming = (incomingInfo[key] ?? "").trim();
    if (!incoming) continue;
    if (current === incoming) continue;
    const forced = key === "fuel" && opts?.forceFuel === true;
    if (!forced && fillOnlyEmpty && current) continue;
    if (!forced && !action.override && current && !(hasSpecCode(incoming) && !hasSpecCode(current))) continue;
    vehicleInfo[key] = incoming.slice(0, 500);
    changed = true;
  }

  let equipment = report.equipment;
  const incomingEquipment = (action.equipment ?? []).filter(outvinEquipmentLineHasData);
  if (incomingEquipment.length > 0) {
    const apiEquip = (b.outvin?.equipment ?? []).filter(outvinEquipmentLineHasData);
    const fillAllowed = !fillOnlyEmpty || report.equipment.filter(outvinEquipmentLineHasData).length === 0;
    if ((action.override || apiEquip.length === 0) && fillAllowed) {
      const merged = mergeDealerEquipment(report.equipment, incomingEquipment, action.override === true);
      if (merged !== report.equipment) {
        equipment = merged;
        changed = true;
      }
    }
  }

  let accidentCheck = report.accidentCheck;
  const incomingAccident = (action.accidentCheck ?? "").trim();
  if (incomingAccident && (action.override || !accidentCheck.trim())) {
    if (incomingAccident !== accidentCheck) {
      accidentCheck = incomingAccident.slice(0, 8000);
      changed = true;
    }
  }

  let stolenCheck = report.stolenCheck;
  const incomingStolen = (action.stolenCheck ?? "").trim();
  if (incomingStolen && (action.override || !stolenCheck.trim())) {
    if (incomingStolen !== stolenCheck) {
      stolenCheck = incomingStolen.slice(0, 8000);
      changed = true;
    }
  }

  if (!changed) return b;
  return { ...b, outvinReport: { vehicleInfo, equipment, accidentCheck, stolenCheck } };
}

/** Komplektācija: dīlera izdruka aizstāj sarakstu, citādi pieliek tikai jaunos kodus. */
function mergeDealerEquipment(
  existing: OutvinEquipmentLine[],
  incoming: OutvinEquipmentLine[],
  replace: boolean,
): OutvinEquipmentLine[] {
  const current = existing.filter(outvinEquipmentLineHasData);
  if (replace) {
    const same =
      current.length === incoming.length &&
      current.every((l, i) => l.code === incoming[i]!.code && l.description === incoming[i]!.description);
    return same ? existing : incoming;
  }
  const seen = new Set(current.map((l) => l.code.trim().toUpperCase() || l.description.trim().toLowerCase()));
  const added = incoming.filter(
    (l) => !seen.has(l.code.trim().toUpperCase() || l.description.trim().toLowerCase()),
  );
  return added.length > 0 ? [...current, ...added] : existing;
}

function applyAppendRaw(
  blocks: WorkspaceSourceBlocks,
  action: CopilotAppendRawAction,
  citiAvotiSectionIndex?: number,
): { blocks: WorkspaceSourceBlocks; ok: boolean; reason?: string } {
  const text = action.text.trim();
  if (!text) return { blocks, ok: false, reason: "empty_raw_text" };

  if (action.source === "auto_records") {
    return {
      ok: true,
      blocks: {
        ...blocks,
        auto_records: {
          ...blocks.auto_records,
          rawUnprocessedData: appendText(
            blocks.auto_records.rawUnprocessedData ?? "",
            text,
            ADMIN_RAW_UNPROCESSED_MAX_LEN,
          ),
        },
      },
    };
  }
  if (action.source === "ltab") {
    return {
      ok: true,
      blocks: {
        ...blocks,
        ltab: {
          ...blocks.ltab,
          pdfImportRaw: appendText(blocks.ltab.pdfImportRaw ?? "", text, ADMIN_PDF_IMPORT_RAW_MAX_LEN),
        },
      },
    };
  }
  if (action.source === "autodna" || action.source === "carvertical" || action.source === "carfax") {
    const key = action.source;
    const cur = ensureVendor(blocks[key]);
    return {
      ok: true,
      blocks: {
        ...blocks,
        [key]: {
          ...cur,
          aiContextRaw: clipAiContextRaw(
            appendText(cur.aiContextRaw ?? "", text, ADMIN_MILEAGE_PASTE_RAW_MAX_LEN),
          ),
        },
      },
    };
  }
  if (action.source === "cc_vin") {
    return {
      ok: true,
      blocks: {
        ...blocks,
        cc_vin: {
          ...blocks.cc_vin,
          aiContextRaw: clipAiContextRaw(
            appendText(blocks.cc_vin.aiContextRaw ?? "", text, ADMIN_MILEAGE_PASTE_RAW_MAX_LEN),
          ),
        },
      },
    };
  }
  if (action.source === "citi_avoti") {
    const { sections, index } = citiSectionsForWrite(blocks.citi_avoti, citiAvotiSectionIndex);
    const cur = sections[index]!;
    sections[index] = {
      ...cur,
      rawUnprocessedData: appendText(cur.rawUnprocessedData ?? "", text, ADMIN_RAW_UNPROCESSED_MAX_LEN),
    };
    return { ok: true, blocks: { ...blocks, citi_avoti: { sections } } };
  }
  if (isVinRegistryCopilotSource(action.source)) {
    const key = action.source;
    const cur = repairVinRegistryBlock(blocks[key]);
    return {
      ok: true,
      blocks: {
        ...blocks,
        [key]: {
          ...cur,
          rawUnprocessedData: appendText(cur.rawUnprocessedData ?? "", text, ADMIN_RAW_UNPROCESSED_MAX_LEN),
        },
      },
    };
  }
  return { blocks, ok: false, reason: "unknown_source" };
}

export function shouldAutoApply(confidence: CopilotConfidence, clarificationNeeded: string): boolean {
  if (clarificationNeeded.trim()) return false;
  return confidence === "high";
}

/* ---------- Dzēšana (tikai pēc operatora apstiprinājuma) ---------- */

/** Saglabā vismaz vienu tukšu rindu, lai tabula UI nepazustu pavisam. */
function keepAtLeastOneRow<T>(rows: T[], empty: () => T): T[] {
  return rows.length > 0 ? rows : [empty()];
}

function matchesDate(rowDate: string, targetDate: string): boolean {
  const a = normDateKey(rowDate);
  return Boolean(a) && a === normDateKey(targetDate);
}

/**
 * Dzēšamās rindas atlase: datumam jāsakrīt vienmēr; precizētājs (summa / odometrs)
 * sašaurina atlasi. Bez precizētāja tiek dzēstas visas tā datuma rindas.
 */
function pickRowsToDelete<T>(
  rows: T[],
  hasData: (r: T) => boolean,
  rowDate: (r: T) => string,
  rowQualifier: (r: T) => string,
  target: { date: string; qualifier?: string },
  normalizeQualifier: (v: string) => string,
): { kept: T[]; removed: number } {
  const wanted = target.qualifier?.trim() ? normalizeQualifier(target.qualifier) : "";
  let removed = 0;
  const kept = rows.filter((r) => {
    if (!hasData(r)) return true;
    if (!matchesDate(rowDate(r), target.date)) return true;
    if (wanted && normalizeQualifier(rowQualifier(r)) !== wanted) return true;
    removed += 1;
    return false;
  });
  return { kept, removed };
}

function deleteIncidentRows(
  rows: LtabIncidentRow[],
  target: { date: string; lossAmount?: string },
): { rows: LtabIncidentRow[]; removed: number } {
  const { kept, removed } = pickRowsToDelete(
    rows,
    ltabRowHasData,
    (r) => r.csngDate,
    (r) => r.lossAmount,
    { date: target.date, qualifier: target.lossAmount },
    normLossKey,
  );
  return { rows: keepAtLeastOneRow(kept, emptyLtabRow), removed };
}

function deleteMileageRows(
  rows: AutoRecordsServiceRow[],
  target: { date: string; odometer?: string },
): { rows: AutoRecordsServiceRow[]; removed: number } {
  const { kept, removed } = pickRowsToDelete(
    rows,
    autoRecordsMileageRowHasData,
    (r) => r.date,
    (r) => r.odometer,
    { date: target.date, qualifier: target.odometer },
    normOdoKey,
  );
  return { rows: keepAtLeastOneRow(kept, emptyAutoRecordsServiceRow), removed };
}

function deleteCcVinDamageRows(
  rows: CcVinDamageRow[],
  target: { date: string; lossAmount?: string },
): { rows: CcVinDamageRow[]; removed: number } {
  const { kept, removed } = pickRowsToDelete(
    rows,
    ccVinDamageRowHasData,
    (r) => r.date,
    (r) => r.amount,
    { date: target.date, qualifier: target.lossAmount },
    normLossKey,
  );
  return { rows: keepAtLeastOneRow(kept, emptyCcVinDamageRow), removed };
}

function deleteVinRegistryIncidentRows(
  rows: VinRegistryIncidentRow[],
  target: { date: string; lossAmount?: string },
): { rows: VinRegistryIncidentRow[]; removed: number } {
  const { kept, removed } = pickRowsToDelete(
    rows,
    vinRegistryIncidentRowHasData,
    (r) => r.date,
    (r) => r.amount,
    { date: target.date, qualifier: target.lossAmount },
    normLossKey,
  );
  return { rows: keepAtLeastOneRow(kept, emptyVinRegistryIncidentRow), removed };
}

function deleteVinRegistryMileageRows(
  rows: VinRegistryMileageRow[],
  target: { date: string; odometer?: string },
): { rows: VinRegistryMileageRow[]; removed: number } {
  const { kept, removed } = pickRowsToDelete(
    rows,
    vinRegistryMileageRowHasData,
    (r) => r.date,
    (r) => r.odometer,
    { date: target.date, qualifier: target.odometer },
    normOdoKey,
  );
  return { rows: keepAtLeastOneRow(kept, emptyVinRegistryMileageRow), removed };
}

function deleteServiceWorkRows(
  rows: AutoRecordsServiceWorkRow[],
  target: { date: string; odometer?: string },
): { rows: AutoRecordsServiceWorkRow[]; removed: number } {
  const { kept, removed } = pickRowsToDelete(
    rows,
    autoRecordsServiceWorkRowHasData,
    (r) => r.date,
    (r) => r.odometer,
    { date: target.date, qualifier: target.odometer },
    normOdoKey,
  );
  return { rows: keepAtLeastOneRow(kept, emptyAutoRecordsServiceWorkRow), removed };
}

function applyDeleteIncident(
  blocks: WorkspaceSourceBlocks,
  action: CopilotDeleteIncidentAction,
  citiAvotiSectionIndex?: number,
): { blocks: WorkspaceSourceBlocks; ok: boolean; reason?: string } {
  const target = { date: action.date, lossAmount: action.lossAmount };
  if (action.source === "auto_records") {
    return { blocks, ok: false, reason: "auto_records_has_no_incidents" };
  }
  if (isVinRegistryCopilotSource(action.source)) {
    const cur = repairVinRegistryBlock(blocks[action.source]);
    const { rows, removed } = deleteVinRegistryIncidentRows(cur.incidents ?? [], target);
    if (removed === 0) return { blocks, ok: false, reason: "delete_no_match" };
    return { blocks: { ...blocks, [action.source]: { ...cur, incidents: rows } }, ok: true };
  }
  if (action.source === "ltab") {
    const { rows, removed } = deleteIncidentRows(blocks.ltab.rows ?? [], target);
    if (removed === 0) return { blocks, ok: false, reason: "delete_no_match" };
    return { blocks: { ...blocks, ltab: { ...blocks.ltab, rows } }, ok: true };
  }
  if (action.source === "cc_vin") {
    const { rows, removed } = deleteCcVinDamageRows(blocks.cc_vin.damages ?? [], target);
    if (removed === 0) return { blocks, ok: false, reason: "delete_no_match" };
    return { blocks: { ...blocks, cc_vin: { ...blocks.cc_vin, damages: rows } }, ok: true };
  }
  if (action.source === "citi_avoti") {
    const { sections, index } = citiSectionsForWrite(blocks.citi_avoti, citiAvotiSectionIndex);
    const cur = sections[index]!;
    const { rows, removed } = deleteIncidentRows(cur.incidents ?? [], target);
    if (removed === 0) return { blocks, ok: false, reason: "delete_no_match" };
    sections[index] = { ...cur, incidents: rows };
    return { blocks: { ...blocks, citi_avoti: { sections } }, ok: true };
  }
  if (action.source === "autodna" || action.source === "carvertical" || action.source === "carfax") {
    const cur = ensureVendor(blocks[action.source]);
    const { rows, removed } = deleteIncidentRows(cur.incidents ?? [], target);
    if (removed === 0) return { blocks, ok: false, reason: "delete_no_match" };
    return { blocks: { ...blocks, [action.source]: { ...cur, incidents: rows } }, ok: true };
  }
  return { blocks, ok: false, reason: "unknown_source" };
}

function applyDeleteMileage(
  blocks: WorkspaceSourceBlocks,
  action: CopilotDeleteMileageAction,
  citiAvotiSectionIndex?: number,
): { blocks: WorkspaceSourceBlocks; ok: boolean; reason?: string } {
  const target = { date: action.date, odometer: action.odometer };
  if (action.source === "ltab") return { blocks, ok: false, reason: "ltab_has_no_mileage" };
  if (isVinRegistryCopilotSource(action.source)) {
    const cur = repairVinRegistryBlock(blocks[action.source]);
    const { rows, removed } = deleteVinRegistryMileageRows(cur.mileage ?? [], target);
    if (removed === 0) return { blocks, ok: false, reason: "delete_no_match" };
    return { blocks: { ...blocks, [action.source]: { ...cur, mileage: rows } }, ok: true };
  }
  if (action.source === "auto_records") {
    const { rows, removed } = deleteMileageRows(blocks.auto_records.serviceHistory ?? [], target);
    if (removed === 0) return { blocks, ok: false, reason: "delete_no_match" };
    return { blocks: { ...blocks, auto_records: { ...blocks.auto_records, serviceHistory: rows } }, ok: true };
  }
  if (action.source === "cc_vin") {
    const { rows, removed } = deleteMileageRows(blocks.cc_vin.mileage ?? [], target);
    if (removed === 0) return { blocks, ok: false, reason: "delete_no_match" };
    return { blocks: { ...blocks, cc_vin: { ...blocks.cc_vin, mileage: rows } }, ok: true };
  }
  if (action.source === "citi_avoti") {
    const { sections, index } = citiSectionsForWrite(blocks.citi_avoti, citiAvotiSectionIndex);
    const cur = sections[index]!;
    const { rows, removed } = deleteMileageRows(cur.serviceHistory ?? [], target);
    if (removed === 0) return { blocks, ok: false, reason: "delete_no_match" };
    sections[index] = { ...cur, serviceHistory: rows };
    return { blocks: { ...blocks, citi_avoti: { sections } }, ok: true };
  }
  if (action.source === "autodna" || action.source === "carvertical" || action.source === "carfax") {
    const cur = ensureVendor(blocks[action.source]);
    const { rows, removed } = deleteMileageRows(cur.serviceHistory ?? [], target);
    if (removed === 0) return { blocks, ok: false, reason: "delete_no_match" };
    return { blocks: { ...blocks, [action.source]: { ...cur, serviceHistory: rows } }, ok: true };
  }
  return { blocks, ok: false, reason: "unknown_source" };
}

/** Katram avotam sava tīrāmo lauku atļauja: nosaukumi atšķiras pa blokiem. */
const CLEARABLE_FIELDS_BY_SOURCE: Record<CopilotSourceKey, readonly CopilotClearableField[]> = {
  csdd: [],
  autodna: ["comments", "aiContextRaw"],
  carvertical: ["comments", "aiContextRaw"],
  carfax: ["comments", "aiContextRaw"],
  ltab: ["comments", "aiContextRaw", "pdfImportRaw"],
  auto_records: [
    "comments",
    "aiContextRaw",
    "rawUnprocessedData",
    "serviceHistoryNotes",
    "oilChangeIntervalNotes",
  ],
  cc_vin: ["comments", "aiContextRaw"],
  citi_avoti: ["comments", "aiContextRaw", "rawUnprocessedData"],
  tjekbil: ["comments", "aiContextRaw", "rawUnprocessedData", "ownersSummary", "statusRecords", "autoNotes"],
  finnik: ["comments", "aiContextRaw", "rawUnprocessedData", "ownersSummary", "statusRecords", "autoNotes"],
  mnt_ee: ["comments", "aiContextRaw", "rawUnprocessedData", "ownersSummary", "statusRecords", "autoNotes"],
  lkf_ee: ["comments", "aiContextRaw", "rawUnprocessedData", "ownersSummary", "statusRecords", "autoNotes"],
  carinfo: ["comments", "aiContextRaw", "rawUnprocessedData", "ownersSummary", "statusRecords", "autoNotes"],
  traficom_fi: ["comments", "aiContextRaw", "rawUnprocessedData", "ownersSummary", "statusRecords", "autoNotes"],
};

function clearStringField<T extends object>(block: T, field: string): T | null {
  const current = (block as Record<string, unknown>)[field];
  if (typeof current !== "string" || current.trim() === "") return null;
  return { ...block, [field]: "" };
}

function applyClearField(
  blocks: WorkspaceSourceBlocks,
  action: CopilotClearFieldAction,
  citiAvotiSectionIndex?: number,
): { blocks: WorkspaceSourceBlocks; ok: boolean; reason?: string } {
  if (!CLEARABLE_FIELDS_BY_SOURCE[action.source].includes(action.field)) {
    return { blocks, ok: false, reason: "field_not_clearable" };
  }
  if (action.source === "citi_avoti") {
    const { sections, index } = citiSectionsForWrite(blocks.citi_avoti, citiAvotiSectionIndex);
    const updated = clearStringField(sections[index]!, action.field);
    if (!updated) return { blocks, ok: false, reason: "field_already_empty" };
    sections[index] = updated;
    return { blocks: { ...blocks, citi_avoti: { sections } }, ok: true };
  }
  const cur = isVinRegistryCopilotSource(action.source)
    ? repairVinRegistryBlock(blocks[action.source])
    : blocks[action.source];
  const updated = clearStringField(cur as object, action.field);
  if (!updated) return { blocks, ok: false, reason: "field_already_empty" };
  return { blocks: { ...blocks, [action.source]: updated }, ok: true };
}

/**
 * Piemēro darbības. Ja `onlyAuto` — tikai high confidence (un bez clarification).
 * Dzēšošās darbības izpildās tikai ar `allowDestructive`, ko uzstāda vienīgi
 * operatora apstiprinājuma ceļš; automātiskā plūsma tās vienmēr atliek.
 */
export function applyCopilotActions(
  blocks: WorkspaceSourceBlocks,
  actions: CopilotAction[],
  opts?: {
    onlyAuto?: boolean;
    clarificationNeeded?: string;
    allowDestructive?: boolean;
    citiAvotiSectionIndex?: number;
  },
): CopilotApplyResult {
  let next = mergeSourceBlocksWithDefaults(blocks);
  const applied: CopilotAction[] = [];
  const skipped: CopilotApplyResult["skipped"] = [];
  const changed = new Set<CopilotSourceKey>();
  const clarification = opts?.clarificationNeeded?.trim() ?? "";
  const enrichedActions = enrichCopilotActionCountries(next, actions);

  for (const action of enrichedActions) {
    if (!isCopilotSourceKey(action.source)) {
      skipped.push({ action, reason: "unknown_source" });
      continue;
    }
    if (isDestructiveCopilotAction(action) && !opts?.allowDestructive) {
      skipped.push({ action, reason: "needs_confirm" });
      continue;
    }
    if (opts?.onlyAuto && !shouldAutoApply(action.confidence, clarification)) {
      skipped.push({ action, reason: "needs_confirm" });
      continue;
    }

    if (action.type === "upsert_incident") {
      if (action.source === "auto_records") {
        skipped.push({ action, reason: "auto_records_has_no_incidents" });
        continue;
      }
      if (isVinRegistryCopilotSource(action.source)) {
        const updated = applyVinRegistryIncident(next[action.source], action);
        if (!updated) {
          skipped.push({ action, reason: "invalid_incident_row" });
          continue;
        }
        next = { ...next, [action.source]: updated };
        applied.push(action);
        changed.add(action.source);
        continue;
      }
      const row = normalizeIncidentRow(action);
      if (!row) {
        skipped.push({ action, reason: "invalid_incident_row" });
        continue;
      }
      if (action.source === "ltab") {
        next = { ...next, ltab: applyIncidentToLtab(next.ltab, row) };
      } else if (action.source === "citi_avoti") {
        next = { ...next, citi_avoti: applyIncidentToCiti(next.citi_avoti, row, opts?.citiAvotiSectionIndex) };
      } else if (action.source === "autodna") {
        next = { ...next, autodna: applyIncidentToVendor(next.autodna, row) };
      } else if (action.source === "carvertical") {
        next = { ...next, carvertical: applyIncidentToVendor(next.carvertical, row) };
      } else if (action.source === "carfax") {
        next = { ...next, carfax: { ...next.carfax, ...applyIncidentToVendor(next.carfax, row) } };
      } else if (action.source === "cc_vin") {
        next = { ...next, cc_vin: applyIncidentToCcVin(next.cc_vin, action, row) };
      } else {
        skipped.push({ action, reason: "unknown_source" });
        continue;
      }
      applied.push(action);
      changed.add(action.source);
      continue;
    }

    if (action.type === "upsert_mileage") {
      if (action.source === "ltab") {
        skipped.push({ action, reason: "ltab_has_no_mileage" });
        continue;
      }
      if (isVinRegistryCopilotSource(action.source)) {
        const updated = applyVinRegistryMileage(next[action.source], action);
        if (!updated) {
          skipped.push({ action, reason: "invalid_mileage_row" });
          continue;
        }
        next = { ...next, [action.source]: updated };
        applied.push(action);
        changed.add(action.source);
        continue;
      }
      const row = normalizeMileageRow(action);
      if (!row) {
        skipped.push({ action, reason: "invalid_mileage_row" });
        continue;
      }
      if (action.source === "auto_records") {
        next = { ...next, auto_records: applyMileageToAutoRecords(next.auto_records, row) };
      } else if (action.source === "citi_avoti") {
        next = { ...next, citi_avoti: applyMileageToCiti(next.citi_avoti, row, opts?.citiAvotiSectionIndex) };
      } else if (action.source === "autodna") {
        next = { ...next, autodna: applyMileageToVendor(next.autodna, row) };
      } else if (action.source === "carvertical") {
        next = { ...next, carvertical: applyMileageToVendor(next.carvertical, row) };
      } else if (action.source === "carfax") {
        next = { ...next, carfax: { ...next.carfax, ...applyMileageToVendor(next.carfax, row) } };
      } else if (action.source === "cc_vin") {
        next = { ...next, cc_vin: applyMileageToCcVin(next.cc_vin, row) };
      } else {
        skipped.push({ action, reason: "unknown_source" });
        continue;
      }
      applied.push(action);
      changed.add(action.source);
      continue;
    }

    if (action.type === "upsert_vehicle_history_timeline_row") {
      const row = normalizeHistoryTimelineRow(action);
      if (!row) {
        skipped.push({ action, reason: "invalid_history_timeline_row" });
        continue;
      }
      if (action.source === "autodna") {
        next = { ...next, autodna: applyHistoryTimelineToVendor(next.autodna, row) };
      } else if (action.source === "carvertical") {
        next = { ...next, carvertical: applyHistoryTimelineToVendor(next.carvertical, row) };
      } else if (action.source === "carfax") {
        next = { ...next, carfax: { ...next.carfax, ...applyHistoryTimelineToVendor(next.carfax, row) } };
      } else {
        skipped.push({ action, reason: "unknown_source" });
        continue;
      }
      applied.push(action);
      changed.add(action.source);
      continue;
    }

    if (action.type === "set_service_history") {
      // Dīlera API prioritāte (03.12): vendora brīvais servisa teksts neienāk dīlera blokā.
      if (action.origin === "vendor" && hasDealerApiServiceHistory(next.auto_records)) {
        skipped.push({ action, reason: "dealer_api_priority" });
        continue;
      }
      const tableFilled =
        (next.auto_records.serviceWorks ?? []).some(autoRecordsServiceWorkRowHasData) ||
        enrichedActions.some((a) => a.type === "upsert_service_work");
      if (tableFilled) {
        skipped.push({ action, reason: "service_works_table_filled" });
        continue;
      }
      const updated = applyServiceHistoryNotes(next.auto_records, action);
      if (updated.serviceHistoryNotes === next.auto_records.serviceHistoryNotes) {
        skipped.push({ action, reason: "service_history_already_filled" });
        continue;
      }
      next = { ...next, auto_records: updated };
      applied.push(action);
      changed.add("auto_records");
      continue;
    }

    if (action.type === "upsert_service_work") {
      // Dīlera API prioritāte (Nils 03.12): AutoDNA / CarVertical / Carfax servisa rindas dīlera tabulā neraksta,
      // ja ir OneAuto / CheckThisReg servisa vēsture. Tās paliek savā avota blokā.
      if (action.origin === "vendor" && hasDealerApiServiceHistory(next.auto_records)) {
        skipped.push({ action, reason: "dealer_api_priority" });
        continue;
      }
      // Copilot rinda, kas ir tā pati vizīte kā API notikums (mēnesis + km ±50) un API rinda jau ir tabulā - dublikātu neveido.
      if (action.origin !== "dealer") {
        const apiHit = matchDealerApiServiceEvent(dealerApiServiceEvents(next.auto_records), action);
        // Tikai, ja API vizīte tabulā vēl ir (operatora labojums «dzēst + ielikt» iet cauri).
        const apiRowInTable =
          apiHit != null &&
          (next.auto_records.serviceWorks ?? []).some(
            (r) => autoRecordsServiceWorkRowHasData(r) && matchDealerApiServiceEvent([apiHit], r) != null,
          );
        if (apiRowInTable) {
          skipped.push({ action, reason: "dealer_api_duplicate" });
          continue;
        }
      }
      const rows = mergeAutoRecordsServiceWorkRow(next.auto_records.serviceWorks ?? [], {
        date: action.date,
        odometer: action.odometer,
        location: action.location,
        works: action.works,
      });
      if (rows === (next.auto_records.serviceWorks ?? [])) {
        skipped.push({ action, reason: "invalid_service_work_row" });
        continue;
      }
      if (sameServiceWorkRows(rows, next.auto_records.serviceWorks ?? [])) {
        skipped.push({ action, reason: "service_work_row_exists" });
        continue;
      }
      next = { ...next, auto_records: { ...next.auto_records, serviceWorks: rows } };
      applied.push(action);
      changed.add("auto_records");
      continue;
    }

    if (action.type === "set_dealer_vehicle_info") {
      // Nila precizējums 03.12: OneAuto specifikācija bieži nav pieejama - vendors drīkst aizpildīt tukšos laukus,
      // bet jau aizpildītos (API) nepārraksta.
      const fillOnlyEmpty = action.origin === "vendor" && !action.override && hasDealerApiData(next.auto_records);
      // 17.12 (6. kārta): CSDD degviela prioritāra - carVertical «Benzīns» pret CSDD «elektrība un benzīns» (PHEV).
      const csddFuel = (next.csdd?.fuelType ?? "").trim();
      const vendorFuel = (action.vehicleInfo.fuel ?? "").trim();
      const fuelFix = !action.override && csddFuel && vendorFuel ? csddFuelOverrideForVendor(csddFuel, vendorFuel) : null;
      const effective = fuelFix ? { ...action, vehicleInfo: { ...action.vehicleInfo, fuel: fuelFix } } : action;
      const updated = applyDealerVehicleInfo(next.auto_records, effective, { fillOnlyEmpty, forceFuel: fuelFix != null });
      if (updated === next.auto_records) {
        skipped.push({ action, reason: "dealer_fields_already_filled" });
        continue;
      }
      next = { ...next, auto_records: updated };
      applied.push(action);
      changed.add("auto_records");
      continue;
    }

    if (action.type === "set_ltab_certificate") {
      if (!ltabCertificateHasContent(action.certificate)) {
        skipped.push({ action, reason: "empty_ltab_certificate" });
        continue;
      }
      next = { ...next, ltab: applyLtabCertificate(next.ltab, action.certificate) };
      applied.push(action);
      changed.add("ltab");
      continue;
    }

    if (action.type === "set_registry_fields") {
      if (!isVinRegistryCopilotSource(action.source)) {
        skipped.push({ action, reason: "unknown_source" });
        continue;
      }
      const updated = applyVinRegistryFields(next[action.source], action);
      next = { ...next, [action.source]: updated };
      applied.push(action);
      changed.add(action.source);
      continue;
    }

    if (action.type === "append_raw") {
      const result = applyAppendRaw(next, action, opts?.citiAvotiSectionIndex);
      if (!result.ok) {
        skipped.push({ action, reason: result.reason ?? "append_raw_failed" });
        continue;
      }
      next = result.blocks;
      applied.push(action);
      changed.add(action.source);
      continue;
    }

    if (action.type === "delete_incident") {
      const result = applyDeleteIncident(next, action, opts?.citiAvotiSectionIndex);
      if (!result.ok) {
        skipped.push({ action, reason: result.reason ?? "delete_no_match" });
        continue;
      }
      next = result.blocks;
      applied.push(action);
      changed.add(action.source);
      continue;
    }

    if (action.type === "delete_mileage") {
      const result = applyDeleteMileage(next, action, opts?.citiAvotiSectionIndex);
      if (!result.ok) {
        skipped.push({ action, reason: result.reason ?? "delete_no_match" });
        continue;
      }
      next = result.blocks;
      applied.push(action);
      changed.add(action.source);
      continue;
    }

    if (action.type === "delete_service_work") {
      const { rows, removed } = deleteServiceWorkRows(next.auto_records.serviceWorks ?? [], {
        date: action.date,
        odometer: action.odometer,
      });
      if (removed === 0) {
        skipped.push({ action, reason: "delete_no_match" });
        continue;
      }
      next = { ...next, auto_records: { ...next.auto_records, serviceWorks: rows } };
      applied.push(action);
      changed.add("auto_records");
      continue;
    }

    if (action.type === "clear_field") {
      const result = applyClearField(next, action, opts?.citiAvotiSectionIndex);
      if (!result.ok) {
        skipped.push({ action, reason: result.reason ?? "field_already_empty" });
        continue;
      }
      next = result.blocks;
      applied.push(action);
      changed.add(action.source);
    }
  }

  return {
    sourceBlocks: next,
    applied,
    skipped,
    changedKeys: [...changed],
  };
}

function pushClippedNote(lines: string[], label: string, text: string, max = 1200) {
  const t = text.trim();
  if (!t) return;
  lines.push(`${label}:`);
  lines.push(t.length > max ? `${t.slice(0, max)}…` : t);
}

/** Īss konteksts AI — esošās tabulas + CSDD + komentāri/RAW (valsts cross-fill). */
export function buildCopilotBlocksSummary(blocks: WorkspaceSourceBlocks): string {
  const b = mergeSourceBlocksWithDefaults(blocks);
  const lines: string[] = [];

  const pushInc = (label: string, rows: LtabIncidentRow[]) => {
    const filled = rows.filter(ltabRowHasData);
    if (filled.length === 0) {
      lines.push(`${label} incidents: (empty)`);
      return;
    }
    lines.push(`${label} incidents:`);
    for (const r of filled.slice(0, 40)) {
      lines.push(`  - ${r.csngDate} | ${r.lossAmount} | ${r.incidentNo}`);
    }
  };
  const pushMile = (label: string, rows: AutoRecordsServiceRow[]) => {
    const filled = rows.filter(autoRecordsMileageRowHasData);
    if (filled.length === 0) {
      lines.push(`${label} mileage: (empty)`);
      return;
    }
    lines.push(`${label} mileage:`);
    for (const r of filled.slice(0, 40)) {
      lines.push(`  - ${r.date} | ${r.odometer} km | ${r.country}`);
    }
  };

  const csdd = b.csdd;
  lines.push("CSDD (use for country timeline when unambiguous):");
  lines.push(`  - Pirmā reģistrācija: ${csdd.firstRegistration || "-"}`);
  lines.push(`  - Iepriekšējās reģistrācijas valsts: ${csdd.previousRegistrationCountry || "-"}`);
  const csddMile = (csdd.mileageHistory ?? []).filter((r) => r.date.trim() || r.odometer.trim());
  if (csddMile.length > 0) {
    lines.push("CSDD mileage:");
    for (const r of csddMile.slice(0, 40)) {
      lines.push(`  - ${r.date} | ${r.odometer} km | ${r.country}`);
    }
  }
  if ((csdd.comments ?? "").trim()) pushClippedNote(lines, "CSDD comments", csdd.comments, 800);
  if ((csdd.rawUnprocessedData ?? "").trim()) {
    pushClippedNote(lines, "CSDD RAW", csdd.rawUnprocessedData, 1000);
  }
  if ((csdd.aiContextRaw ?? "").trim()) {
    pushClippedNote(lines, "CSDD AI context", csdd.aiContextRaw, 800);
  }

  pushInc("autodna", b.autodna.incidents);
  pushMile("autodna", b.autodna.serviceHistory);
  pushClippedNote(lines, "autodna comments", b.autodna.comments);
  pushClippedNote(lines, "autodna RAW/AI", b.autodna.aiContextRaw);

  pushInc("carvertical", b.carvertical.incidents);
  pushMile("carvertical", b.carvertical.serviceHistory);
  pushClippedNote(lines, "carvertical comments", b.carvertical.comments);
  pushClippedNote(lines, "carvertical RAW/AI", b.carvertical.aiContextRaw);

  pushInc("carfax", b.carfax.incidents);
  pushMile("carfax", b.carfax.serviceHistory);
  pushClippedNote(lines, "carfax comments", b.carfax.comments);

  pushInc("ltab", b.ltab.rows);
  pushClippedNote(lines, "ltab comments", b.ltab.comments);
  pushClippedNote(lines, "ltab PDF RAW", b.ltab.pdfImportRaw ?? "");

  pushMile("auto_records", b.auto_records.serviceHistory);
  const serviceWorksTxt = autoRecordsServiceWorkRowsToPlainText(b.auto_records.serviceWorks ?? []);
  if (serviceWorksTxt) {
    lines.push("auto_records servisa/remontu tabula (jau aizpildīta):");
    lines.push(serviceWorksTxt.slice(0, 3000));
  }
  if ((b.auto_records.serviceHistoryNotes ?? "").trim()) {
    lines.push("auto_records Servisa vēsture:");
    lines.push(b.auto_records.serviceHistoryNotes.trim().slice(0, 2000));
  }
  if ((b.auto_records.oilChangeIntervalNotes ?? "").trim()) {
    lines.push("auto_records Eļļas maiņas intervāli:");
    lines.push(b.auto_records.oilChangeIntervalNotes.trim().slice(0, 2000));
  }
  const dealerReport = b.auto_records.outvinReport ?? emptyOutvinDealerReport();
  const dealerInfoBits = OUTVIN_VEHICLE_INFO_ROWS.map(({ key, labelLv }) => {
    const v = dealerReport.vehicleInfo[key].trim();
    return v ? `  - ${labelLv}: ${v}` : "";
  }).filter(Boolean);
  if (dealerInfoBits.length > 0) {
    lines.push("auto_records Transporta informācija:");
    lines.push(...dealerInfoBits.slice(0, 24));
  }
  const dealerEquip = (dealerReport.equipment ?? []).filter(outvinEquipmentLineHasData);
  if (dealerEquip.length === 0) {
    lines.push(
      "auto_records Komplektācija (Kods + Apraksts): (empty) - ja operators ielīmē VW PR / LastVIN / BMW SA sarakstu, aizpildi šo tabulu ar set_dealer_vehicle_info.equipment",
    );
  } else {
    lines.push(`auto_records Komplektācija (${dealerEquip.length} pozīcijas):`);
    for (const line of dealerEquip.slice(0, 40)) {
      lines.push(`  - ${line.code} | ${line.description}`);
    }
  }
  pushClippedNote(lines, "auto_records comments", b.auto_records.comments);
  pushClippedNote(lines, "auto_records RAW", b.auto_records.rawUnprocessedData ?? "");

  pushMile("cc_vin", b.cc_vin.mileage ?? []);
  const ccDamages = (b.cc_vin.damages ?? []).filter(ccVinDamageRowHasData);
  if (ccDamages.length === 0) {
    lines.push("cc_vin incidents: (empty)");
  } else {
    lines.push("cc_vin incidents:");
    for (const r of ccDamages.slice(0, 40)) {
      lines.push(`  - ${r.date} | ${r.amount} | ${r.region} | ${r.description}`);
    }
  }
  pushClippedNote(lines, "cc_vin comments", b.cc_vin.comments);
  pushClippedNote(lines, "cc_vin RAW/AI", b.cc_vin.aiContextRaw || b.cc_vin.rawUnprocessedData);

  const citi0 = b.citi_avoti.sections[0];
  if (citi0) {
    pushInc("citi_avoti", citi0.incidents);
    pushMile("citi_avoti", citi0.serviceHistory);
    pushClippedNote(lines, "citi_avoti comments", citi0.comments);
    pushClippedNote(lines, "citi_avoti RAW", citi0.rawUnprocessedData ?? "");
  } else {
    lines.push("citi_avoti: (no sections)");
  }

  for (const key of ["tjekbil", "finnik", "mnt_ee", "lkf_ee", "carinfo", "traficom_fi"] as const) {
    const block = b[key];
    const mile = (block.mileage ?? []).filter(vinRegistryMileageRowHasData);
    if (mile.length === 0) {
      lines.push(`${key} mileage: (empty)`);
    } else {
      lines.push(`${key} mileage:`);
      for (const r of mile.slice(0, 40)) {
        lines.push(`  - ${r.date} | ${r.odometer} km | ${r.country}`);
      }
    }
    const inc = (block.incidents ?? []).filter(vinRegistryIncidentRowHasData);
    if (inc.length === 0) {
      lines.push(`${key} incidents: (empty)`);
    } else {
      lines.push(`${key} incidents:`);
      for (const r of inc.slice(0, 20)) {
        lines.push(`  - ${r.date} | ${r.amount} | ${r.country} | ${r.note}`);
      }
    }
    pushClippedNote(lines, `${key} owners`, block.ownersSummary);
    pushClippedNote(lines, `${key} status`, block.statusRecords);
    pushClippedNote(lines, `${key} notes`, block.autoNotes);
    if (key === "finnik" || key === "traficom_fi") pushClippedNote(lines, `${key} AI context`, block.aiContextRaw);
    else pushClippedNote(lines, `${key} RAW`, block.rawUnprocessedData);
  }

  lines.push(
    "COUNTRY HINT: Prefer copying a confirmed country across matching events (same date+EUR or date+km). Leave empty only if nothing confirms it 100%.",
  );

  return lines.join("\n");
}
