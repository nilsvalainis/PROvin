import { formatAutoRecordsDateForOutput } from "@/lib/auto-records-paste-parse";
import { capitalizeServiceField, formatServiceWorksLines } from "@/lib/service-works-lines";
import { repairDealerImportText } from "@/lib/dealer-text-repair";
import { milesToKmRounded } from "@/lib/miles-to-km";
import { dropFutureDatedRows } from "@/lib/future-date-guard";

export const ONEAUTO_SOURCE_TAG = "oneautoapi" as const;

export const ONEAUTO_PRODUCT_IDS = [
  "vin_decoder",
  "oe_vin_lookup",
  "oe_build_sheet",
  "oe_service_history",
  "oe_service_schedule",
] as const;

export type OneautoProductId = (typeof ONEAUTO_PRODUCT_IDS)[number];

/** Jauns pasūtījums: ieķeksēts tikai servisa vēstures produkts. */
export const ONEAUTO_DEFAULT_PRODUCT_IDS: readonly OneautoProductId[] = ["oe_service_history"];

export type OneautoProduct = {
  id: OneautoProductId;
  label: string;
  hint: string;
  /** Cena eiro centos (0.18 € = 18). */
  priceCents: number;
  /** Relatīvs ceļš pret `ONEAUTO_API_BASE_URL`. */
  path: string;
};

export const ONEAUTO_PRODUCTS: readonly OneautoProduct[] = [
  {
    id: "vin_decoder",
    label: "VIN Decoder",
    hint: "",
    priceCents: 18,
    // Cartell VIN Decoder (18c PAYG, visas markas). /ezyvin/vinlookup/ ir cits produkts (OE VIN Lookup).
    path: "/cartell/vindecoder",
  },
  {
    id: "oe_vin_lookup",
    label: "OE VIN Lookup (Europe)",
    hint: "Motors, komplektācija, krāsa",
    priceCents: 36,
    path: "/ezyvin/vinlookup/",
  },
  {
    id: "oe_build_sheet",
    label: "OE Build Sheet (Europe)",
    hint: "Rūpnīcas aprīkojums, PR kodi, krāsas",
    priceCents: 195,
    // v2 ir asinhronā (202 → poll). Bez /v2 OneAuto atbild ar „API is not available”, pat ja slēdzis ON.
    path: "/oneauto/oebuildsheeteuropefromvin/v2",
  },
  {
    id: "oe_service_history",
    label: "OE Service History (Europe)",
    hint: "Dīlera servisa ieraksti",
    priceCents: 300,
    path: "/ezyvin/servicehistory/",
  },
  {
    // Nils 02.12.2026: 2,10 € «Per Result» (maksā tikai par rezultātu). Tikai ar admina izvēli.
    id: "oe_service_schedule",
    label: "OE Service Schedule (Europe)",
    hint: "Ražotāja apkopju grafiks",
    priceCents: 210,
    path: "/oneauto/oeserviceschedulefromvin/v2",
  },
] as const;

export function isOneautoProductId(v: string): v is OneautoProductId {
  return (ONEAUTO_PRODUCT_IDS as readonly string[]).includes(v);
}

