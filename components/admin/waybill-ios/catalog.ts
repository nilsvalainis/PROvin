"use client";

/** CSDD kataloga lasītāji pavadzīmes formai (docs/iriss-pavadzimes-izvele-api.md). Uz CSDD no šiem ceļiem nekas neiet. */

export type Opt = { id: string; name: string };
export type CatalogBase = {
  ready: boolean;
  makes: Array<Opt & { read?: boolean }>;
  offices: Opt[];
  representatives: Opt[];
  defaults: { routeFrom: string; csddOfficeId: string; validHours: number };
};
export type ModelChoice = { makeId: string; make: string; modelId: string; model: string };
export type ModelMatch = { status: "sure" | "choose" | "none" | "unknown"; choice: ModelChoice | null; candidates: ModelChoice[]; make: Opt | null };
/** typeStreet: šīs pilsētas ielas nav nolasītas - ielu raksta ar roku. street un houseNo: jau uzrakstīts meklēšanā. */
export type AddrNode = { kavId: string; text: string; sel: boolean; hasChildren: boolean; typeStreet?: boolean; street?: string; houseNo?: string };

const URL_BASE = "/api/admin/iriss/waybill-catalog";
type J = Record<string, unknown>;
async function get(qs: string): Promise<J | null> {
  try {
    const res = await fetch(`${URL_BASE}${qs}`, { credentials: "include", cache: "no-store" });
    const j = (await res.json().catch(() => null)) as J | null;
    return res.ok && j && j.ok !== false ? j : null;
  } catch {
    return null;
  }
}
const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

export async function fetchCatalogBase(): Promise<CatalogBase | null> {
  const j = await get("");
  if (!j) return null;
  const d = (j.defaults ?? {}) as Partial<CatalogBase["defaults"]>;
  return {
    ready: j.ready === true,
    makes: arr(j.makes),
    offices: arr(j.offices),
    representatives: arr(j.representatives),
    defaults: { routeFrom: d.routeFrom ?? "", csddOfficeId: d.csddOfficeId ?? "24", validHours: d.validHours ?? 48 },
  };
}

export async function fetchModelMatch(text: string, vin = ""): Promise<ModelMatch | null> {
  const j = await get(`?model=${encodeURIComponent(text)}${vin ? `&vin=${encodeURIComponent(vin)}` : ""}`);
  if (!j) return null;
  return { status: (j.status as ModelMatch["status"]) ?? "unknown", choice: (j.choice as ModelChoice | null) ?? null, candidates: arr(j.candidates), make: (j.make as Opt | null) ?? null };
}

export async function fetchMakes(q: string): Promise<Opt[] | null> {
  const j = await get(`?makes=${encodeURIComponent(q)}`);
  return j ? arr<Opt>(j.makes) : null;
}

export async function fetchMakeModels(makeId: string, q = ""): Promise<{ read: boolean; models: Opt[] } | null> {
  const j = await get(`?makeId=${encodeURIComponent(makeId)}${q ? `&q=${encodeURIComponent(q)}` : ""}`);
  return j ? { read: j.read === true, models: arr(j.models) } : null;
}

export async function fetchAddresses(opts: { q?: string; parentId?: string }): Promise<AddrNode[] | null> {
  const qs = opts.q ? `?address=${encodeURIComponent(opts.q)}` : `?parentId=${encodeURIComponent(opts.parentId ?? "")}`;
  const j = await get(qs);
  return j ? arr<AddrNode>(j.addresses) : null;
}

const RECENT_KEY = "wbios-recent-v1";
export type Recents = { models: string[]; addresses: Array<{ text: string; kavId: string; street?: string; houseName: string; houseNo: string }> };

export function readRecents(): Recents {
  try {
    const raw = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? "null") as Partial<Recents> | null;
    return { models: arr<string>(raw?.models).filter((x) => typeof x === "string").slice(0, 8), addresses: arr<Recents["addresses"][number]>(raw?.addresses).slice(0, 8) };
  } catch {
    return { models: [], addresses: [] };
  }
}

export function pushRecent(kind: "models" | "addresses", value: string | Recents["addresses"][number]): void {
  try {
    const cur = readRecents();
    if (kind === "models") cur.models = [value as string, ...cur.models.filter((x) => x !== value)].slice(0, 8);
    else cur.addresses = [value as Recents["addresses"][number], ...cur.addresses.filter((x) => x.text !== (value as { text: string }).text)].slice(0, 8);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(cur));
  } catch {
    /* nesen lietotie nav obligāti */
  }
}
