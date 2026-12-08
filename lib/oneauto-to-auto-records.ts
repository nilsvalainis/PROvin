/**
 * OneAuto API → OFICIĀLĀ DĪLERA DATI (auto_records) lauki.
 * Ielāde nav atsevišķa klienta sadaļa: darbi, komplektācija un transporta info
 * iekrīt tajā pašā formā kā dīlera PDF / Copilot.
 */
import { dropFutureDatedRows } from "@/lib/future-date-guard";
import {
  extractCountryFromLocation,
  formatAutoRecordsDateForOutput,
  normalizeAutoRecordsOdometer,
  sortAutoRecordsDescending,
  type AutoRecordsServiceRow,
} from "@/lib/auto-records-paste-parse";
import {
  mergeAutoRecordsServiceWorkRow,
  type AutoRecordsServiceWorkRow,
} from "@/lib/auto-records-service-works";
import { overlayNonemptyVehicleInfo, sanitizeDealerVehicleInfo } from "@/lib/dealer-vehicle-info-en";
import { countryFromDealerName } from "@/lib/dealer-report-extract";
import { emptyOutvinDataBundle, type OutvinDataBundle } from "@/lib/outvin-data-bundle";
import {
  ONEAUTO_DEFAULT_PRODUCT_IDS,
  ONEAUTO_PRODUCT_IDS,
  ONEAUTO_PRODUCTS,
  buildOneautoDisplay,
  formatOneautoCostEur,
  filledOneautoKvRows,
  filledOneautoServiceEvents,
  oneautoDisplayHasRows,
  parseOneautoDisplay,
  parseOneautoProductIds,
  type OneautoDisplaySections,
  type OneautoKvRow,
  type OneautoProductId,
  type OneautoServiceEvent,
} from "@/lib/oneauto-catalog";
import {
  emptyOneautoBlock,
  parseResultMap,
  type OneautoBlockState,
  type OneautoProductResult,
} from "@/lib/oneauto-block";
import { oneautoDisplayToServiceWorks } from "@/lib/oneauto-dealer";
import {
  OUTVIN_VEHICLE_INFO_ROWS,
  emptyOutvinDealerReport,
  emptyOutvinVehicleInfo,
  outvinEquipmentLineHasData,
  type OutvinDealerReport,
  type OutvinEquipmentLine,
  type OutvinVehicleInfo,
} from "@/lib/outvin-dealer-types";

export type { OneautoServiceEvent };
export type AutoRecordsOneautoIngest = {
  vinOverride: string;
  lastFetchedVin: string;
  fetchedAt: string;
  selectedProducts: OneautoProductId[];
  lastCostEur: string;
  results: Partial<Record<OneautoProductId, OneautoProductResult>>;
  /**
   * Servisa laika skala oriģinālvalodā (pirms LV tulkojuma).
   * OEM PDF lieto šo; admin tabulas var būt tulkotas.
   */
  serviceTimelineOriginal?: OneautoServiceEvent[];
  /** Dzinējs / degviela, pret kuriem pēdējoreiz ģenerēts komentārs. */
  generatedAgainst?: { engineCode: string; fuelKind: string };
  /** j26: tas pats katram laukam atsevišķi (tehniskie riski, kopsavilkums, dīlera komentārs). */
  generatedAgainstByField?: Record<string, { engineCode: string; fuelKind: string }>;
  /**
   * 03.12 (Nila lēmums B): transporta lauku vērtības, ko pēdējoreiz ierakstīja OneAuto. Nākamā ielāde lauku
   * drīkst atjaunot tikai, ja tajā joprojām ir šī vērtība (admina/citu avotu vērtības paliek).
   */
  vehicleFingerprint?: Partial<Record<keyof OutvinVehicleInfo, string>>;
  /** 03.12: VIN Decoder modelis nesakrīt ar reģistru - neitrāla atzīme adminā (modelis no Decoder nav aizpildīts). */
  decoderModelConflict?: string;
};

function parseVehicleFingerprint(raw: unknown): Partial<Record<keyof OutvinVehicleInfo, string>> | null {
  if (!raw || typeof raw !== "object") return null;
  const out: Partial<Record<keyof OutvinVehicleInfo, string>> = {};
  for (const { key } of OUTVIN_VEHICLE_INFO_ROWS) {
    const v = (raw as Record<string, unknown>)[key];
    if (typeof v === "string" && v.trim()) out[key] = v.trim().slice(0, 500);
  }
  return Object.keys(out).length > 0 ? out : null;
}

function parseGeneratedAgainstRaw(raw: unknown): { engineCode: string; fuelKind: string } | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as { engineCode?: unknown; fuelKind?: unknown };
  return {
    engineCode: typeof o.engineCode === "string" ? o.engineCode.trim().toUpperCase().slice(0, 24) : "",
    fuelKind: typeof o.fuelKind === "string" ? o.fuelKind.trim().toLowerCase().slice(0, 24) : "",
  };
}

const GENERATED_AGAINST_FIELDS = ["technical_risks", "summary", "dealer_comment"] as const;

function parseGeneratedAgainstByField(raw: unknown): Record<string, { engineCode: string; fuelKind: string }> | null {
  if (!raw || typeof raw !== "object") return null;
  const out: Record<string, { engineCode: string; fuelKind: string }> = {};
  for (const key of GENERATED_AGAINST_FIELDS) {
    const v = parseGeneratedAgainstRaw((raw as Record<string, unknown>)[key]);
    if (v) out[key] = v;
  }
  return Object.keys(out).length > 0 ? out : null;
}