export function parseOneautoProductIds(raw: unknown): OneautoProductId[] {
  if (!Array.isArray(raw)) return [];
  const out: OneautoProductId[] = [];
  const seen = new Set<OneautoProductId>();
  for (const item of raw) {
    if (typeof item !== "string" || !isOneautoProductId(item) || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

export function oneautoProductsCostCents(ids: readonly OneautoProductId[]): number {
  let sum = 0;
  for (const id of ids) {
    const p = ONEAUTO_PRODUCTS.find((x) => x.id === id);
    if (p) sum += p.priceCents;
  }
  return sum;
}

/** 24h mīkstais cooldown vienam VIN+produktam; operators var apzināti pārrakstīt. */
export const ONEAUTO_SOFT_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export type OneautoResultLike = {
  ok?: boolean;
  error?: string;
  payload?: unknown;
  httpStatus?: number;
  message?: string;
  fallback?: string;
};

export type OneautoResultTone = "ok" | "pending" | "problem";

/** Iekasējam tikai produktus ar reāliem datiem. no_data / kļūda / pending = €0.00. */
export function oneautoChargedCostCents(
  ids: readonly OneautoProductId[],
  results: Partial<Record<OneautoProductId, OneautoResultLike>>,
): number {
  const charged = ids.filter((id) => {
    const r = results[id];
    // OneAuto iekasē tikai «200 OK» (docs.oneautoapi.com «Utilisations»): 204/206 nav maksas, arī vecos ierakstos.
    if (r?.httpStatus != null && r.httpStatus !== 200) return false;
    return r != null && oneautoResultTone(r) === "ok";
  });
  return oneautoProductsCostCents(charged);
}

export function oneautoResultIsNoData(result: OneautoResultLike): boolean {
  // 204 No Content (arī veci ieraksti ar ok:true) - nav datu, nav maksas.
  return result.error === "no_data" || result.httpStatus === 204 || oneautoPayloadIsNoData(result.payload, result.error ?? "");
}

export function oneautoResultIsUnavailable(result: OneautoResultLike): boolean {
  return (
    result.error === "api_unavailable" ||
    oneautoPayloadIsApiUnavailable(result.payload, result.error ?? "")
  );
}

export function oneautoResultIsPending(result: OneautoResultLike): boolean {
  return result.error === "pending" || oneautoPayloadIsPending(undefined, result.payload);
}

export function oneautoResultTone(result: OneautoResultLike): OneautoResultTone {
  if (oneautoResultIsPending(result)) return "pending";
  if (result.ok === true && !oneautoResultIsNoData(result) && !oneautoResultIsUnavailable(result)) {
    return "ok";
  }
  return "problem";
}

/** 03.12: OEM atbildēja «nav datu» (no_data, 204, 206) - nav kļūda, nav maksas. UI rāda neitrāli. */
export function oneautoResultIsEmptyNoCharge(result: OneautoResultLike): boolean {
  if (oneautoResultIsPending(result)) return false;
  return result.error === "http_206" || result.httpStatus === 206 || oneautoResultIsNoData(result);
}

export function oneautoProductStatusLabel(result: OneautoResultLike): string {
  if (oneautoResultIsPending(result)) return "gaida OEM";
  if (oneautoResultIsEmptyNoCharge(result)) {
    return result.fallback ? "nav datu · bez maksas · fallback: lokālais VIN dekodējums" : "nav datu · bez maksas";
  }
  if (oneautoResultIsUnavailable(result)) return "API nav pieejams";
  if (result.error === "service_not_enabled") return "Your Plan: slēdzis OFF (nav iekasēts)";
  if (result.error === "upstream_error" || (typeof result.httpStatus === "number" && result.httpStatus >= 500)) {
    return "OneAuto serveris īslaicīgi nepieejams (503) - atkārtosim automātiski · nav iekasēts";
  }
  if (oneautoResultTone(result) === "ok") return "ielādēts";
  return result.error?.trim() || "kļūda";
}

export function oneautoSelectedHaveProblem(
  selected: readonly OneautoProductId[],
  results: Partial<Record<OneautoProductId, OneautoResultLike>>,
): boolean {
  return selected.some((id) => {
    const r = results[id];
    return r != null && oneautoResultTone(r) === "problem";
  });
}

/** Tikai īstas kļūdas (ne «nav datu» / 204 / 206) - sarkanajam brīdinājumam. */
export function oneautoSelectedHaveError(
  selected: readonly OneautoProductId[],
  results: Partial<Record<OneautoProductId, OneautoResultLike>>,
): boolean {
  return selected.some((id) => {
    const r = results[id];
    return r != null && oneautoResultTone(r) === "problem" && !oneautoResultIsEmptyNoCharge(r);
  });
}

/**
 * 03.12: paziņojumam - kuri produkti deva datus un kuri ne.
 * «Ir dati: VIN Decoder, OE Build Sheet (Europe). Nav datu (bez maksas): OE VIN Lookup (Europe).»
 */
export function oneautoIngestProductsSummary(
  selected: readonly OneautoProductId[],
  results: Partial<Record<OneautoProductId, OneautoResultLike>>,
): { withData: number; total: number; text: string } {
  const label = (id: OneautoProductId) => ONEAUTO_PRODUCTS.find((p) => p.id === id)?.label ?? id;
  const ok: string[] = [];
  const empty: string[] = [];
  const pending: string[] = [];
  const failed: string[] = [];
  for (const id of selected) {
    const r = results[id];
    if (!r) continue;
    const tone = oneautoResultTone(r);
    if (tone === "ok") ok.push(label(id));
    else if (tone === "pending") pending.push(label(id));
    else if (oneautoResultIsEmptyNoCharge(r)) empty.push(label(id));
    else failed.push(label(id));
  }
  const parts = [
    ok.length ? `Ir dati: ${ok.join(", ")}.` : "",
    empty.length ? `Nav datu (bez maksas): ${empty.join(", ")}.` : "",
    pending.length ? `Vēl apstrādā: ${pending.join(", ")}.` : "",
    failed.length ? `Kļūda: ${failed.join(", ")}.` : "",
  ].filter(Boolean);
  return { withData: ok.length, total: ok.length + empty.length + pending.length + failed.length, text: parts.join(" ") };
}

/** Veiksmīgi ielādētie produkti, kam vēl nav pagājušas 24h (mīkstais cooldown). */
export function oneautoProductsInSoftCooldown(
  selected: readonly OneautoProductId[],
  results: Partial<Record<OneautoProductId, OneautoResultLike>>,
  fetchedAt: string,
  nowMs = Date.now(),
): OneautoProductId[] {
  const fetched = Date.parse(fetchedAt);
  if (!Number.isFinite(fetched) || nowMs - fetched >= ONEAUTO_SOFT_COOLDOWN_MS) return [];
  return selected.filter((id) => {
    const r = results[id];
    return r != null && oneautoResultTone(r) === "ok";
  });
}

export function formatOneautoCostEur(cents: number): string {
  const n = Math.max(0, cents) / 100;
  return `€${n.toFixed(2)}`;
}

export type OneautoKvRow = { label: string; value: string };
export type OneautoServiceEvent = { date: string; odometer: string; place: string; works: string };

export type OneautoDisplaySections = {
  equipment: OneautoKvRow[];
  serviceTimeline: OneautoServiceEvent[];
  powertrain: OneautoKvRow[];
};

export function emptyOneautoKvRow(): OneautoKvRow {
  return { label: "", value: "" };
}

export function emptyOneautoServiceEvent(): OneautoServiceEvent {
  return { date: "", odometer: "", place: "", works: "" };
}

export function padOneautoKvRows(rows: OneautoKvRow[]): OneautoKvRow[] {
  return rows.length > 0 ? rows : [emptyOneautoKvRow()];
}

export function padOneautoServiceRows(rows: OneautoServiceEvent[]): OneautoServiceEvent[] {
  return rows.length > 0 ? rows : [emptyOneautoServiceEvent()];
}

export function oneautoKvRowHasData(row: OneautoKvRow): boolean {
  return Boolean(row.label.trim() && row.value.trim());
}

export function oneautoServiceEventHasData(ev: OneautoServiceEvent): boolean {
  return Boolean(ev.date.trim() || ev.odometer.trim() || ev.place.trim() || ev.works.trim());
}

export function filledOneautoKvRows(rows: readonly OneautoKvRow[] | null | undefined): OneautoKvRow[] {
  return (rows ?? []).filter(oneautoKvRowHasData);
}

function serviceEventTime(raw: string): number | null {
  const t = raw.trim();
  let m = t.match(/\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/);
  if (m) return Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = t.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return null;
}

function serviceEventKm(raw: string): number | null {
  const digits = raw.replace(/\D/g, "");
  const n = digits ? Number.parseInt(digits, 10) : 0;
  return n > 0 ? n : null;
}

function serviceEventTokens(raw: string): Set<string> {
  return new Set(
    raw
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length >= 3),
  );
}

/**
 * OneAuto API dublikāts: vēlāka datuma ieraksts ar to pašu km un gandrīz tiem pašiem darbiem kā agrāks ieraksts
 * (datums pārvilkts uz pasūtījuma laiku, piem. 30.06.2023 -> 23.07.2026). Tas nav jauns nobraukuma punkts.
 */
export function dropDuplicateOneautoServiceEvents(rows: OneautoServiceEvent[]): OneautoServiceEvent[] {
  return rows.filter((e, i) => {
    const km = serviceEventKm(e.odometer);
    const t = serviceEventTime(e.date);
    if (km == null || t == null) return true;
    const tokens = serviceEventTokens(e.works);
    if (tokens.size < 2) return true;
    return !rows.some((o, j) => {
      if (j === i) return false;
      const ot = serviceEventTime(o.date);
      if (ot == null || ot >= t || serviceEventKm(o.odometer) !== km) return false;
      const ot2 = serviceEventTokens(o.works);
      if (ot2.size < 2) return false;
      let common = 0;
      for (const w of tokens) if (ot2.has(w)) common += 1;
      return common / (tokens.size + ot2.size - common) >= 0.6;
    });
  });
}

export function filledOneautoServiceEvents(
  rows: OneautoServiceEvent[] | null | undefined,
): OneautoServiceEvent[] {
  return (rows ?? []).filter(oneautoServiceEventHasData);
}

/** Darbu saraksts: katrs darbs savā rindā, bez ikonām, pirmais burts liels. */
export function formatOneautoWorksText(raw: string): string {
  return formatServiceWorksLines(raw);
}

export function normalizeOneautoKvRow(row: OneautoKvRow): OneautoKvRow {
  return {
    label: repairDealerImportText(row.label).replace(/\s+/g, " ").trim().slice(0, 200),
    value: repairDealerImportText(row.value).replace(/\s+/g, " ").trim().slice(0, 2000),
  };
}

export function normalizeOneautoServiceEvent(ev: OneautoServiceEvent): OneautoServiceEvent {
  return {
    date: formatAutoRecordsDateForOutput(ev.date) || ev.date.trim().slice(0, 40),
    odometer: ev.odometer.replace(/\s+/g, " ").trim().slice(0, 40),
    place: capitalizeServiceField(ev.place.replace(/\s+/g, " ")).slice(0, 200),
    works: formatOneautoWorksText(ev.works).slice(0, 8000),
  };
}

/** Aprīkojuma rindas paliek kompaktas; servisa vēsture drīkst būt gara (eļļas tabula). */
/** 03.12 (Lexus NX, 148 opcijas): visa rūpnīcas komplektācija, ne tikai pirmās 80. */
export const ONEAUTO_EQUIPMENT_MAX = 250;
export const ONEAUTO_POWERTRAIN_MAX = 40;
export const ONEAUTO_SERVICE_TIMELINE_MAX = 300;

export function normalizeOneautoDisplay(d: OneautoDisplaySections): OneautoDisplaySections {
  return {
    equipment: filledOneautoKvRows(d.equipment.map(normalizeOneautoKvRow)).slice(0, ONEAUTO_EQUIPMENT_MAX),
    // Ieraksti ar datumu nākotnē (piem. OneAuto „2028-05-23” 2022. g. auto) nav fakts - izmet (Nils 23.11.2026).
    serviceTimeline: dropFutureDatedRows(
      filledOneautoServiceEvents(d.serviceTimeline.map(normalizeOneautoServiceEvent)),
    ).slice(0, ONEAUTO_SERVICE_TIMELINE_MAX),
    powertrain: filledOneautoKvRows(d.powertrain.map(normalizeOneautoKvRow)).slice(0, ONEAUTO_POWERTRAIN_MAX),
  };
}

function parseKvRows(raw: unknown, max: number): OneautoKvRow[] {
  if (!Array.isArray(raw)) return [];
  const out: OneautoKvRow[] = [];
  for (const item of raw.slice(0, max)) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const row = normalizeOneautoKvRow({
      label: typeof o.label === "string" ? o.label : "",
      value: typeof o.value === "string" ? o.value : "",
    });
    if (oneautoKvRowHasData(row)) out.push(row);
  }
  return out;
}

function parseServiceRows(raw: unknown): OneautoServiceEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: OneautoServiceEvent[] = [];
  for (const item of raw.slice(0, ONEAUTO_SERVICE_TIMELINE_MAX)) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const ev = normalizeOneautoServiceEvent({
      date: typeof o.date === "string" ? o.date : "",
      odometer: typeof o.odometer === "string" ? o.odometer : "",
      place: typeof o.place === "string" ? o.place : "",
      works: typeof o.works === "string" ? o.works : "",
    });
    if (oneautoServiceEventHasData(ev)) out.push(ev);
  }
  return out;
}

