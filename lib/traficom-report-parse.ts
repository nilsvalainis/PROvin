/**
 * Traficom (Somijas Transport Register) PDF un ielīmēta teksta parseris.
 * Viens ceļš PDF augšupielādei un Copilot ielīmētam tekstam. Nobraukums un
 * negadījumi tiek lasīti, ja izrakstā ir datums + km / bojājums; ja nav, tabulas
 * paliek tukšas (neizdomājam rindas).
 */
import {
  emptyVinRegistryBlock,
  sortVinRegistryMileage,
  sortVinRegistryTimeline,
  type VinRegistryBlockState,
  type VinRegistryIncidentRow,
  type VinRegistryMileageRow,
  type VinRegistryTimelineRow,
} from "@/lib/admin-source-blocks";
import { ADMIN_MILEAGE_PASTE_RAW_MAX_LEN } from "@/lib/admin-raw-field-limits";
import { sanitizeVinRegistryClientLine } from "@/lib/vin-registry-client-text";

const FI = "Somija";

export type TraficomParsedReport = {
  plate: string;
  vin: string;
  ownersSummary: string;
  statusRecords: string;
  autoNotes: string;
  mileage: VinRegistryMileageRow[];
  timeline: VinRegistryTimelineRow[];
  incidents: VinRegistryIncidentRow[];
  aiContextRaw: string;
};

const HEADER_JUNK =
  /^(Vehicle information|Source:\s*Transport Register|Finnish Transport and Communications Agency|PO Box 320, 00059 TRAFICOM.*)$/i;

/** Traficom virsraksti, kurus PDF teksts mēdz salīmēt ar nākamo vārdu („RestrictionsPeriodic…”). */
const TRAFICOM_SECTION_HEADS = [
  "Restrictions",
  "Tax status",
  "Pending data",
  "Decommissioning history",
  "Basic information",
  "Engine details",
  "Use history",
  "Insurance history",
  "Owner history",
];
const GLUED_HEAD_RE = new RegExp(`(^|\\n)(${TRAFICOM_SECTION_HEADS.join("|")})(?=[A-Z])`, "g");

/** Rinda turpinās nākamajā (atvērta iekava vai beidzas ar „a”/„due to”/„of”…). */
function lineContinues(line: string, next: string): boolean {
  if (!/^[a-z)]/.test(next)) return false;
  const opens = (line.match(/\(/g) ?? []).length;
  const closes = (line.match(/\)/g) ?? []).length;
  return opens > closes || /\b(?:a|an|the|due to|of|to|and)$/i.test(line);
}

/** j26: salīmēto virsrakstu atdalīšana + pārnesto rindu savienošana. */
function joinContinuationLines(lines: string[]): string[] {
  const out: string[] = [];
  for (const line of lines) {
    const prev = out[out.length - 1];
    if (prev != null && lineContinues(prev, line)) {
      out[out.length - 1] = `${prev} ${line}`;
    } else {
      out.push(line);
    }
  }
  return out;
}

function linesOf(text: string): string[] {
  const split = text
    .replace(/\u00a0/g, " ")
    .replace(/\r/g, "")
    .replace(GLUED_HEAD_RE, "$1$2\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(
      (line) =>
        line.length > 0 &&
        !/^Page \d+\s*\/\s*\d+$/i.test(line) &&
        !/^\d{1,2}\.\d{1,2}\.\d{4}\s+\d{1,2}:\d{2}$/.test(line) &&
        !HEADER_JUNK.test(line),
    );
  return joinContinuationLines(split);
}

export function looksLikeTraficomReport(text: string): boolean {
  return /traficom|transport register|finnish transport and communications agency/i.test(text);
}

/** Viena / divu rindu „Label / Value” — PDF izraksta ekstrakcijas artefakts. */
function findLabelValue(lines: string[], labelRe: RegExp): string {
  for (let i = 0; i < lines.length; i++) {
    const m = labelRe.exec(lines[i]!);
    if (!m) continue;
    const rest = lines[i]!.slice(m[0].length).trim();
    if (rest) return rest;
    return (lines[i + 1] ?? "").trim();
  }
  return "";
}