export function emptyOneautoIngest(): AutoRecordsOneautoIngest {
  return {
    vinOverride: "",
    lastFetchedVin: "",
    fetchedAt: "",
    selectedProducts: [...ONEAUTO_DEFAULT_PRODUCT_IDS],
    lastCostEur: "",
    results: {},
    serviceTimelineOriginal: [],
  };
}

/**
 * 03.12: līdz šim 204 No Content (ok:true) tika skaitīts maksā (piem. Lexus «€7.23» = 5,13 € + 2,10 € grafiks).
 * OneAuto iekasē tikai 200 OK - no saglabātās summas atskaita šos produktus (arī veciem ierakstiem).
 */
export function oneautoLastCostWithout204(lastCostEur: string, results: Record<string, { ok?: boolean; httpStatus?: number } | undefined>): string {
  const m = lastCostEur.trim().match(/^€?\s*(\d+(?:[.,]\d{1,2})?)\s*€?$/);
  if (!m) return lastCostEur;
  let over = 0;
  for (const [id, r] of Object.entries(results)) {
    if (r?.ok === true && r.httpStatus === 204) over += ONEAUTO_PRODUCTS.find((p) => p.id === id)?.priceCents ?? 0;
  }
  if (over === 0) return lastCostEur;
  const cents = Math.round(Number(m[1].replace(",", ".")) * 100);
  return formatOneautoCostEur(Math.max(0, cents - over));
}

export function parseOneautoIngestRaw(raw: unknown): AutoRecordsOneautoIngest {
  const d = emptyOneautoIngest();
  if (!raw || typeof raw !== "object") return d;
  const o = raw as Record<string, unknown>;
  const selected = parseOneautoProductIds(o.selectedProducts);
  const originalDisplay = parseOneautoDisplay({
    serviceTimeline: o.serviceTimelineOriginal,
  });
  return {
    vinOverride: typeof o.vinOverride === "string" ? o.vinOverride.slice(0, 24) : "",
    lastFetchedVin: typeof o.lastFetchedVin === "string" ? o.lastFetchedVin.slice(0, 24) : "",
    fetchedAt: typeof o.fetchedAt === "string" ? o.fetchedAt.slice(0, 40) : "",
    selectedProducts: selected.length > 0 ? selected : d.selectedProducts,
    ...(() => {
      const parsed = parseResultMap(o.results);
      const cost = typeof o.lastCostEur === "string" ? o.lastCostEur.slice(0, 20) : "";
      const lastCostEur = oneautoLastCostWithout204(cost, parsed);
      // Vecais 204 ar ok:true -> «nav datu» (vienreiz: nākamā nolasīšana summu vairs neatskaita).
      const results = { ...parsed };
      for (const [id, r] of Object.entries(results) as [OneautoProductId, (typeof results)[OneautoProductId]][]) {
        if (r?.ok === true && r.httpStatus === 204) results[id] = { ...r, ok: false, error: "no_data" };
      }
      return { lastCostEur, results };
    })(),
    serviceTimelineOriginal: filledOneautoServiceEvents(originalDisplay.serviceTimeline),
    ...(o.generatedAgainst && typeof o.generatedAgainst === "object"
      ? {
          generatedAgainst: {
            engineCode:
              typeof (o.generatedAgainst as { engineCode?: unknown }).engineCode === "string"
                ? (o.generatedAgainst as { engineCode: string }).engineCode.trim().toUpperCase().slice(0, 24)
                : "",
            fuelKind:
              typeof (o.generatedAgainst as { fuelKind?: unknown }).fuelKind === "string"
                ? (o.generatedAgainst as { fuelKind: string }).fuelKind.trim().toLowerCase().slice(0, 24)
                : "",
          },
        }
      : {}),
    ...(() => {
      const byField = parseGeneratedAgainstByField(o.generatedAgainstByField);
      return byField ? { generatedAgainstByField: byField } : {};
    })(),
    ...(() => {
      const fp = parseVehicleFingerprint(o.vehicleFingerprint);
      return fp ? { vehicleFingerprint: fp } : {};
    })(),
    ...(typeof o.decoderModelConflict === "string" && o.decoderModelConflict.trim()
      ? { decoderModelConflict: o.decoderModelConflict.trim().slice(0, 400) }
      : {}),
  };
}

export function ingestFromOneautoBlock(oa: OneautoBlockState): AutoRecordsOneautoIngest {
  const fromPayloads: Partial<Record<OneautoProductId, unknown>> = {};
  for (const id of ONEAUTO_PRODUCT_IDS) {
    if (oa.results[id]?.payload != null) fromPayloads[id] = oa.results[id]?.payload;
  }
  const rebuilt = buildOneautoDisplay(fromPayloads);
  return {
    vinOverride: oa.vinOverride,
    lastFetchedVin: oa.lastFetchedVin,
    fetchedAt: oa.fetchedAt,
    selectedProducts:
      oa.selectedProducts.length > 0 ? oa.selectedProducts : [...ONEAUTO_DEFAULT_PRODUCT_IDS],
    lastCostEur: oa.lastCostEur,
    results: oa.results,
    serviceTimelineOriginal: filledOneautoServiceEvents(rebuilt.serviceTimeline),
  };
}