export function parseOneautoDisplay(raw: unknown): OneautoDisplaySections {
  if (!raw || typeof raw !== "object") {
    return { equipment: [], serviceTimeline: [], powertrain: [] };
  }
  const o = raw as Record<string, unknown>;
  return normalizeOneautoDisplay({
    equipment: parseKvRows(o.equipment, 80),
    serviceTimeline: parseServiceRows(o.serviceTimeline),
    powertrain: parseKvRows(o.powertrain, 40),
  });
}

const POWERTRAIN_LABEL_RE =
  /engine|dzinēj|motor|transmission|kārba|gearbox|power|jauda|kw|displacement|tilpums|fuel|degviel|oem_/i;

const PENDING_STATUS_RE = /pending|queued|processing|accepted|in.?progress|202/;

const SKIP_META_KEYS = new Set([
  "success",
  "error",
  "request_id",
  "requestId",
  "job_id",
  "jobId",
  "status",
  "state",
  "callback_url",
  "message",
]);

const SERVICE_LIST_KEYS = [
  "service_events",
  "serviceEvents",
  "events",
  "services",
  "history",
  "records",
  "workshop_remarks",
  "workshopRemarks",
  "remarks",
];

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function unwrapResult(raw: unknown): unknown {
  const o = asRecord(raw);
  if (!o) return raw;
  if (o.result != null && o.result !== "") return o.result;
  if (o.data != null && o.data !== "") return o.data;
  return raw;
}