/** Visas rindas, kas sākas ar dotu virsrakstu, līdz nākamajam zināmajam virsrakstam. */
function sectionLines(lines: string[], startRe: RegExp, stopRe: RegExp): string[] {
  const startIdx = lines.findIndex((l) => startRe.test(l));
  if (startIdx === -1) return [];
  let endIdx = lines.length;
  for (let i = startIdx + 1; i < lines.length; i++) {
    if (stopRe.test(lines[i]!)) {
      endIdx = i;
      break;
    }
  }
  const startLine = lines[startIdx]!;
  const headed = startRe.exec(startLine);
  const rest = headed ? startLine.slice(headed[0].length).trim() : "";
  return [...(rest ? [rest] : []), ...lines.slice(startIdx + 1, endIdx)];
}

function dateFi(raw: string): string {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(raw.trim());
  if (!m) return raw.trim();
  return `${m[1]!.padStart(2, "0")}.${m[2]!.padStart(2, "0")}.${m[3]}`;
}

const OWNERSHIP_TYPE_RE =
  /(First owner|Second owner|Third owner|Fourth owner|Fifth owner|First operator|Second operator|Third operator|Other operator)/;

function ownershipTypeLv(raw: string): string {
  const t = raw.trim().toLowerCase();
  if (t === "first owner") return "Pirmais īpašnieks";
  if (t === "second owner") return "Otrais īpašnieks";
  if (t === "third owner") return "Trešais īpašnieks";
  if (t === "fourth owner") return "Ceturtais īpašnieks";
  if (t === "fifth owner") return "Piektais īpašnieks";
  if (t === "first operator") return "Pirmais operators (lietotājs)";
  if (t === "second operator") return "Otrais operators (lietotājs)";
  if (t === "third operator") return "Trešais operators (lietotājs)";
  if (t === "other operator") return "Cits operators (lietotājs)";
  return "Īpašnieks";
}

function isOwnerRole(typeRaw: string): boolean {
  return /owner/i.test(typeRaw);
}

type OwnerHistoryRow = { start: string; end: string; name: string; typeRaw: string };

/** „Owner history” tabula — periods (var būt vairākas rindas nosaukumam) + tips. */
function parseOwnerHistory(lines: string[]): OwnerHistoryRow[] {
  const body = sectionLines(
    lines,
    /^Owner history\b/i,
    /^(Engine details|Inspection information|Safety equipment|This information is subject to a fee\.?)/i,
  )
    .filter((l) => !/^(Period|Name|Ownership Type)$/i.test(l))
    .join(" ");
  const rows: OwnerHistoryRow[] = [];
  const rowRe = new RegExp(
    "(\\d{1,2}\\.\\d{1,2}\\.\\d{4})\\s*[\u2013-]\\s*(\\d{1,2}\\.\\d{1,2}\\.\\d{4})?\\s+([\\s\\S]{1,200}?)\\s+" +
      OWNERSHIP_TYPE_RE.source,
    "gi",
  );
  let m: RegExpExecArray | null;
  while ((m = rowRe.exec(body))) {
    rows.push({
      start: m[1] ?? "",
      end: m[2] ?? "",
      name: (m[3] ?? "").trim().replace(/,\s*$/, ""),
      typeRaw: m[4] ?? "",
    });
  }
  return rows;
}

/** „Owner(s)” (spēkā esošie) — datums + nosaukums. */
function parseCurrentOwner(lines: string[]): { start: string; name: string } | null {
  const body = sectionLines(
    lines,
    /^Owner\(s\)$/i,
    /^(Owner history|Engine details|This information is subject to a fee\.?)/i,
  )
    .filter((l) => !/^Starting from$/i.test(l) && !/^Owner\(s\)$/i.test(l))
    .join(" ");
  const m = /(\d{1,2}\.\d{1,2}\.\d{4})\s+([\s\S]{2,160}?)(?=$|\s{2,})/.exec(body.trim());
  if (!m) return null;
  return { start: m[1] ?? "", name: (m[2] ?? "").trim() };
}

const USE_LV: Record<string, string> = {
  private: "Privāta lietošana",
  "sales storage": "Pārdošanā (izplatītāja glabāšana)",
  taxi: "TAXI",
  rental: "Īre",
  "driving school": "Autoskola",
  company: "Uzņēmuma lietošanā",
};

function traficomUseKindLv(raw: string): string {
  return USE_LV[raw.trim().toLowerCase()] ?? raw.trim();
}

type UseHistoryRow = { use: string; start: string };

