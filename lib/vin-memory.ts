/**
 * VIN atmiņa: ko mēs paši esam redzējuši par konkrētu VIN (datums + km + avots + modelis), bez bildēm
 * un bez personas datiem. Pilda izsoļu ielase (Autobid, eCarsTrade, Openline; Auto1 VIN slēpj) un
 * pasūtījumi ar CSDD modeli. Nākotnē: auditiem "mūsu arhīvā 2024-03 184 000 km (Autobid)".
 *
 * Tīrās funkcijas (apvienošana, dedupe) šeit; krātuve `lib/vin-memory-store.ts`.
 * Viens VIN - viens ieraksts ar novērojumu sarakstu; vienā dienā no viena avota tikai viens novērojums.
 */
import { SMALL_ODOMETER_DROP_MAX_KM } from "@/lib/odometer-small-drop";


export const VIN_MEMORY_SOURCES = ["auto1", "autobid", "openline", "ecarstrade", "order", "quick_eval", "logistics", "thecarapi"] as const;
export type VinMemorySource = (typeof VIN_MEMORY_SOURCES)[number];

export type VinMemoryField = { key: string; label: string; value: string };

export type VinMemoryPhoto = {
  id: string;
  date?: string;
  caption?: string;
  sourceUrl?: string;
  contentHash?: string;
};

export type VinObservation = {
  /** `YYYY-MM-DD` (Europe/Riga nav svarīgs - diena, kad redzēts). */
  date: string;
  source: VinMemorySource;
  /** Nobraukums km; `null`, ja avots nedod. */
  km: number | null;
  /** Marka un modelis, kā avots to raksta (īss). */
  model?: string;
  /** `YYYY-MM` vai `YYYY-MM-DD` pirmā reģistrācija, ja zināma. */
  firstRegistration?: string;
  country?: string;
  /** Izsoles ID. Kopā ar platformu dod dedup atslēgu. */
  auctionId?: string;
  platform?: string;
  venue?: string;
  price?: string;
  fields?: VinMemoryField[];
  raw?: unknown;
  photos?: VinMemoryPhoto[];
  /** Kad ieraksts ielikts mūsu arhīvā (ISO). Nav avota archived_at. */
  archivedAt?: string;
};

export type VinMemoryEntry = {
  vin: string;
  observations: VinObservation[];
  updatedAt: string;
};

export type VinMemoryTable = Record<string, VinMemoryEntry>;

const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;

/** Īsts VIN mūsu atmiņai: 17 zīmes bez I/O/Q; tīri heksa virknes (Auto1 jaucējkodi) izslēgtas. */
export function isMemoryVin(raw: string): boolean {
  const v = raw.replace(/\s+/g, "").toUpperCase();
  if (!VIN_RE.test(v)) return false;
  if (/^[0-9A-F]{17}$/.test(v)) return false;
  return true;
}

export function normalizeVin(raw: string): string {
  return raw.replace(/\s+/g, "").toUpperCase();
}

function cleanKm(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/[^\d]/g, "")) : NaN;
  return Number.isFinite(n) && n > 0 && n < 5_000_000 ? Math.round(n) : null;
}

function cleanDate(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const m = v.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}

function cleanIsoStamp(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const s = v.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return undefined;
  return s.slice(0, 40);
}

function cleanShort(v: unknown, max = 80): string | undefined {
  if (typeof v !== "string") return undefined;
  const s = v.replace(/\s+/g, " ").trim();
  return s ? s.slice(0, max) : undefined;
}

/**
 * 03.12: Openlane lapas virsraksts («Online Car Auctions - Buy & Sell Used Cars - OPENLANE») nav modelis.
 * Tādu vērtību netur arhīvā un nerāda (esošos ierakstus filtrē lasot, datus nemaina).
 */
export function isAuctionPageTitle(v: unknown): boolean {
  if (typeof v !== "string") return false;
  return /online\s+car\s+auctions|buy\s*&\s*sell\s+used\s+cars|^\s*openlane\s*$|-\s*openlane\s*$|^\s*autobid(\.de)?\s*$/i.test(v);
}

export function cleanArchiveModel(v: unknown): string | undefined {
  const m = cleanShort(v);
  return m && !isAuctionPageTitle(m) ? m : undefined;
}

export type VinObservationInput = {
  vin: string;
  date: unknown;
  source: VinMemorySource;
  km?: unknown;
  model?: unknown;
  firstRegistration?: unknown;
  country?: unknown;
  auctionId?: unknown;
  platform?: unknown;
  venue?: unknown;
  price?: unknown;
  fields?: unknown;
  raw?: unknown;
  photos?: unknown;
  archivedAt?: unknown;
};