function humanizeKey(k: string): string {
  return k.replace(/^oem_/i, "").replace(/[_-]+/g, " ").trim();
}

export function oneautoPayloadIsPending(httpStatus: number | undefined, payload: unknown): boolean {
  if (httpStatus === 202) return true;
  const o = asRecord(payload);
  if (!o) return false;
  if (o.success === false) return false;
  const status = String(o.status ?? o.state ?? o.message ?? "");
  if (PENDING_STATUS_RE.test(status.toLowerCase())) return true;
  const unwrapped = unwrapResult(payload);
  const inner = asRecord(unwrapped);
  if (inner && PENDING_STATUS_RE.test(String(inner.status ?? inner.state ?? "").toLowerCase())) {
    return true;
  }
  const requestId = String(o.request_id ?? o.requestId ?? o.job_id ?? o.jobId ?? "").trim();
  if (!requestId) return false;
  return !oneautoPayloadHasResultBody(payload);
}

export function oneautoPayloadHasResultBody(payload: unknown): boolean {
  const unwrapped = unwrapResult(payload);
  if (Array.isArray(unwrapped)) return unwrapped.length > 0;
  const o = asRecord(unwrapped);
  if (!o) return typeof unwrapped === "string" && unwrapped.trim().length > 8 && !PENDING_STATUS_RE.test(unwrapped);
  for (const key of SERVICE_LIST_KEYS) {
    if (Array.isArray(o[key])) return true;
  }
  const keys = Object.keys(o).filter((k) => !SKIP_META_KEYS.has(k) && k !== "vehicle_identification_number");
  return keys.some((k) => {
    const v = o[k];
    return v != null && v !== "" && (typeof v === "string" || typeof v === "number" || typeof v === "boolean" || Array.isArray(v) || asRecord(v));
  });
}