function parseUseHistory(lines: string[]): UseHistoryRow[] {
  const body = sectionLines(
    lines,
    /^Use history\b/i,
    /^(Decommissioning history|This information is subject to a fee\.?)/i,
  ).filter((l) => !/^(Use|Start date)$/i.test(l));
  const rows: UseHistoryRow[] = [];
  const rowRe = /([A-Za-z][A-Za-z\s]{1,40}?)\s+(\d{1,2}\.\d{1,2}\.\d{4})/g;
  const joined = body.join(" ");
  let m: RegExpExecArray | null;
  while ((m = rowRe.exec(joined))) {
    rows.push({ use: (m[1] ?? "").trim(), start: m[2] ?? "" });
  }
  return rows;
}

type DecommissionRow = { reason: string; start: string; end: string };

function decommissionReasonLv(raw: string): string {
  const t = raw.trim();
  if (/deregistrated due to a damage|due to a damage/i.test(t)) return "bojājuma dēļ";
  if (/export/i.test(t)) return "eksports";
  if (/temporar/i.test(t)) return "īslaicīgi";
  return t ? `${t} ${TRAFICOM_UNTRANSLATED_SUFFIX}` : t;
}

function parseDecommissioningHistory(lines: string[]): DecommissionRow[] {
  const body = sectionLines(lines, /^Decommissioning history\b/i, /^$/).filter(
    (l) => !/^(Reason for decommissioning|Time period)$/i.test(l),
  );
  const joined = body.join(" ");
  const rows: DecommissionRow[] = [];
  const rowRe = /([A-Za-z][A-Za-z\s/]{2,60}?)\s+(\d{1,2}\.\d{1,2}\.\d{4})\s*[\u2013-]\s*(\d{1,2}\.\d{1,2}\.\d{4})?/g;
  let m: RegExpExecArray | null;
  while ((m = rowRe.exec(joined))) {
    rows.push({ reason: (m[1] ?? "").trim(), start: m[2] ?? "", end: m[3] ?? "" });
  }
  return rows;
}

type InsuranceRow = { company: string; start: string; end: string };

function parseInsuranceHistory(lines: string[]): InsuranceRow[] {
  const body = sectionLines(
    lines,
    /^Insurance history\b/i,
    /^(Finnish Transport and Communications Agency|Use history|This information is subject to a fee\.?)/i,
  ).filter((l) => !/^(Company|Start date|End date)$/i.test(l));
  const joined = body.join(" ");
  const rows: InsuranceRow[] = [];
  const rowRe =
    /([A-Za-z][A-Za-z .]{0,60}?)\s+(\d{1,2}\.\d{1,2}\.\d{4})\s*[\u2013-]?\s*(\d{1,2}\.\d{1,2}\.\d{4})/g;
  let m: RegExpExecArray | null;
  while ((m = rowRe.exec(joined))) {
    rows.push({
      company: (m[1] ?? "").trim(),
      start: m[2] ?? "",
      end: m[3] ?? "",
    });
  }
  return rows;
}

function parseKmToken(raw: string): string {
  const m = /(\d{1,3}(?:[\s.,]\d{3})+|\d{4,7})\s*(?:km)\b/i.exec(raw);
  if (!m) return "";
  const digits = m[1]!.replace(/[^\d]/g, "");
  if (digits.length < 3 || digits.length > 7) return "";
  const n = Number(digits);
  if (!Number.isFinite(n) || n < 1) return "";
  return String(n);
}

function originFromMileageEvent(event: string): string {
  const t = event.toLowerCase();
  if (/inspect|apskate|katsastus|syn\b/i.test(t)) return "Apskate";
  if (/odometer|mileage|mittari|kilometr/i.test(t)) return "Reģistrs";
  return "Reģistrs";
}