/** How much usable OEM data a single product payload carries (higher wins when merging). */
export function oneautoPayloadRank(id: OneautoProductId, payload: unknown): number {
  if (payload == null) return 0;
  const display = buildOneautoDisplay({ [id]: payload });
  if (id === "oe_service_history") {
    return filledOneautoServiceEvents(display.serviceTimeline).length * 10;
  }
  if (id === "oe_build_sheet") {
    return (
      filledOneautoKvRows(display.equipment).length * 2 +
      filledOneautoKvRows(display.powertrain).length +
      1
    );
  }
  return filledOneautoKvRows(display.powertrain).length + 1;
}

/** Prefer the richer product payload so empty/no_data cannot wipe a prior service history. */
export function preferRicherOneautoPayload(
  id: OneautoProductId,
  current: unknown,
  incoming: unknown,
): unknown {
  if (incoming == null) return current ?? null;
  if (current == null) return incoming;
  return oneautoPayloadRank(id, incoming) >= oneautoPayloadRank(id, current) ? incoming : current;
}

export function mergeOneautoProductResults(
  previous: Partial<Record<OneautoProductId, OneautoProductResult>> | null | undefined,
  incoming: Partial<Record<OneautoProductId, OneautoProductResult>> | null | undefined,
): Partial<Record<OneautoProductId, OneautoProductResult>> {
  const out: Partial<Record<OneautoProductId, OneautoProductResult>> = { ...(previous ?? {}) };
  if (!incoming) return out;
  for (const id of ONEAUTO_PRODUCT_IDS) {
    const next = incoming[id];
    if (!next) continue;
    const cur = out[id];
    if (!cur) {
      out[id] = next;
      continue;
    }
    // A failed/pending fetch (error, or ok:false) may never replace an existing richer result.
    // no_data is a definitive OEM answer: store the red status, but keep a richer prior payload.
    const curRank = oneautoPayloadRank(id, cur.payload);
    if (next.error === "no_data") {
      const nextRank = oneautoPayloadRank(id, next.payload);
      out[id] = {
        ...next,
        ok: false,
        error: "no_data",
        payload: curRank > nextRank ? cur.payload : next.payload,
      };
      continue;
    }
    if (!next.ok && curRank > 0) {
      out[id] = cur;
      continue;
    }
    const nextRank = oneautoPayloadRank(id, next.payload);
    if (curRank > nextRank) {
      out[id] = cur;
      continue;
    }
    out[id] = next;
  }
  return out;
}

/** Merge OneAuto ingest so a later product fetch cannot wipe earlier payloads / original timeline. */
export function mergeOneautoIngest(
  previous: AutoRecordsOneautoIngest | null | undefined,
  incoming: AutoRecordsOneautoIngest,
): AutoRecordsOneautoIngest {
  const prev = previous ?? emptyOneautoIngest();
  const nextOriginal = filledOneautoServiceEvents(incoming.serviceTimelineOriginal);
  const prevOriginal = filledOneautoServiceEvents(prev.serviceTimelineOriginal);
  return {
    vinOverride: incoming.vinOverride.trim() || prev.vinOverride,
    lastFetchedVin: incoming.lastFetchedVin.trim() || prev.lastFetchedVin,
    fetchedAt: incoming.fetchedAt.trim() || prev.fetchedAt,
    selectedProducts:
      incoming.selectedProducts.length > 0 ? incoming.selectedProducts : prev.selectedProducts,
    lastCostEur: incoming.lastCostEur.trim() || prev.lastCostEur,
    results: mergeOneautoProductResults(prev.results, incoming.results),
    serviceTimelineOriginal: nextOriginal.length > 0 ? nextOriginal : prevOriginal,
    generatedAgainst: incoming.generatedAgainst ?? prev.generatedAgainst,
    ...(incoming.generatedAgainstByField || prev.generatedAgainstByField
      ? { generatedAgainstByField: { ...prev.generatedAgainstByField, ...incoming.generatedAgainstByField } }
      : {}),
    ...(incoming.vehicleFingerprint || prev.vehicleFingerprint
      ? { vehicleFingerprint: incoming.vehicleFingerprint ?? prev.vehicleFingerprint }
      : {}),
    // Atzīme atbilst pēdējai ielādei (bez tās - nav konflikta).
    ...("decoderModelConflict" in incoming
      ? incoming.decoderModelConflict
        ? { decoderModelConflict: incoming.decoderModelConflict }
        : {}
      : prev.decoderModelConflict
        ? { decoderModelConflict: prev.decoderModelConflict }
        : {}),
  };
}