const NO_DATA_RE =
  /no data available|you have not been charged|no (oem )?service (history|records)/i;

const API_UNAVAILABLE_RE =
  /requested api is not available|api is not available|contact support at help@oneautoapi/i;

const SERVICE_NOT_ENABLED_RE = /the requested service has not been enabled/i;

function collectOneautoErrorTexts(payload: unknown, extraText = ""): string[] {
  const texts: string[] = [];
  if (extraText.trim()) texts.push(extraText);
  const visit = (node: unknown, depth: number) => {
    if (depth > 2 || node == null) return;
    const o = asRecord(node);
    if (!o) return;
    for (const key of ["error", "message", "detail"]) {
      if (typeof o[key] === "string" && o[key].trim()) texts.push(o[key]);
    }
    if (o.result != null) visit(o.result, depth + 1);
    if (o.data != null) visit(o.data, depth + 1);
  };
  visit(payload, 0);
  return texts;
}

/** OEM atbilde: šim VIN datu nav, maksa nav iekasēta. Tas nav tīkla / 502 kļūda. */
export function oneautoPayloadIsNoData(payload: unknown, extraText = ""): boolean {
  return collectOneautoErrorTexts(payload, extraText).some((t) => NO_DATA_RE.test(t));
}

/** OneAuto kļūdas / no-data teksts UI un logiem. Dod priekšroku `error`/`message` laukiem. */
export function oneautoPayloadPrimaryMessage(payload: unknown, extraText = ""): string {
  const compact = (t: string) => t.replace(/\s+/g, " ").trim();
  const fromPayload = collectOneautoErrorTexts(payload, "")
    .map(compact)
    .find((t) => t.length > 0);
  if (fromPayload) return fromPayload.slice(0, 400);
  const extra = compact(extraText);
  if (!extra) return "";
  if (extra.startsWith("{") || extra.startsWith("[")) {
    try {
      const nested = collectOneautoErrorTexts(JSON.parse(extraText) as unknown, "")
        .map(compact)
        .find((t) => t.length > 0);
      if (nested) return nested.slice(0, 400);
    } catch {
      /* raw JSON paliek kā fallback */
    }
  }
  return extra.slice(0, 400);
}