/** Nobraukums: datums + km, ja izrakstā publicēts (apskate, odometra rinda). */
function parseMileageHistory(lines: string[]): VinRegistryMileageRow[] {
  const body = sectionLines(
    lines,
    /^(Inspection information|Inspection history|Odometer|Mileage|Kilometre reading|Odometer reading)\b/i,
    /^(Safety equipment|Vehicle consumption|Body details|Owners|Engine details|Insurance history|Use history|Decommissioning history|Basic information)\b/i,
  );
  const joined = [...body, ...lines.filter((l) => /\bkm\b/i.test(l) && /\d{1,2}\.\d{1,2}\.\d{4}/.test(l))];
  const rows: VinRegistryMileageRow[] = [];
  const seen = new Set<string>();
  const rowRe =
    /(\d{1,2}\.\d{1,2}\.\d{4})[^\n]{0,80}?(\d{1,3}(?:[\s.,]\d{3})+|\d{4,7})\s*km\b|\b(\d{1,3}(?:[\s.,]\d{3})+|\d{4,7})\s*km\b[^\n]{0,80}?(\d{1,2}\.\d{1,2}\.\d{4})/gi;
  for (const chunk of joined) {
    let m: RegExpExecArray | null;
    const re = new RegExp(rowRe.source, "gi");
    while ((m = re.exec(chunk))) {
      const dateRaw = m[1] || m[4] || "";
      const kmRaw = m[2] || m[3] || "";
      const km = parseKmToken(`${kmRaw} km`);
      if (!dateRaw || !km) continue;
      const date = dateFi(dateRaw);
      const key = `${date}|${km}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({
        date,
        odometer: km,
        country: FI,
        origin: originFromMileageEvent(chunk),
      });
    }
  }
  return rows;
}

const INCIDENT_NOTE_LV: Array<{ re: RegExp; lv: string }> = [
  { re: /collision|crash/i, lv: "Sadursme" },
  { re: /accident|liikennevahinko/i, lv: "Ceļu satiksmes negadījums" },
  { re: /damage|bojāj|vahinko/i, lv: "Bojājums" },
];

function incidentNoteLv(raw: string): string {
  const known = INCIDENT_NOTE_LV.find((r) => r.re.test(raw));
  if (known) return known.lv;
  const cleaned = raw.replace(/\s+/g, " ").trim();
  return cleaned.slice(0, 180);
}

function parseAccidentHistory(lines: string[]): VinRegistryIncidentRow[] {
  const body = sectionLines(
    lines,
    /^(Accident history|Damage history|Accident information|Claims? history|Collision)\b/i,
    /^(Insurance history|Use history|Decommissioning history|Engine details|Inspection information|Owners|Basic information)\b/i,
  );
  const rows: VinRegistryIncidentRow[] = [];
  const rowRe =
    /(\d{1,2}\.\d{1,2}\.\d{4})\s+([\s\S]{3,160}?)(?=(?:\d{1,2}\.\d{1,2}\.\d{4})|$)/g;
  const joined = body.join(" ");
  let m: RegExpExecArray | null;
  while ((m = rowRe.exec(joined))) {
    const noteRaw = (m[2] ?? "").trim();
    if (!noteRaw || /^(date|amount|description|type)$/i.test(noteRaw)) continue;
    const amountM = /(\d{1,3}(?:[ .,]\d{3})*(?:[.,]\d{2})?)\s*€/.exec(noteRaw);
    rows.push({
      date: dateFi(m[1] ?? ""),
      amount: amountM ? amountM[0].replace(/\s+/g, " ") : "",
      country: FI,
      note: incidentNoteLv(noteRaw.replace(/\d{1,3}(?:[ .,]\d{3})*(?:[.,]\d{2})?\s*€/, "").trim()),
    });
  }
  return rows;
}

const RESTRICTION_LV: Array<{ re: RegExp; lv: string; redFlag: boolean }> = [
  {
    re: /periodic inspection not performed\/approved/i,
    lv: "Tehniskā apskate nav nokārtota / apstiprināta.",
    redFlag: true,
  },
  {
    re: /vehicle decommissioning\s*\(\s*deregistrated due to a damage\s*\)/i,
    lv: "Auto noņemts no reģistra bojājuma dēļ.",
    redFlag: true,
  },
  { re: /temporary decommissioning|temporarily decommissioned/i, lv: "Auto īslaicīgi noņemts no reģistra.", redFlag: true },
  { re: /vehicle decommissioning\s*\(\s*export/i, lv: "Auto noņemts no reģistra (eksports).", redFlag: false },
  { re: /vehicle decommissioning\s*\(\s*reregistration abroad\s*\)/i, lv: "Auto noņemts no reģistra (reģistrēts ārzemēs).", redFlag: true },
  { re: /vehicle decommissioning/i, lv: "Auto noņemts no reģistra.", redFlag: true },
  { re: /prohibition of driving or use/i, lv: "Transportlīdzeklim noteikts braukšanas / lietošanas aizliegums.", redFlag: true },
  { re: /notification of transfer entry/i, lv: "Reģistrā ir paziņojums par īpašuma maiņu.", redFlag: false },
  { re: /^export\b/i, lv: "Eksports.", redFlag: false },
];

/** Nodokļu statusa rindas LV; nezināmas - angliski ar „(oriģināls)” (Nils 24.10). */
const TAX_STATUS_LV: Array<{ re: RegExp; lv: string }> = [
  { re: /^no unpaid vehicle tax$/i, lv: "nav nesamaksāta transportlīdzekļa nodokļa" },
  { re: /^no unpaid additional tax$/i, lv: "nav nesamaksāta papildu (dīzeļa) nodokļa" },
  { re: /^(?:there is )?unpaid vehicle tax/i, lv: "ir nesamaksāts transportlīdzekļa nodoklis" },
  { re: /^(?:there is )?unpaid additional tax/i, lv: "ir nesamaksāts papildu (dīzeļa) nodoklis" },
];

export const TRAFICOM_UNTRANSLATED_SUFFIX = "(oriģināls)";

const DRIVING_POWER_LV: Record<string, string> = {
  petrol: "benzīns",
  diesel: "dīzelis",
  electricity: "elektrība",
  gas: "gāze",
  hydrogen: "ūdeņradis",
  ethanol: "etanols",
};

function drivingPowerLv(raw: string): string {
  const parts = raw.split("/").map((p) => DRIVING_POWER_LV[p.trim().toLowerCase()]);
  if (parts.every(Boolean)) {
    const lv = parts.join(" / ");
    return lv.charAt(0).toUpperCase() + lv.slice(1);
  }
  return `${raw} ${TRAFICOM_UNTRANSLATED_SUFFIX}`;
}

function pendingDataLv(raw: string): string {
  if (/notification of transfer entry/i.test(raw)) return "reģistrā ir paziņojums par īpašuma maiņu";
  return `${raw} ${TRAFICOM_UNTRANSLATED_SUFFIX}`;
}

function restrictionLv(raw: string): string {
  const known = RESTRICTION_LV.find((r) => r.re.test(raw));
  return known ? known.lv : `${raw} ${TRAFICOM_UNTRANSLATED_SUFFIX}`;
}

export function parseTraficomReport(text: string): TraficomParsedReport | null {
  if (!looksLikeTraficomReport(text)) return null;
  const lines = linesOf(text);
  if (lines.length === 0) return null;

  const plate = findLabelValue(lines, /^Registration number\b/i);
  const vin = findLabelValue(lines, /^(Vehicle identification number \(VIN\)|VIN)(?:\s+|$)/i);
  const make = findLabelValue(lines, /^Make\b/i);
  const commercialName = findLabelValue(lines, /^Commercial name\b/i);
  const vehicleCategory = findLabelValue(lines, /^Vehicle category\b/i);
  const vehicleStatus = findLabelValue(lines, /^Vehicle status\b/i);
  const dateOfEntryIntoService = findLabelValue(lines, /^Date of entry into service\b/i);
  const firstRegistrationInFinland = findLabelValue(lines, /^First registration in Finland\b/i);
  const nextInspectionPeriod = findLabelValue(lines, /^Next inspection period\b/i);
  const drivingPower = findLabelValue(lines, /^Driving power\b/i);
  const transferDate = findLabelValue(lines, /^Date of transfer\b/i);
  const pendingData = findLabelValue(lines, /^Pending data\b/i);

  // j26: beigu virsraksts bez `\b` (PDF tekstā var būt salīmēts ar nākamo vārdu).
  const taxStatusLines = sectionLines(lines, /^Tax status\b/i, /^(Restrictions|Pending data|Basic information)/i);
  const restrictionLines = sectionLines(lines, /^Restrictions/i, /^(Pending data|Basic information|Tax details)/i);

  const ownerHistory = parseOwnerHistory(lines);
  const currentOwner = parseCurrentOwner(lines);
  const useHistory = parseUseHistory(lines);
  const decommission = parseDecommissioningHistory(lines);
  const insuranceHistory = parseInsuranceHistory(lines);
  const mileage = parseMileageHistory(lines);
  const accidentIncidents = parseAccidentHistory(lines);

  // Īpašnieku skaits: unikāli nosaukumi ar owner (ne operator) lomu + spēkā esošais īpašnieks.
  const ownerNames = new Set<string>();
  for (const row of ownerHistory) {
    if (isOwnerRole(row.typeRaw) && row.name) ownerNames.add(row.name.toLowerCase());
  }
  if (currentOwner?.name) ownerNames.add(currentOwner.name.toLowerCase());
  const ownerCount = ownerNames.size;

  const ownersSummaryLines: string[] = [];
  for (const row of ownerHistory) {
    if (!row.name) continue;
    const period = row.end ? `${dateFi(row.start)} - ${dateFi(row.end)}` : dateFi(row.start);
    ownersSummaryLines.push(`${period} ${ownershipTypeLv(row.typeRaw)}: ${row.name}`);
  }
  if (currentOwner?.name) {
    ownersSummaryLines.push(`${dateFi(currentOwner.start)} - Īpašnieks: ${currentOwner.name}`);
  }
  if (ownerCount > 0) ownersSummaryLines.push(`Īpašnieku skaits Somijā: ${ownerCount}.`);
  const ownersSummary = ownersSummaryLines
    .map((l) => sanitizeVinRegistryClientLine(l))
    .filter(Boolean)
    .join("\n");

  const statusLines: string[] = [];
  if (plate) statusLines.push(`Numurs: ${plate}`);
  if (vehicleStatus) {
    statusLines.push(
      /decommission/i.test(vehicleStatus)
        ? "Statuss: noņemts no reģistra (Decommissioned)."
        : /^in traffic$/i.test(vehicleStatus.trim())
          ? "Statuss: reģistrēts, satiksmē."
          : `Statuss: ${vehicleStatus} ${TRAFICOM_UNTRANSLATED_SUFFIX}`,
    );
  }
  if (nextInspectionPeriod) statusLines.push(`Nākamā tehniskā apskate: ${nextInspectionPeriod}`);
  if (drivingPower) statusLines.push(`Dzinēja veids: ${drivingPowerLv(drivingPower)}`);
  for (const raw of taxStatusLines) {
    if (!raw) continue;
    const known = TAX_STATUS_LV.find((t) => t.re.test(raw));
    statusLines.push(`Nodokļu statuss: ${known ? `${known.lv}.` : `${raw} ${TRAFICOM_UNTRANSLATED_SUFFIX}`}`);
  }
  for (const raw of restrictionLines) {
    if (raw) statusLines.push(`Ierobežojumi: ${restrictionLv(raw)}`);
  }
  for (const row of decommission) {
    const period = row.end ? `${dateFi(row.start)} - ${dateFi(row.end)}` : `no ${dateFi(row.start)}`;
    statusLines.push(`Izņemšana no uzskaites (${period}): ${decommissionReasonLv(row.reason)}.`);
  }
  if (insuranceHistory.length > 0) {
    statusLines.push(`Apdrošinātāju vēsture Somijā: ${insuranceHistory.length} ieraksti avotā.`);
  }
  const statusRecords = statusLines
    .map((l) => sanitizeVinRegistryClientLine(l))
    .filter(Boolean)
    .join("\n");

  const autoNotesSet = new Set<string>();
  if (/prohibition of driving or use/i.test(text)) {
    autoNotesSet.add("Transportlīdzeklim noteikts braukšanas / lietošanas aizliegums.");
  }
  for (const raw of restrictionLines) {
    if (raw) autoNotesSet.add(restrictionLv(raw));
  }
  const autoNotesLines: string[] = [...autoNotesSet].filter(Boolean);
  for (const row of decommission) {
    const reason = decommissionReasonLv(row.reason);
    const period = row.end ? `${dateFi(row.start)} - ${dateFi(row.end)}` : `${dateFi(row.start)} -`;
    autoNotesLines.push(`Noņemts no reģistra (${period}): ${reason}.`);
  }
  if (pendingData) autoNotesLines.push(`Neapstiprināti dati: ${pendingDataLv(pendingData)}.`);
  const autoNotes = autoNotesLines
    .map((l) => sanitizeVinRegistryClientLine(l))
    .filter(Boolean)
    .join("\n");

  const kmByDate = new Map(mileage.map((r) => [r.date, r.odometer]));

  const timeline: VinRegistryTimelineRow[] = [];
  if (dateOfEntryIntoService) {
    const d = dateFi(dateOfEntryIntoService);
    // j26: Traficom dod pirmās lietošanas datumu JEBKURĀ valstī - valsti neizdomājam.
    // Somija tikai tad, ja datums sakrīt ar „First registration in Finland”.
    const fiFirst = firstRegistrationInFinland ? dateFi(firstRegistrationInFinland) : "";
    timeline.push({
      date: d,
      odometer: kmByDate.get(d) ?? "",
      country: fiFirst && fiFirst === d ? FI : "",
      event: "Nodošana ekspluatācijā",
    });
  }
  if (firstRegistrationInFinland) {
    const d = dateFi(firstRegistrationInFinland);
    timeline.push({
      date: d,
      odometer: kmByDate.get(d) ?? "",
      country: FI,
      event: "Pirmā reģistrācija Somijā",
    });
  }
  if (transferDate) {
    timeline.push({ date: dateFi(transferDate), odometer: "", country: FI, event: "Paziņojums par īpašnieka maiņu" });
  }
  for (const row of ownerHistory) {
    if (!row.start) continue;
    timeline.push({
      date: dateFi(row.start),
      odometer: "",
      country: FI,
      event: `${ownershipTypeLv(row.typeRaw)}: ${row.name}`,
    });
  }
  if (currentOwner?.start) {
    timeline.push({
      date: dateFi(currentOwner.start),
      odometer: "",
      country: FI,
      event: `Īpašnieks: ${currentOwner.name}`,
    });
  }
  for (const row of useHistory) {
    if (!row.start) continue;
    timeline.push({
      date: dateFi(row.start),
      odometer: "",
      country: FI,
      event: `Lietošanas veids: ${traficomUseKindLv(row.use)}`,
    });
  }
  for (const row of decommission) {
    if (!row.start) continue;
    const reason = decommissionReasonLv(row.reason);
    timeline.push({
      date: dateFi(row.start),
      odometer: "",
      country: FI,
      event: `Noņemts no reģistra ${reason}`,
    });
  }
  for (const row of insuranceHistory) {
    if (!row.start) continue;
    const period = row.end ? `${dateFi(row.start)} - ${dateFi(row.end)}` : dateFi(row.start);
    timeline.push({
      date: dateFi(row.start),
      odometer: "",
      country: FI,
      event: `Apdrošināšana: ${row.company} (${period})`,
    });
  }

  for (const row of mileage) {
    if (!row.date) continue;
    timeline.push({
      date: row.date,
      odometer: row.odometer,
      country: FI,
      event: row.origin === "Apskate" ? "Tehniskā apskate" : "Nobraukuma ieraksts",
    });
  }

  const incidents: VinRegistryIncidentRow[] = [...accidentIncidents];
  const incidentKeys = new Set(incidents.map((r) => `${r.date}|${r.note}`));
  for (const row of decommission) {
    const reason = decommissionReasonLv(row.reason);
    if (!row.start || !/bojāj/i.test(reason)) continue;
    const next = {
      date: dateFi(row.start),
      amount: "",
      country: FI,
      note: `Noņemts no reģistra ${reason}`,
    };
    const key = `${next.date}|${next.note}`;
    if (incidentKeys.has(key)) continue;
    incidentKeys.add(key);
    incidents.push(next);
  }

  const context: string[] = ["Somijas oficiālais reģistrs (Traficom)"];
  if (make || commercialName) context.push(`Marka / modelis: ${[make, commercialName].filter(Boolean).join(" ")}`);
  if (vehicleCategory) context.push(`Kategorija: ${vehicleCategory}`);
  if (statusRecords) context.push(statusRecords);
  if (ownersSummary) context.push(`Īpašnieki:\n${ownersSummary}`);
  if (autoNotes) context.push(`Piezīmes:\n${autoNotes}`);

  return {
    plate,
    vin,
    ownersSummary,
    statusRecords,
    autoNotes,
    mileage,
    timeline,
    incidents,
    aiContextRaw: context.join("\n").slice(0, ADMIN_MILEAGE_PASTE_RAW_MAX_LEN),
  };
}

export function traficomParseSummary(parsed: TraficomParsedReport): string {
  const plate = parsed.plate ? ` ${parsed.plate}` : "";
  const km = parsed.mileage.length > 0 ? `, ${parsed.mileage.length} nobraukuma rindas` : "";
  const hits = parsed.incidents.length > 0 ? `, ${parsed.incidents.length} negadījumi` : "";
  return `Somijas reģistrs${plate}: ${parsed.timeline.length} laikposma notikumi${km}${hits}.`;
}

/** Strukturētos laukus atjauno. AI kontekstu aizpilda tikai ja tas ir tukšs. */
export function applyTraficomReportToBlock(
  existing: VinRegistryBlockState | null | undefined,
  text: string,
): { block: VinRegistryBlockState; summary: string } | null {
  const parsed = parseTraficomReport(text);
  if (!parsed) return null;
  const base = existing ?? emptyVinRegistryBlock();
  const block: VinRegistryBlockState = {
    ...base,
    ...(parsed.timeline.length > 0 ? { timeline: sortVinRegistryTimeline(parsed.timeline) } : {}),
    ...(parsed.mileage.length > 0 ? { mileage: sortVinRegistryMileage(parsed.mileage) } : {}),
    ...(parsed.incidents.length > 0 ? { incidents: parsed.incidents } : {}),
    ...(parsed.ownersSummary ? { ownersSummary: parsed.ownersSummary } : {}),
    ...(parsed.statusRecords ? { statusRecords: parsed.statusRecords } : {}),
    ...(parsed.autoNotes ? { autoNotes: parsed.autoNotes } : {}),
    ...((base.aiContextRaw ?? "").trim() ? {} : { aiContextRaw: parsed.aiContextRaw }),
  };
  return { block, summary: traficomParseSummary(parsed) };
}

/**
 * Saglabāts (vecs / ar roku ielikts) Traficom statusa teksts angliski -> latviski renderēšanas laikā (04.12: klienta PDF
 * nerāda angļu «Vehicle status: Decommissioned.»). Latviskas rindas netiek aiztiktas.
 */
export function translateStoredTraficomText(text: string): string {
  if (!/[A-Za-z]{4}/.test(text) || !/vehicle (?:status|decommissioning)|periodic inspection|pending data|notification of transfer|unpaid (?:additional|vehicle)|prohibition of driving/i.test(text)) return text;
  // Vecais parsētājs sadalīja «(Deregistrated due to a / damage)» divās rindās.
  const joined = text.replace(/(Deregistrated due to a)\s*\n(?:[^:\n]+:\s*)?(damage\))/gi, "$1 $2");
  return joined
    .split("\n")
    .map((line) => {
      const l = line.trim();
      let m = /^Vehicle status:\s*(.+?)\.?$/i.exec(l);
      if (m) return /decommission/i.test(m[1]!) ? "Statuss: noņemts no reģistra." : /^in traffic$/i.test(m[1]!.trim()) ? "Statuss: reģistrēts, satiksmē." : line;
      m = /^(?:Restrictions?:|(Nodokļu statuss|Ierobežojumi|Neapstiprināti dati):)?\s*(.+?)\.?$/i.exec(l);
      const prefix = m?.[1] ?? "";
      const body = (m?.[2] ?? l).replace(/\s*\(oriģināls\)$/i, "").replace(/^Restrictions?\s*/i, "").trim();
      if (!/^[A-Za-z]/.test(body) || /[āčēģīķļņšūž]/i.test(body)) return line;
      if (/^Periodic inspection not performed/i.test(body)) {
        const transfer = /notification of transfer entry/i.test(body) ? " Neapstiprināti dati: reģistrā ir paziņojums par īpašuma maiņu." : "";
        return `Tehniskā apskate nav nokārtota / apstiprināta.${transfer}`;
      }
      const tax = TAX_STATUS_LV.find((t) => t.re.test(body));
      if (tax) return `Nodokļu statuss: ${tax.lv}.`;
      if (/notification of transfer entry/i.test(body)) {
        return prefix === "Neapstiprināti dati" ? "Neapstiprināti dati: reģistrā ir paziņojums par īpašuma maiņu." : prefix === "Ierobežojumi" || /^Restrictions?:/i.test(l) ? "Ierobežojumi: Reģistrā ir paziņojums par īpašuma maiņu." : "Reģistrā ir paziņojums par īpašuma maiņu.";
      }
      const known = RESTRICTION_LV.find((r) => r.re.test(body));
      if (known) return `${prefix || "Ierobežojumi"}: ${known.lv}`;
      return line;
    })
    .join("\n");
}
