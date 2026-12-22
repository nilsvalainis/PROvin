/**
 * Order Copilot — AI JSON atbildes parsēšana (bez server-only; der arī testiem).
 */
import type {
  CopilotAction,
  CopilotConfidence,
  CopilotAiResponse,
  CopilotSourceKey,
} from "@/lib/admin-copilot-types";
import {
  isCopilotClearableField,
  isCopilotSourceKey,
  isVinRegistryCopilotSource,
} from "@/lib/admin-copilot-types";
import {
  AUTO_RECORDS_SERVICE_WORKS_LOCATION_MAX_LEN,
  AUTO_RECORDS_SERVICE_WORKS_MAX_LEN,
} from "@/lib/auto-records-service-works";
import {
  OUTVIN_VEHICLE_INFO_ROWS,
  outvinEquipmentLineHasData,
  type OutvinEquipmentLine,
  type OutvinVehicleInfo,
} from "@/lib/outvin-dealer-types";
import { ltabCertificateHasContent, parseLtabCertificateRaw } from "@/lib/ltab-report-extract";

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function asString(v: unknown, max = 500): string {
  if (typeof v !== "string") return "";
  return v.trim().slice(0, max);
}

function asConfidence(v: unknown): CopilotConfidence {
  const s = asString(v, 16);
  if (s === "high" || s === "medium" || s === "low") return s;
  return "medium";
}

function parseDealerVehicleInfo(raw: unknown): Partial<OutvinVehicleInfo> {
  const o = asRecord(raw);
  if (!o) return {};
  const out: Partial<OutvinVehicleInfo> = {};
  for (const { key } of OUTVIN_VEHICLE_INFO_ROWS) {
    const value = asString(o[key], 160);
    if (value && !/^[-—–]$/.test(value)) out[key] = value;
  }
  return out;
}

function parseDealerEquipment(raw: unknown): OutvinEquipmentLine[] {
  if (!Array.isArray(raw)) return [];
  const out: OutvinEquipmentLine[] = [];
  const seen = new Set<string>();
  for (const item of raw.slice(0, 400)) {
    const o = asRecord(item);
    if (!o) continue;
    const line: OutvinEquipmentLine = {
      code: asString(o.code, 24),
      description: asString(o.description, 400),
    };
    if (!outvinEquipmentLineHasData(line)) continue;
    const key = line.code.trim().toUpperCase() || line.description.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(line);
  }
  return out;
}