/** OEM produkts nav pieejams šim ceļam / atslēgai (nepareizs path vai konta entitlements). */
export function oneautoPayloadIsApiUnavailable(payload: unknown, extraText = ""): boolean {
  return collectOneautoErrorTexts(payload, extraText).some((t) => API_UNAVAILABLE_RE.test(t));
}

/** Metode pastāv, bet slēdzis Your Plan vēl nav ON. */
export function oneautoPayloadIsServiceNotEnabled(payload: unknown, extraText = ""): boolean {
  return collectOneautoErrorTexts(payload, extraText).some((t) => SERVICE_NOT_ENABLED_RE.test(t));
}

export function oneautoServiceHistoryIsEmpty(payload: unknown): boolean {
  if (oneautoPayloadIsNoData(payload)) return true;
  const unwrapped = unwrapResult(payload);
  const o = asRecord(unwrapped);
  if (!o) return false;
  let sawList = false;
  for (const key of SERVICE_LIST_KEYS) {
    if (!Array.isArray(o[key])) continue;
    sawList = true;
    if (o[key].length > 0) return false;
  }
  return sawList;
}

/** Nobraukums km. UK dīleru `miles` pārrēķina. */
export function oneautoOdometerToKm(raw: string, unitRaw = ""): string {
  const t = raw.replace(/\s+/g, " ").trim();
  if (!t) return "";
  const n = Number.parseFloat(t.replace(/[^\d.,]/g, "").replace(",", "."));
  if (!Number.isFinite(n) || n <= 0) return t;
  if (/^(mi|mile|miles)$/i.test(unitRaw.trim())) return String(milesToKmRounded(n));
  return String(Math.round(n));
}

/** `service_type` pievieno tikai tad, ja tas nav vispārīgais „service”. */
export function composeOneautoServiceWorks(actions: string, serviceType: string): string {
  const works = actions.trim();
  const type = serviceType.trim();
  if (!type) return works;
  if (!works) return type;
  if (/^(service|serviss|maintenance|apkope)$/i.test(type)) return works;
  if (works.toLowerCase().includes(type.toLowerCase())) return works;
  return `${type}: ${works}`;
}

function stringifyVal(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return v.map((x) => stringifyVal(x)).filter(Boolean).join("; ");
  const o = asRecord(v);
  if (!o) return "";
  const named = o.name ?? o.label ?? o.description ?? o.value ?? o.code;
  if (named != null && (typeof named === "string" || typeof named === "number")) return String(named).trim();
  return "";
}

function pushKv(out: OneautoKvRow[], label: string, value: unknown, seen: Set<string>) {
  const v = stringifyVal(value);
  const l = label.trim();
  if (!l || !v) return;
  const key = `${l.toLowerCase()}|${v.toLowerCase()}`;
  if (seen.has(key)) return;
  seen.add(key);
  out.push({ label: l, value: v });
}

function walkEquipment(node: unknown, out: OneautoKvRow[], seen: Set<string>, depth = 0): void {
  if (depth > 6 || node == null) return;
  if (Array.isArray(node)) {
    for (const item of node) walkEquipment(item, out, seen, depth + 1);
    return;
  }
  const o = asRecord(node);
  if (!o) return;
  const factoryCode = stringifyVal(o.factory_code ?? o.pr_code ?? o.code);
  const factoryDesc = stringifyVal(o.factory_desc ?? o.name ?? o.label ?? o.description ?? o.option);
  const additional = stringifyVal(o.additional_desc ?? o.value ?? o.text ?? o.detail ?? o.status);
  if (factoryCode && factoryDesc) {
    pushKv(out, factoryCode, additional && additional !== factoryDesc ? `${factoryDesc}. ${additional}` : factoryDesc, seen);
  } else if (factoryDesc && additional) {
    pushKv(out, factoryDesc, additional, seen);
  } else if (factoryCode && additional) {
    pushKv(out, factoryCode, additional, seen);
  } else if (factoryDesc) {
    pushKv(out, "Pozīcija", factoryDesc, seen);
  } else if (factoryCode) {
    pushKv(out, "Pozīcija", factoryCode, seen);
  }
  for (const [k, v] of Object.entries(o)) {
    if (
      [
        "name",
        "label",
        "description",
        "option",
        "pr_code",
        "code",
        "value",
        "text",
        "detail",
        "status",
        "factory_code",
        "factory_desc",
        "additional_desc",
      ].includes(k)
    ) {
      continue;
    }
    if (Array.isArray(v) || asRecord(v)) walkEquipment(v, out, seen, depth + 1);
  }
}