/** Sakārto ievadi; `null`, ja VIN vai datums nederīgs. */
export function toObservation(input: VinObservationInput): { vin: string; obs: VinObservation } | null {
  if (!isMemoryVin(input.vin)) return null;
  const date = cleanDate(input.date);
  if (!date) return null;
  const obs: VinObservation = { date, source: input.source, km: cleanKm(input.km) };
  const model = cleanArchiveModel(input.model);
  if (model) obs.model = model;
  const fr = cleanShort(input.firstRegistration, 10);
  if (fr && /^\d{4}(-\d{2}){1,2}$/.test(fr)) obs.firstRegistration = fr;
  const country = cleanShort(input.country, 2);
  if (country && /^[A-Z]{2}$/i.test(country)) obs.country = country.toUpperCase();
  const extra = extraObservation(input);
  return { vin: normalizeVin(input.vin), obs: { ...obs, ...extra } };
}

function lotKey(obs: VinObservation): string {
  const id = (obs.auctionId || "").trim();
  if (!id) return "";
  return `${(obs.platform || obs.source).trim().toLowerCase()}|${id}`;
}

function sameObservation(a: VinObservation, b: VinObservation): boolean {
  const aLot = lotKey(a);
  const bLot = lotKey(b);
  if (aLot || bLot) return aLot !== "" && aLot === bLot;
  return a.date === b.date && a.source === b.source;
}

function extraObservation(input: VinObservationInput): Partial<VinObservation> {
  const out: Partial<VinObservation> = {};
  const auctionId = cleanShort(input.auctionId, 80);
  if (auctionId) out.auctionId = auctionId;
  const platform = cleanShort(input.platform, 40);
  if (platform) out.platform = platform.toLowerCase();
  const venue = cleanShort(input.venue, 80);
  if (venue) out.venue = venue;
  const price = cleanShort(input.price, 40);
  if (price) out.price = price;
  const fields = cleanFields(input.fields);
  if (fields.length) out.fields = fields;
  if (input.raw !== undefined && input.raw !== null) out.raw = input.raw;
  const photos = cleanPhotos(input.photos);
  if (photos.length) out.photos = photos;
  const archivedAt = cleanIsoStamp(input.archivedAt);
  if (archivedAt) out.archivedAt = archivedAt;
  return out;
}

function cleanFields(raw: unknown): VinMemoryField[] {
  if (!Array.isArray(raw)) return [];
  const out: VinMemoryField[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as { key?: unknown; label?: unknown; value?: unknown };
    const key = cleanShort(row.key, 200);
    if (!key) continue;
    out.push({
      key,
      label: cleanShort(row.label, 200) || key,
      value: typeof row.value === "string" ? row.value.slice(0, 2000) : "",
    });
    if (out.length >= 800) break;
  }
  return out;
}

function cleanPhotos(raw: unknown): VinMemoryPhoto[] {
  if (!Array.isArray(raw)) return [];
  const out: VinMemoryPhoto[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as { id?: unknown; date?: unknown; caption?: unknown; sourceUrl?: unknown; contentHash?: unknown };
    const id = typeof row.id === "string" ? row.id : "";
    if (!/^ih_ph_[a-f0-9]{24}$/.test(id)) continue;
    const photo: VinMemoryPhoto = { id };
    const date = cleanDate(row.date);
    if (date) photo.date = date;
    const caption = cleanShort(row.caption, 120);
    if (caption) photo.caption = caption;
    const sourceUrl = cleanShort(row.sourceUrl, 500);
    if (sourceUrl) photo.sourceUrl = sourceUrl;
    const contentHash = cleanShort(row.contentHash, 80);
    if (contentHash) photo.contentHash = contentHash;
    out.push(photo);
    if (out.length >= 100) break;
  }
  return out;
}

/**
 * Tīra funkcija: pievieno novērojumus tabulai. Vienā dienā no viena avota paliek viens ieraksts
 * (jaunākais km, ja tas ir lielāks par 0). Atgriež jauno tabulu un pievienoto skaitu.
 */