const LABEL_TO_FIELD: { re: RegExp; key: keyof OutvinVehicleInfo }[] = [
  { re: /^(vin(\s*code)?|vehicle\s*identification(\s*number)?)$/i, key: "vinCode" },
  { re: /^(model\s*(range|series)|mode[lļ]a\s*s[eē]rija)(\s*desc)?$/i, key: "modelSeries" },
  { re: /^(model\s*code|mode[lļ]a\s*kods)$/i, key: "modelCode" },
  {
    re: /^(oem\s*)?(vehicle\s*desc|vehicle\s*description|derivative(\s*desc)?|model(\s*desc)?|modelis)$/i,
    key: "model",
  },
  { re: /^(engine\s*number|dzin[eē]ja\s*numurs)$/i, key: "engineNumber" },
  { re: /^(oem[_\s-]?engine|engine|dzin[eē]j|motor)(?!.*num)/i, key: "engineCode" },
  { re: /^(oem[_\s-]?transmission|transmission|gearbox|[aā]trumk[aā]rba|k[aā]rba)/i, key: "transmission" },
  { re: /^(power(\s*kw)?|jauda|kw)$/i, key: "power" },
  { re: /^(fuel(\s*type)?|degviel)/i, key: "fuel" },
  { re: /^(displacement|tilpums|capacity|ccm)$/i, key: "displacement" },
  { re: /^(drive|drivetrain|piedzi[nņ]a)/i, key: "drive" },
  { re: /^(body(\s*type)?|virsb[uū]ve)/i, key: "body" },
  { re: /^(vehicle\s*type|tips|type)$/i, key: "vehicleType" },
  { re: /^(steering|st[uū]re)/i, key: "steeringSide" },
  { re: /^(colou?r\s*code|paint\s*code|kr[aā]sas\s*kods)$/i, key: "colorCode" },
  { re: /^(colou?r|paint|kr[aā]sa)/i, key: "color" },
  { re: /^(upholstery\s*code|interior\s*code|interjera\s*kods)$/i, key: "interiorCode" },
  { re: /^(upholstery|interior|interjers)/i, key: "interior" },
  // 03.12 (Lexus NX): build sheet `manufactured_date` -> «manufactured date».
  {
    re: /^(manufactured(\s*(year|date))?|production(\s*date)?|ra[zž]o[sš]anas(\s*datums)?|build\s*date|date\s*of\s*manufacture)$/i,
    key: "productionDate",
  },
  { re: /^(first\s*reg|pirm[aā]\s*re[gģ])/i, key: "firstRegistration" },
  { re: /^(warranty)/i, key: "warrantyStartDate" },
  { re: /^(country|valsts|region)/i, key: "countryRegion" },
];

const POWER_BHP_RE = /^(power\s*(bhp|hp|ps)|bhp|hp|ps|zs)$/i;
const MODEL_YEAR_RE = /^(oem\s*)?model\s*year$/i;
const MANUFACTURER_RE = /^(manufacturer|make|marka)(\s*desc)?$/i;
const COLOR_CODE_IN_VALUE_RE = /^(.*?)\s*\(([0-9A-Za-z][0-9A-Za-z /-]{0,20})\)\s*$/;

/** «2024-08-22» / «2024-08-22T00:00:00Z» -> «22.08.2024» (kā citi datumi adminā). Citus formātus neaiztiek. */
function isoDateToLv(raw: string): string {
  const m = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : raw.trim();
}