function walkService(node: unknown, out: OneautoServiceEvent[], depth = 0): void {
  if (depth > 6 || node == null) return;
  if (Array.isArray(node)) {
    for (const item of node) walkService(item, out, depth + 1);
    return;
  }
  const o = asRecord(node);
  if (!o) return;
  const date = stringifyVal(
    o.date_of_service_event ??
      o.dateOfServiceEvent ??
      o.date ??
      o.service_date ??
      o.eventDate ??
      o.performed_at ??
      o.date_of_workshop_remark ??
      o.remark_date,
  );
  const odometer = oneautoOdometerToKm(
    stringifyVal(
      o.mileage_observed ?? o.mileageObserved ?? o.odometer ?? o.mileage ?? o.mileage_reading ?? o.km,
    ),
    stringifyVal(o.mileage_unit ?? o.mileageUnit ?? o.unit),
  );
  const place = stringifyVal(o.service_provider ?? o.serviceProvider ?? o.dealer ?? o.location ?? o.workshop);
  const works = composeOneautoServiceWorks(
    stringifyVal(
      o.service_actions ??
        o.serviceActions ??
        o.works ??
        o.operations ??
        o.description ??
        o.remark ??
        o.workshop_remark ??
        o.comments,
    ),
    stringifyVal(o.service_type ?? o.serviceType),
  );
  if (date || odometer || works) {
    const ev = normalizeOneautoServiceEvent({ date, odometer, place, works });
    if (oneautoServiceEventHasData(ev)) out.push(ev);
    return;
  }
  for (const key of SERVICE_LIST_KEYS) {
    if (o[key] != null) walkService(o[key], out, depth + 1);
  }
  for (const [k, v] of Object.entries(o)) {
    if (SERVICE_LIST_KEYS.includes(k) || SKIP_META_KEYS.has(k)) continue;
    if (Array.isArray(v) || asRecord(v)) walkService(v, out, depth + 1);
  }
}

function flattenScalars(node: unknown, out: OneautoKvRow[], seen: Set<string>, depth = 0): void {
  if (depth > 4 || node == null) return;
  if (Array.isArray(node)) {
    for (const item of node) flattenScalars(item, out, seen, depth + 1);
    return;
  }
  const o = asRecord(node);
  if (!o) return;
  for (const [k, v] of Object.entries(o)) {
    if (SKIP_META_KEYS.has(k)) continue;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      pushKv(out, humanizeKey(k), v, seen);
    } else if (Array.isArray(v) || asRecord(v)) {
      flattenScalars(v, out, seen, depth + 1);
    }
  }
}

function walkPowertrain(node: unknown, out: OneautoKvRow[], seen: Set<string>, depth = 0): void {
  if (depth > 5 || node == null) return;
  if (Array.isArray(node)) {
    for (const item of node) walkPowertrain(item, out, seen, depth + 1);
    return;
  }
  const o = asRecord(node);
  if (!o) return;
  for (const [k, v] of Object.entries(o)) {
    if (POWERTRAIN_LABEL_RE.test(k) && (typeof v === "string" || typeof v === "number")) {
      pushKv(out, k.replace(/[_-]+/g, " "), v, seen);
    } else if (Array.isArray(v) || asRecord(v)) {
      walkPowertrain(v, out, seen, depth + 1);
    }
  }
}

const DECODER_BUILD_DATE_KEY_RE = /^manufactured(?:[_\s-]?(?:year|date))?$/i;
/**
 * 27.11 (Black Friday pasūtījumi): VIN Decoder `transmission_desc` nāk no VIN šablona, ne no
 * konkrētā auto - Jeep Grand Cherokee ar 8 pakāpju automātu (dīlera ierakstā «Replace 8 Speed
 * Automatic») un Alfa Romeo Stelvio (tikai automāts) abi saņēma «MANUAL». Kārbu rādām tikai no OE.
 */
