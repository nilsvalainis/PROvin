/**
 * OneAuto produkti, cenas un atbildes statuss - BEZ servisa vēstures tekstu apstrādes.
 * Pasūtījumu saraksts, PRO sākums un fona darbu josla lieto tikai šo daļu (pārlūka JS svars).
 */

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

const PENDING_STATUS_RE = /pending|queued|processing|accepted|in.?progress|202/;

export const SKIP_META_KEYS = new Set([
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

export const SERVICE_LIST_KEYS = [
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

export function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

export function unwrapResult(raw: unknown): unknown {
  const o = asRecord(raw);
  if (!o) return raw;
  if (o.result != null && o.result !== "") return o.result;
  if (o.data != null && o.data !== "") return o.data;
  return raw;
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