function normalizeLabel(label: string): string {
  return label.replace(/^oem[_\s-]+/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
}

function splitColourAndCode(raw: string): { color: string; code: string } {
  const t = raw.trim();
  const m = t.match(COLOR_CODE_IN_VALUE_RE);
  if (m?.[1]?.trim() && m[2]?.trim()) return { color: m[1].trim(), code: m[2].trim() };
  return { color: t, code: "" };
}

function formatPowerKwBhp(kw: string, bhp: string): string {
  const kwN = kw.replace(/[^\d.,]/g, "").replace(",", ".");
  const bhpN = bhp.replace(/[^\d.,]/g, "").replace(",", ".");
  const kwPart = kwN ? `${kwN.replace(/\.0$/, "")} kW` : "";
  const bhpPart = bhpN ? `${bhpN.replace(/\.0$/, "")} hp` : "";
  if (kwPart && bhpPart) return `${kwPart} (${bhpPart})`;
  return kwPart || bhpPart;
}

const TRANSMISSION_WORD_RE = /^(manual|automatic|auto|cvt|dct|dsg|amt|at|mt|tiptronic)$/i;

/** «RHE», «8HP75» - ražotāja kārbas kods bez apraksta (nav vārds, nav «Automatic» u.c.). */
export function isBareTransmissionCode(raw: string): boolean {
  const t = raw.trim();
  if (!/^[A-Z0-9][A-Z0-9-]{1,9}$/.test(t)) return false;
  if (TRANSMISSION_WORD_RE.test(t)) return false;
  return /[A-Z]/.test(t);
}

export function oneautoPowertrainToVehicleInfo(rows: readonly OneautoKvRow[]): {
  vehicleInfo: Partial<OutvinVehicleInfo>;
  leftovers: OneautoKvRow[];
} {
  const vehicleInfo: Partial<OutvinVehicleInfo> = {};
  const leftovers: OneautoKvRow[] = [];
  let powerBhp = "";
  let modelYear = "";
  let manufacturer = "";
  for (const row of filledOneautoKvRows(rows)) {
    const label = normalizeLabel(row.label);
    const value = row.value.trim();
    if (POWER_BHP_RE.test(label)) {
      if (!powerBhp) powerBhp = value;
      continue;
    }
    if (MODEL_YEAR_RE.test(label)) {
      if (!modelYear) modelYear = value;
      continue;
    }
    if (MANUFACTURER_RE.test(label)) {
      if (!manufacturer) manufacturer = value;
      continue;
    }
    const hit = LABEL_TO_FIELD.find(({ re }) => re.test(label));
    if (!hit) {
      leftovers.push(row);
      continue;
    }
    const current = (vehicleInfo[hit.key] ?? "").trim();
    if (hit.key === "transmission") {
      // Kārbas KODS («RHE») nav cilvēkam saprotams apraksts - uz «Ātrumkārba» lauku neiet, paliek atlikumos.
      if (isBareTransmissionCode(value)) {
        leftovers.push({ label: "Kārbas kods", value });
        continue;
      }
      if (!current || isBareTransmissionCode(current)) vehicleInfo.transmission = value.slice(0, 500);
      continue;
    }
    if (!current) vehicleInfo[hit.key] = value.slice(0, 500);
  }

  if (vehicleInfo.productionDate) vehicleInfo.productionDate = isoDateToLv(vehicleInfo.productionDate);

  if (vehicleInfo.color) {
    const split = splitColourAndCode(vehicleInfo.color);
    vehicleInfo.color = split.color.slice(0, 500);
    if (!vehicleInfo.colorCode && split.code) vehicleInfo.colorCode = split.code.slice(0, 80);
  }
  if (powerBhp && !/zs|bhp|\bhp\b/i.test(vehicleInfo.power ?? "")) {
    const formatted = formatPowerKwBhp(vehicleInfo.power ?? "", powerBhp);
    if (formatted) vehicleInfo.power = formatted;
  }
  // 24.11: modeļa gads NAV ražošanas datums (VIN 10. pozīcija / katalogs) - paliek kā atsevišķa rinda.
  if (modelYear && vehicleInfo.productionDate !== modelYear) {
    leftovers.push({ label: "Modeļa gads", value: modelYear });
  }
  if (manufacturer) {
    const model = (vehicleInfo.model ?? "").trim();
    if (!model) vehicleInfo.model = manufacturer.slice(0, 500);
    else if (!model.toLowerCase().includes(manufacturer.toLowerCase())) {
      vehicleInfo.model = `${manufacturer} ${model}`.slice(0, 500);
    }
  }
  return { vehicleInfo, leftovers };
}

function looksLikeEquipCode(raw: string): boolean {
  const t = raw.trim();
  if (!t || t.length > 12) return false;
  return /^(PR)?[0-9A-Z]{2,8}$/i.test(t) || /^S[0-9A-Z]{4}$/i.test(t);
}

export function oneautoKvToEquipmentLine(row: OneautoKvRow): OutvinEquipmentLine {
  const a = row.label.replace(/\s+/g, " ").trim();
  const b = row.value.replace(/\s+/g, " ").trim();
  const aCode = looksLikeEquipCode(a);
  const bCode = looksLikeEquipCode(b);
  if (bCode && !aCode) return { code: b, description: a === "Pozīcija" ? "" : a };
  if (aCode && !bCode) return { code: a, description: b };
  if (/^poz[iī]cija$/i.test(a)) return { code: "", description: b };
  return { code: "", description: [a, b].filter(Boolean).join(" ").slice(0, 400) };
}

export function oneautoDisplayToEquipment(display: OneautoDisplaySections): OutvinEquipmentLine[] {
  return filledOneautoKvRows(display.equipment)
    .map(oneautoKvToEquipmentLine)
    .filter(outvinEquipmentLineHasData);
}

function hasSpecCode(value: string): boolean {
  return /\([0-9A-Za-z][0-9A-Za-z /-]{1,20}\)/.test(value.trim());
}

function mergeVehicleField(current: string, incoming: string, override: boolean): string {
  const next = incoming.trim();
  if (!next) return current;
  const cur = current.trim();
  if (!cur) return next.slice(0, 500);
  if (cur === next) return current;
  if (override) return next.slice(0, 500);
  if (hasSpecCode(cur) && !hasSpecCode(next)) return current;
  return next.slice(0, 500);
}

function mileageKey(r: AutoRecordsServiceRow): string {
  return `${formatAutoRecordsDateForOutput(r.date) || r.date.trim()}|${normalizeAutoRecordsOdometer(r.odometer)}`;
}

function mergeMileageRows(
  existing: AutoRecordsServiceRow[],
  incoming: AutoRecordsServiceRow[],
): AutoRecordsServiceRow[] {
  // Datums nākotnē nav fakts (Nils 23.11.2026): atkārtota ielase no RAW tīra arī jau saglabātās rindas.
  const withData = dropFutureDatedRows(
    existing.filter((r) => r.date.trim() || r.odometer.trim() || r.country.trim()),
  );
  const byKey = new Map(withData.map((r) => [mileageKey(r), r]));
  for (const row of dropFutureDatedRows(incoming)) {
    if (!row.date.trim() && !row.odometer.trim()) continue;
    const key = mileageKey(row);
    const cur = byKey.get(key);
    if (!cur) {
      byKey.set(key, row);
      continue;
    }
    if (!cur.country.trim() && row.country.trim()) {
      byKey.set(key, { ...cur, country: row.country });
    }
  }
  const next = sortAutoRecordsDescending([...byKey.values()]);
  return next.length > 0 ? next : dropFutureDatedRows(existing);
}

function countryFromPlace(place: string): string {
  return countryFromDealerName(place) || extractCountryFromLocation(place);
}

export function oneautoDisplayToMileageRows(display: OneautoDisplaySections): AutoRecordsServiceRow[] {
  return oneautoDisplayToServiceWorks(display)
    .filter((r) => r.date.trim() || r.odometer.trim())
    .map((r) => ({
      date: r.date,
      odometer: r.odometer,
      country: countryFromPlace(r.location),
    }));
}

function fillEmptyNote(current: string, incoming: string): string {
  if (current.trim()) return current;
  return incoming.trim().slice(0, 12000);
}

const OEM_LEFTOVERS_SECTION_RE = /OEM \(OneAuto\)\n[^\n]+(?:\n[^\n]+)*/;

function appendOemLeftovers(current: string, leftovers: OneautoKvRow[]): string {
  if (leftovers.length === 0) {
    // Jaunā ielādē atlikuma nav - vecā OneAuto sadaļa (piem. opciju rindas) vairs nav patiesa.
    if (!OEM_LEFTOVERS_SECTION_RE.test(current)) return current;
    return current.replace(OEM_LEFTOVERS_SECTION_RE, "").replace(/\n{3,}/g, "\n\n").trim();
  }
  const body = leftovers.map((r) => `${r.label}: ${r.value}`).join("\n");
  const section = `OEM (OneAuto)\n${body}`;
  // 03.12: atkārtota ielāde aizstāj iepriekšējo OneAuto sadaļu (piem. ar opciju rindām), nevis pieliek vēl vienu.
  if (OEM_LEFTOVERS_SECTION_RE.test(current)) return current.replace(OEM_LEFTOVERS_SECTION_RE, () => section).slice(0, 12000);
  if (current.includes(body)) return current;
  return [current.trim(), section].filter(Boolean).join("\n\n").slice(0, 12000);
}

const equipLineKey = (l: OutvinEquipmentLine) => `${l.code.trim()}|${l.description.trim()}`.toLowerCase();

/** Esošās rindas (admina rindas, izcelšana pēc koda+apraksta) paliek kā ir; jaunās OneAuto rindas pieliek beigās. */
function appendMissingEquipment(existing: OutvinEquipmentLine[], incoming: OutvinEquipmentLine[]): OutvinEquipmentLine[] {
  const seen = new Set(existing.map(equipLineKey));
  const added: OutvinEquipmentLine[] = [];
  for (const line of incoming) {
    const k = equipLineKey(line);
    if (seen.has(k)) continue;
    seen.add(k);
    added.push(line);
  }
  return added.length > 0 ? [...existing, ...added] : existing;
}

export type AutoRecordsOneautoTarget = {
  outvin?: OutvinDataBundle;
  outvinReport?: OutvinDealerReport;
  serviceWorks?: AutoRecordsServiceWorkRow[];
  serviceHistory?: AutoRecordsServiceRow[];
  serviceHistoryNotes?: string;
  oilChangeIntervalNotes?: string;
  comments?: string;
  aiContextRaw?: string;
  oneautoIngest?: AutoRecordsOneautoIngest;
};

export function applyOneautoToAutoRecords<T extends AutoRecordsOneautoTarget>(
  current: T,
  input: {
    display: OneautoDisplaySections;
    ingest: AutoRecordsOneautoIngest;
    notes?: {
      serviceHistoryNotes?: string;
      oilChangeIntervalNotes?: string;
      comments?: string;
      aiContextRaw?: string;
    };
    vehicleOverride?: boolean;
    /**
     * 03.12 (Nila lēmums B) - svaiga ielāde un «Aizpildīt no ielādētā»: aizpilda tikai tukšos transporta laukus;
     * lauku, kurā joprojām ir iepriekšējā OneAuto vērtība (`oneautoIngest.vehicleFingerprint`), drīkst atjaunot.
     * Komplektāciju papildina - esošās rindas (arī admina) paliek.
     */
    fillEmptyOnly?: boolean;
    /** 03.12: lauki, ko šoreiz neaizpilda (piem. VIN Decoder modelis pret reģistru). */
    skipVehicleKeys?: readonly (keyof OutvinVehicleInfo)[];
  },
): T {
  const fillEmptyOnly = input.fillEmptyOnly === true;
  const override = input.vehicleOverride === true && !fillEmptyOnly;
  const prevFp = current.oneautoIngest?.vehicleFingerprint ?? {};
  const nextFp: Partial<Record<keyof OutvinVehicleInfo, string>> = {};
  /** Lauks ir brīvs OneAuto vērtībai: tukšs vai tajā joprojām iepriekšējā OneAuto vērtība. */
  const oneautoMayWrite = (key: keyof OutvinVehicleInfo, cur: string): boolean => {
    const c = cur.trim();
    return !c || (prevFp[key] != null && prevFp[key] === c);
  };
  const report = current.outvinReport ?? emptyOutvinDealerReport();
  const mapped = oneautoPowertrainToVehicleInfo(input.display.powertrain);
  const mappedInfo = sanitizeDealerVehicleInfo(mapped.vehicleInfo);
  for (const k of input.skipVehicleKeys ?? []) delete mappedInfo[k];
  const vehicleInfo: OutvinVehicleInfo = { ...emptyOutvinVehicleInfo(), ...report.vehicleInfo };
  for (const { key } of OUTVIN_VEHICLE_INFO_ROWS) {
    const incoming = (mappedInfo[key] ?? "").trim();
    if (!incoming) continue;
    if (fillEmptyOnly) {
      if (oneautoMayWrite(key, vehicleInfo[key])) {
        vehicleInfo[key] = incoming.slice(0, 500);
        nextFp[key] = vehicleInfo[key];
      } else if (prevFp[key] != null && vehicleInfo[key].trim() === incoming.slice(0, 500)) {
        nextFp[key] = prevFp[key];
      }
      continue;
    }
    vehicleInfo[key] = mergeVehicleField(vehicleInfo[key], incoming, override);
  }
  // Iepriekšējās OneAuto vērtības laukos, kurus šī ielāde nedeva, paliek atzīmētas (vēlāk drīkst atjaunot).
  if (fillEmptyOnly) {
    for (const [k, v] of Object.entries(prevFp) as [keyof OutvinVehicleInfo, string][]) {
      if (nextFp[k] == null && vehicleInfo[k].trim() === v) nextFp[k] = v;
    }
  }
  if (!vehicleInfo.vinCode.trim() && input.ingest.lastFetchedVin.trim()) {
    vehicleInfo.vinCode = input.ingest.lastFetchedVin.trim().slice(0, 24);
  }

  const reportEquip = report.equipment.filter(outvinEquipmentLineHasData);
  const incomingEquip = oneautoDisplayToEquipment(input.display);
  const apiMapped =
    OUTVIN_VEHICLE_INFO_ROWS.some(({ key }) => (mappedInfo[key] ?? "").trim()) || incomingEquip.length > 0;
  const apiBase = current.outvin ?? (apiMapped ? emptyOutvinDataBundle(vehicleInfo.vinCode) : undefined);
  const nextOutvin = apiBase
    ? {
        ...apiBase,
        vehicleInfo: fillEmptyOnly
          ? overlayNonemptyVehicleInfo(
              apiBase.vehicleInfo,
              Object.fromEntries(
                OUTVIN_VEHICLE_INFO_ROWS.filter(({ key }) => oneautoMayWrite(key, apiBase.vehicleInfo?.[key] ?? "")).map(
                  ({ key }) => [key, mappedInfo[key] ?? ""],
                ),
              ) as Partial<OutvinVehicleInfo>,
            )
          : overlayNonemptyVehicleInfo(apiBase.vehicleInfo, mappedInfo),
        ...(incomingEquip.length > 0
          ? {
              equipment: fillEmptyOnly
                ? appendMissingEquipment((apiBase.equipment ?? []).filter(outvinEquipmentLineHasData), incomingEquip)
                : incomingEquip,
            }
          : {}),
      }
    : undefined;

  const equipment =
    incomingEquip.length === 0 ? reportEquip : fillEmptyOnly ? appendMissingEquipment(reportEquip, incomingEquip) : incomingEquip;

  let serviceWorks = dropFutureDatedRows(current.serviceWorks ?? []);
  for (const row of dropFutureDatedRows(oneautoDisplayToServiceWorks(input.display))) {
    serviceWorks = mergeAutoRecordsServiceWorkRow(serviceWorks, row);
  }

  const serviceHistory = mergeMileageRows(
    current.serviceHistory ?? [],
    oneautoDisplayToMileageRows(input.display),
  );

  const notes = input.notes ?? {};
  const payloads: Partial<Record<OneautoProductId, unknown>> = {};
  for (const id of ONEAUTO_PRODUCT_IDS) {
    const payload = input.ingest.results[id]?.payload;
    if (payload != null) payloads[id] = payload;
  }
  const rebuiltOriginal = filledOneautoServiceEvents(buildOneautoDisplay(payloads).serviceTimeline);
  const incomingOriginal = filledOneautoServiceEvents(input.ingest.serviceTimelineOriginal);
  const keptOriginal = filledOneautoServiceEvents(current.oneautoIngest?.serviceTimelineOriginal);
  const serviceTimelineOriginal =
    rebuiltOriginal.length > 0
      ? rebuiltOriginal
      : incomingOriginal.length > 0
        ? incomingOriginal
        : keptOriginal;

  return {
    ...current,
    ...(nextOutvin ? { outvin: nextOutvin } : {}),
    outvinReport: { ...report, vehicleInfo, equipment },
    serviceWorks,
    serviceHistory,
    serviceHistoryNotes: fillEmptyNote(current.serviceHistoryNotes ?? "", notes.serviceHistoryNotes ?? ""),
    oilChangeIntervalNotes: fillEmptyNote(
      current.oilChangeIntervalNotes ?? "",
      notes.oilChangeIntervalNotes ?? "",
    ),
    comments: fillEmptyNote(current.comments ?? "", notes.comments ?? ""),
    aiContextRaw: appendOemLeftovers(
      fillEmptyNote(current.aiContextRaw ?? "", notes.aiContextRaw ?? ""),
      mapped.leftovers,
    ),
    oneautoIngest: mergeOneautoIngest(current.oneautoIngest, {
      ...input.ingest,
      ...(fillEmptyOnly ? { vehicleFingerprint: nextFp } : {}),
      serviceTimelineOriginal,
    }),
  };
}

export function oneautoBlockHasFoldableContent(oa: OneautoBlockState | null | undefined): boolean {
  if (!oa) return false;
  if (oneautoDisplayHasRows(oa.display)) return true;
  if (ONEAUTO_PRODUCT_IDS.some((id) => oa.results[id]?.payload != null)) return true;
  return Boolean(
    oa.lastFetchedVin.trim() ||
      oa.serviceHistoryNotes.trim() ||
      oa.oilChangeIntervalNotes.trim() ||
      oa.comments.trim() ||
      oa.aiContextRaw.trim(),
  );
}

function displayFromOneauto(oa: OneautoBlockState): OneautoDisplaySections {
  if (oneautoDisplayHasRows(oa.display)) return oa.display;
  const payloads: Partial<Record<OneautoProductId, unknown>> = {};
  for (const id of ONEAUTO_PRODUCT_IDS) payloads[id] = oa.results[id]?.payload;
  return buildOneautoDisplay(payloads);
}

export function foldOneautoBlockIntoAutoRecords<T extends AutoRecordsOneautoTarget>(
  autoRecords: T,
  oneauto: OneautoBlockState,
): { autoRecords: T; oneauto: OneautoBlockState } {
  if (!oneautoBlockHasFoldableContent(oneauto)) {
    return { autoRecords, oneauto };
  }
  return {
    autoRecords: applyOneautoToAutoRecords(autoRecords, {
      display: displayFromOneauto(oneauto),
      ingest: mergeOneautoIngest(autoRecords.oneautoIngest, ingestFromOneautoBlock(oneauto)),
      notes: {
        serviceHistoryNotes: oneauto.serviceHistoryNotes,
        oilChangeIntervalNotes: oneauto.oilChangeIntervalNotes,
        comments: oneauto.comments,
        aiContextRaw: oneauto.aiContextRaw,
      },
      vehicleOverride: false,
    }),
    oneauto: emptyOneautoBlock(),
  };
}

export function resolveDealerAutoRecords<T extends AutoRecordsOneautoTarget>(
  autoRecords: T | null | undefined,
  oneauto: OneautoBlockState | null | undefined,
  empty: T,
): T {
  const ar = autoRecords ?? empty;
  if (!oneauto || !oneautoBlockHasFoldableContent(oneauto)) return ar;
  return foldOneautoBlockIntoAutoRecords(ar, oneauto).autoRecords;
}

export function oneautoIngestHasMeta(ingest: AutoRecordsOneautoIngest | null | undefined): boolean {
  if (!ingest) return false;
  return Boolean(ingest.lastFetchedVin.trim() || ingest.fetchedAt.trim() || Object.keys(ingest.results).length > 0);
}

/**
 * Klienta PDF ar dīlera sadaļu, bet izslēgtu «OneAuto PDF» slēdzi (02.12 kļūda: slēdzis tika ignorēts, jo
 * OneAuto dati ielādes brīdī tiek ieplūdināti dīlera blokā). Izņem rindas, kas nāk no OneAuto servisa laika
 * līnijas (datums + odometrs), OneAuto komplektāciju un OneAuto ielādes metadatus. Transportlīdzekļa dati paliek
 * (tie ir arī no citiem dīlera avotiem, un tos atsevišķi izslēdz lauku ķekši).
 */
export function stripOneautoFromAutoRecords<T extends AutoRecordsOneautoTarget>(ar: T): T {
  const ingest = ar.oneautoIngest;
  if (!ingest) return ar;
  const payloads: Partial<Record<OneautoProductId, unknown>> = {};
  for (const id of ONEAUTO_PRODUCT_IDS) {
    const payload = ingest.results?.[id]?.payload;
    if (payload != null) payloads[id] = payload;
  }
  const display = buildOneautoDisplay(payloads);
  const fromApi = oneautoDisplayToServiceWorks(display);
  const fromOriginal = oneautoDisplayToServiceWorks({ ...display, serviceTimeline: ingest.serviceTimelineOriginal ?? [] });
  const workKey = (r: { date: string; odometer: string }) =>
    `${formatAutoRecordsDateForOutput(r.date) || r.date.trim()}|${normalizeAutoRecordsOdometer(r.odometer)}`;
  const oneautoKeys = new Set([...fromApi, ...fromOriginal].map(workKey));
  const equipKey = (l: OutvinEquipmentLine) => `${l.code.trim()}|${l.description.trim()}`.toLowerCase();
  const oneautoEquip = new Set(oneautoDisplayToEquipment(display).map(equipKey));
  const dropEquip = (lines: OutvinEquipmentLine[] | undefined) =>
    lines && oneautoEquip.size > 0 ? lines.filter((l) => !oneautoEquip.has(equipKey(l))) : lines;
  const next: T = {
    ...ar,
    serviceWorks: oneautoKeys.size > 0 ? (ar.serviceWorks ?? []).filter((r) => !oneautoKeys.has(workKey(r))) : ar.serviceWorks,
    serviceHistory:
      oneautoKeys.size > 0 ? (ar.serviceHistory ?? []).filter((r) => !oneautoKeys.has(workKey(r))) : ar.serviceHistory,
    ...(ar.outvinReport ? { outvinReport: { ...ar.outvinReport, equipment: dropEquip(ar.outvinReport.equipment) ?? [] } } : {}),
    ...(ar.outvin ? { outvin: { ...ar.outvin, equipment: dropEquip(ar.outvin.equipment) ?? [] } } : {}),
  };
  delete next.oneautoIngest;
  return next;
}