const DECODER_TRANSMISSION_KEY_RE = /^transmission(?:[_\s-]?(?:desc|type|type[_\s-]?desc))?$/i;

function withoutDecoderBuildDates(node: unknown, depth = 0): unknown {
  if (depth > 6 || node == null) return node;
  if (Array.isArray(node)) return node.map((x) => withoutDecoderBuildDates(x, depth + 1));
  const o = asRecord(node);
  if (!o) return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) {
    if (DECODER_BUILD_DATE_KEY_RE.test(k) || DECODER_TRANSMISSION_KEY_RE.test(k)) continue;
    out[k] = withoutDecoderBuildDates(v, depth + 1);
  }
  return out;
}

const EQUIPMENT_ITEM_KEYS = ["factory_code", "factory_desc", "pr_code"] as const;

function isEquipmentList(v: unknown): boolean {
  return (
    Array.isArray(v) &&
    v.length > 0 &&
    v.some((x) => {
      const o = asRecord(x);
      return Boolean(o && EQUIPMENT_ITEM_KEYS.some((k) => o[k] != null));
    })
  );
}

/** Build sheet bez opciju sarakstiem (tie ir `walkEquipment` komplektācijā). */
function withoutEquipmentLists(node: unknown, depth = 0): unknown {
  if (depth > 6 || node == null) return node;
  if (Array.isArray(node)) return node.map((x) => withoutEquipmentLists(x, depth + 1));
  const o = asRecord(node);
  if (!o) return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) {
    if (isEquipmentList(v)) continue;
    out[k] = withoutEquipmentLists(v, depth + 1);
  }
  return out;
}

export function buildOneautoDisplay(results: Partial<Record<OneautoProductId, unknown>>): OneautoDisplaySections {
  const equipment: OneautoKvRow[] = [];
  const serviceTimeline: OneautoServiceEvent[] = [];
  const powertrain: OneautoKvRow[] = [];
  const eqSeen = new Set<string>();
  const ptSeen = new Set<string>();

  // 24.11 (BMW WBAUY…): VIN Decoder `manufactured_year` nāk no VIN 10. pozīcijas - Eiropas BMW tur gads nav
  // kodēts. Ražošanas datums tikai no OE (VIN Lookup / build sheet / dīlera izdruka).
  // 27.11: tāpat VIN Decoder kārba (`transmission_desc`) - tikai no OE.
  const decoder = withoutDecoderBuildDates(unwrapResult(results.vin_decoder));
  const oeLookup = unwrapResult(results.oe_vin_lookup);
  const build = unwrapResult(results.oe_build_sheet);
  const history = unwrapResult(results.oe_service_history);

  walkEquipment(build, equipment, eqSeen);
  walkPowertrain(oeLookup, powertrain, ptSeen);
  walkPowertrain(decoder, powertrain, ptSeen);
  walkPowertrain(build, powertrain, ptSeen);
  flattenScalars(oeLookup, powertrain, ptSeen);
  flattenScalars(decoder, powertrain, ptSeen);
  // 03.12: opciju saraksts jau ir komplektācijā - citādi «factory code/desc» rindas aizpilda tehniskos datus
  // (40 rindu griesti) un nonāk AI kontekstā kā «OEM (OneAuto)» atlikums.
  flattenScalars(withoutEquipmentLists(build), powertrain, ptSeen);
  walkService(history, serviceTimeline);

  return normalizeOneautoDisplay({
    equipment: equipment.slice(0, ONEAUTO_EQUIPMENT_MAX),
    serviceTimeline: dropFutureDatedRows(
      serviceTimeline,
      { source: "oneauto_service_history" },
    ).slice(0, ONEAUTO_SERVICE_TIMELINE_MAX),
    powertrain: powertrain.slice(0, ONEAUTO_POWERTRAIN_MAX),
  });
}

export function oneautoDisplayHasRows(
  d: OneautoDisplaySections | null | undefined,
): d is OneautoDisplaySections {
  if (!d) return false;
  return (
    filledOneautoKvRows(d.equipment).length > 0 ||
    filledOneautoServiceEvents(d.serviceTimeline).length > 0 ||
    filledOneautoKvRows(d.powertrain).length > 0
  );
}