export function mergeObservations(
  table: VinMemoryTable,
  inputs: VinObservationInput[],
  now: Date = new Date(),
): { table: VinMemoryTable; added: number; updated: number } {
  const out: VinMemoryTable = { ...table };
  let added = 0;
  let updated = 0;
  const stamp = now.toISOString();
  for (const input of inputs) {
    const parsed = toObservation(input);
    if (!parsed) continue;
    const prev = out[parsed.vin];
    const list = prev ? [...prev.observations] : [];
    const idx = list.findIndex((o) => sameObservation(o, parsed.obs));
    if (idx >= 0) {
      const old = list[idx];
      const next: VinObservation = { ...old, ...parsed.obs, km: parsed.obs.km ?? old.km };
      if (JSON.stringify(next) === JSON.stringify(old)) continue;
      list[idx] = next;
      updated += 1;
    } else {
      list.push(parsed.obs);
      added += 1;
    }
    list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.source.localeCompare(b.source)));
    out[parsed.vin] = { vin: parsed.vin, observations: list, updatedAt: stamp };
  }
  return { table: out, added, updated };
}

/** Izņem vienu VIN no šķembas. Tukša šķemba paliek tukša tabula; fails jādzēš krātuvē. */
export function removeVinFromTable(table: VinMemoryTable, vinRaw: string): { table: VinMemoryTable; removed: boolean } {
  const vin = normalizeVin(vinRaw);
  if (!table[vin]) return { table, removed: false };
  const next = { ...table };
  delete next[vin];
  return { table: next, removed: true };
}

/** Pēdējais zināmais nobraukums (ar datumu un avotu) vai `null`. */
export function latestKm(entry: VinMemoryEntry | undefined): VinObservation | null {
  if (!entry) return null;
  const withKm = entry.observations.filter((o) => o.km);
  return withKm.length ? withKm[withKm.length - 1] : null;
}

/** Nobraukuma pretruna: vēlāks novērojums ar mazāku km nekā agrāks (rullēts odometrs vai kļūda). */
export function kmRollback(entry: VinMemoryEntry | undefined): { earlier: VinObservation; later: VinObservation } | null {
  if (!entry) return null;
  const withKm = entry.observations.filter((o): o is VinObservation & { km: number } => typeof o.km === "number");
  for (let i = 1; i < withKm.length; i += 1) {
    // Sīks kritums (≤ SMALL_ODOMETER_DROP_MAX_KM) ir noapaļošana / novēlota ievade, nevis pretruna (Nils 23.12).
    if (withKm[i - 1].km - withKm[i].km > SMALL_ODOMETER_DROP_MAX_KM) return { earlier: withKm[i - 1], later: withKm[i] };
  }
  return null;
}

export function parseVinMemoryTable(raw: unknown): VinMemoryTable {
  const out: VinMemoryTable = {};
  const entries = (raw as { entries?: unknown })?.entries;
  if (!entries || typeof entries !== "object") return out;
  for (const [vin, e] of Object.entries(entries as Record<string, unknown>)) {
    if (!isMemoryVin(vin) || !e || typeof e !== "object") continue;
    const obsRaw = (e as { observations?: unknown }).observations;
    const observations: VinObservation[] = [];
    for (const o of Array.isArray(obsRaw) ? obsRaw : []) {
      if (!o || typeof o !== "object") continue;
      const r = o as Record<string, unknown>;
      const source = VIN_MEMORY_SOURCES.find((s) => s === r.source);
      const date = cleanDate(r.date);
      if (!source || !date) continue;
      const obs: VinObservation = { date, source, km: cleanKm(r.km) };
      const model = cleanArchiveModel(r.model);
      if (model) obs.model = model;
      const fr = cleanShort(r.firstRegistration, 10);
      if (fr) obs.firstRegistration = fr;
      const c = cleanShort(r.country, 2);
      if (c) obs.country = c.toUpperCase();
      const extra = extraObservation({
        vin,
        date,
        source,
        auctionId: r.auctionId,
        platform: r.platform,
        venue: r.venue,
        price: r.price,
        fields: r.fields,
        raw: r.raw,
        photos: r.photos,
        archivedAt: r.archivedAt,
      });
      observations.push({ ...obs, ...extra });
    }
    if (!observations.length) continue;
    const updatedAt = typeof (e as { updatedAt?: unknown }).updatedAt === "string" ? (e as { updatedAt: string }).updatedAt : new Date(0).toISOString();
    out[normalizeVin(vin)] = { vin: normalizeVin(vin), observations, updatedAt };
  }
  return out;
}

export function serializeVinMemoryTable(table: VinMemoryTable): string {
  return JSON.stringify({ version: 1, entries: table });
}