function parseAction(raw: unknown): CopilotAction | null {
  const o = asRecord(raw);
  if (!o) return null;
  const type = asString(o.type, 40);
  const sourceRaw = asString(o.source, 32);
  if (!isCopilotSourceKey(sourceRaw)) return null;
  const source: CopilotSourceKey = sourceRaw;
  const confidence = asConfidence(o.confidence);
  const note = asString(o.note, 200);

  if (type === "upsert_incident") {
    return {
      type: "upsert_incident",
      source,
      date: asString(o.date, 40),
      lossAmount: asString(o.lossAmount, 120),
      country: asString(o.country, 80),
      confidence,
      ...(note ? { note } : {}),
    };
  }
  if (type === "upsert_mileage") {
    return {
      type: "upsert_mileage",
      source,
      date: asString(o.date, 40),
      odometer: asString(o.odometer, 32),
      country: asString(o.country, 80),
      confidence,
      ...(note ? { note } : {}),
    };
  }
  if (type === "upsert_vehicle_history_timeline_row") {
    if (source !== "autodna" && source !== "carvertical" && source !== "carfax") return null;
    const date = asString(o.date, 40);
    const description = asString(o.description, 500);
    if (!date || !description) return null;
    const odometer = asString(o.odometer, 32);
    const location = asString(o.location, 200);
    const details = asString(o.details, 600);
    return {
      type: "upsert_vehicle_history_timeline_row",
      source,
      date,
      description,
      country: asString(o.country, 80),
      ...(odometer ? { odometer } : {}),
      ...(location ? { location } : {}),
      ...(details ? { details } : {}),
      confidence,
      ...(note ? { note } : {}),
    };
  }
  if (type === "set_service_history") {
    const text = asString(o.text, 12_000);
    if (!text) return null;
    return {
      type: "set_service_history",
      source: "auto_records",
      text,
      confidence,
      ...(note ? { note } : {}),
    };
  }
  if (type === "upsert_service_work") {
    const works = asString(o.works, AUTO_RECORDS_SERVICE_WORKS_MAX_LEN);
    const date = asString(o.date, 40);
    if (!works || !date) return null;
    return {
      type: "upsert_service_work",
      source: "auto_records",
      date,
      odometer: asString(o.odometer, 32),
      location: asString(o.location, AUTO_RECORDS_SERVICE_WORKS_LOCATION_MAX_LEN),
      works,
      confidence,
      ...(note ? { note } : {}),
    };
  }
  if (type === "set_dealer_vehicle_info") {
    const vehicleInfo = parseDealerVehicleInfo(o.vehicleInfo);
    const equipment = parseDealerEquipment(o.equipment);
    if (Object.keys(vehicleInfo).length === 0 && equipment.length === 0) return null;
    const override = o.override === true;
    return {
      type: "set_dealer_vehicle_info",
      source: "auto_records",
      vehicleInfo,
      ...(equipment.length > 0 ? { equipment } : {}),
      ...(override ? { override: true } : {}),
      confidence,
      ...(note ? { note } : {}),
    };
  }
  if (type === "append_raw") {
    const text = asString(o.text, 12_000);
    if (!text) return null;
    return {
      type: "append_raw",
      source,
      text,
      confidence,
      ...(note ? { note } : {}),
    };
  }
  if (type === "set_registry_fields") {
    if (!isVinRegistryCopilotSource(source)) return null;
    const ownersSummary = asString(o.ownersSummary, 4000);
    const statusRecords = asString(o.statusRecords, 4000);
    const autoNotes = asString(o.autoNotes, 4000);
    if (!ownersSummary && !statusRecords && !autoNotes) return null;
    return {
      type: "set_registry_fields",
      source,
      ownersSummary,
      statusRecords,
      autoNotes,
      confidence,
      ...(note ? { note } : {}),
    };
  }
  if (type === "delete_incident") {
    const date = asString(o.date, 40);
    if (!date) return null;
    const lossAmount = asString(o.lossAmount, 120);
    return {
      type: "delete_incident",
      source,
      date,
      ...(lossAmount ? { lossAmount } : {}),
      confidence,
      ...(note ? { note } : {}),
    };
  }
  if (type === "delete_mileage") {
    const date = asString(o.date, 40);
    if (!date) return null;
    const odometer = asString(o.odometer, 32);
    return {
      type: "delete_mileage",
      source,
      date,
      ...(odometer ? { odometer } : {}),
      confidence,
      ...(note ? { note } : {}),
    };
  }
  if (type === "delete_service_work") {
    const date = asString(o.date, 40);
    if (!date) return null;
    const odometer = asString(o.odometer, 32);
    return {
      type: "delete_service_work",
      source: "auto_records",
      date,
      ...(odometer ? { odometer } : {}),
      confidence,
      ...(note ? { note } : {}),
    };
  }
  if (type === "clear_field") {
    const field = asString(o.field, 40);
    if (!isCopilotClearableField(field)) return null;
    return {
      type: "clear_field",
      source,
      field,
      confidence,
      ...(note ? { note } : {}),
    };
  }
  if (type === "set_ltab_certificate") {
    const certificate = parseLtabCertificateRaw(o.certificate);
    if (!certificate || !ltabCertificateHasContent(certificate)) return null;
    return {
      type: "set_ltab_certificate",
      source: "ltab",
      certificate,
      confidence,
      ...(note ? { note } : {}),
    };
  }
  return null;
}

export function parseCopilotAiPayload(rawJson: string): CopilotAiResponse {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("ai_invalid_json");
  }
  const o = asRecord(parsed);
  if (!o) throw new Error("ai_invalid_json");
  const actionsIn = Array.isArray(o.actions) ? o.actions : [];
  const actions: CopilotAction[] = [];
  for (const item of actionsIn.slice(0, 120)) {
    const a = parseAction(item);
    if (a) actions.push(a);
  }
  return {
    reply: asString(o.reply, 4000) || "Gatavs.",
    actions,
    clarificationNeeded: asString(o.clarificationNeeded, 500),
  };
}
