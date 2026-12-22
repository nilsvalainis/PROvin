/**
 * CSDD katalogs pavadzīmes formai: markas, modeļi, CSDD nodaļas un adreses ar CSDD id. Avots ir tikai lasošs nolasījums
 * (scripts/iriss-ttr/csdd-catalog-read.mjs); uz CSDD no šejienes neviens pieprasījums neiet.
 * Kamēr katalogs nav nolasīts, viss strādā kā līdz šim (teksts, noklusējuma maršruts), un modeli atrod worker CSDD formā.
 */

import { parseWaybillAddress, waybillAddressText } from "@/scripts/iriss-ttr/csdd-address-core.mjs";
import { compactName, learnedKey, matchCsddVehicle, parseCsddModelChoice } from "@/scripts/iriss-ttr/csdd-models-core.mjs";

export type CsddOption = { id: string; name: string };
export type CsddModelChoice = { makeId: string; make: string; modelId: string; model: string };
export type WaybillAddress = { kavId: string; path: string[]; houseName: string; houseNo: string };
export type WaybillOffice = CsddOption;
/** parentId tukšs - augšējais līmenis (novads vai valstspilsēta). sel - CSDD ļauj izvēlēties pašu mezglu. */
export type CsddAddressNode = CsddOption & { parentId: string; sel: boolean };

export type CsddCatalog = {
  version: 1;
  readAt: string;
  makes: CsddOption[];
  models: Record<string, CsddOption[]>;
  offices: CsddOption[];
  places: CsddOption[];
  representatives: CsddOption[];
  addresses: CsddAddressNode[];
};

/** Ko prasīja -> ko CSDD uzrakstīja. texts: viens teksts var būt vairāki modeļi (tad vienmēr jautā). Bez personas datiem. */
export type CsddLearned = { version: 1; texts: Record<string, CsddModelChoice[]>; vins: Record<string, CsddModelChoice> };

const LEARNED_MAX = 3000;
const ID_RE = /^\d{1,12}$/;
const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;

export const emptyCsddCatalog = (): CsddCatalog => ({
  version: 1,
  readAt: "",
  makes: [],
  models: {},
  offices: [],
  places: [],
  representatives: [],
  addresses: [],
});
export const emptyCsddLearned = (): CsddLearned => ({ version: 1, texts: {}, vins: {} });

function options(raw: unknown, max: number): CsddOption[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, max).flatMap((o) => {
    const id = String(o?.id ?? "").trim();
    const name = typeof o?.name === "string" ? o.name.replace(/\s+/g, " ").trim().slice(0, 160) : "";
    return ID_RE.test(id) && name ? [{ id, name }] : [];
  });
}

export function parseCsddCatalog(raw: unknown): CsddCatalog {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const models = o.models && typeof o.models === "object" ? (o.models as Record<string, unknown>) : {};
  const sel = new Map(
    (Array.isArray(o.addresses) ? o.addresses : []).map((a) => [String(a?.id), { parentId: String(a?.parentId ?? ""), sel: a?.sel === true }]),
  );
  return {
    version: 1,
    readAt: typeof o.readAt === "string" && Number.isFinite(Date.parse(o.readAt)) ? o.readAt : "",
    makes: options(o.makes, 5000),
    models: Object.fromEntries(Object.entries(models).filter(([id]) => ID_RE.test(id)).map(([id, list]) => [id, options(list, 5000)])),
    offices: options(o.offices, 200),
    places: options(o.places, 200),
    representatives: options(o.representatives, 200),
    addresses: options(o.addresses, 60_000).map((a) => ({ ...a, ...sel.get(a.id)! })),
  };
}

export function parseCsddLearned(raw: unknown): CsddLearned {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const entries = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? Object.entries(v) : []);
  return {
    version: 1,
    texts: Object.fromEntries(
      entries(o.texts).map(([k, list]) => [k, (Array.isArray(list) ? list : []).map(parseCsddModelChoice).filter((c): c is CsddModelChoice => c !== null)]),
    ),
    vins: Object.fromEntries(
      entries(o.vins).flatMap(([vin, c]) => {
        const choice = parseCsddModelChoice(c);
        return choice && VIN_RE.test(vin) ? [[vin, choice] as const] : [];
      }),
    ),
  };
}

export type WaybillModelMatch = {
  status: "sure" | "choose" | "none";
  choice: CsddModelChoice | null;
  candidates: CsddModelChoice[];
  make: CsddOption | null;
};

/** null - katalogs vai šīs markas modeļi vēl nav nolasīti (nezināms; izlemj worker CSDD formā). */
export function matchWaybillModel(
  catalog: CsddCatalog,
  learned: CsddLearned,
  input: { text: string; vin?: string; registryText?: string },
): WaybillModelMatch | null {
  if (!catalog.makes.length) return null;
  const m = matchCsddVehicle({ ...input, makes: catalog.makes, modelsOf: (id) => catalog.models[id] ?? [], learned });
  if (m.status === "none" && m.make && !catalog.models[m.make.id]) return null;
  return { status: m.status, choice: m.choice, candidates: m.candidates, make: m.make };
}

/** Izvēle pēc CSDD id; nosaukumus ņem no kataloga, nevis no pieprasījuma. */
export function catalogModelChoice(catalog: CsddCatalog, raw: unknown): CsddModelChoice | null {
  const o = raw && typeof raw === "object" ? (raw as { makeId?: unknown; modelId?: unknown }) : {};
  const make = catalog.makes.find((m) => m.id === String(o.makeId ?? ""));
  const model = make && catalog.models[make.id]?.find((m) => m.id === String(o.modelId ?? ""));
  return make && model ? { makeId: make.id, make: make.name, modelId: model.id, model: model.name } : null;
}

export function catalogOffice(catalog: CsddCatalog, id: unknown): WaybillOffice | null {
  if (id === "") return { id: "", name: "" };
  return catalog.offices.find((o) => o.id === String(id ?? "")) ?? null;
}

function pathOf(byId: ReadonlyMap<string, CsddAddressNode>, node: CsddAddressNode): string[] {
  const path = [node.name];
  for (let p = byId.get(node.parentId); p && path.length < 6; p = byId.get(p.parentId)) path.unshift(p.name);
  return path;
}

/** Adrese pēc koka id un mājas; ceļu (pilsēta, iela) ņem no kataloga, tāpēc teksts vienmēr ir tas, ko rakstīs CSDD. */
export function catalogAddress(catalog: CsddCatalog, raw: unknown): WaybillAddress | null {
  const o = raw && typeof raw === "object" ? (raw as { kavId?: unknown; houseName?: unknown; houseNo?: unknown }) : {};
  const byId = new Map(catalog.addresses.map((a) => [a.id, a]));
  const node = byId.get(String(o.kavId ?? ""));
  if (!node?.sel) return null;
  return parseWaybillAddress({ kavId: node.id, path: pathOf(byId, node), houseName: o.houseName, houseNo: o.houseNo });
}

export type CsddAddressHit = { kavId: string; text: string; sel: boolean; hasChildren: boolean };

/** Adrešu meklēšana («tukums rigas», «brivibas gatve») vai viena mezgla bērni (parentId; "" - novadi un valstspilsētas). */
export function searchCsddAddresses(catalog: CsddCatalog, query: { q?: string; parentId?: string }, limit = 30): CsddAddressHit[] {
  const byId = new Map(catalog.addresses.map((a) => [a.id, a]));
  const parents = new Set(catalog.addresses.map((a) => a.parentId));
  const words = (query.q ?? "").split(/[\s,]+/).map(compactName).filter(Boolean);
  const rows: { hit: CsddAddressHit; rank: number }[] = [];
  for (const node of catalog.addresses) {
    if (query.parentId !== undefined && node.parentId !== query.parentId) continue;
    const path = pathOf(byId, node);
    const all = path.map(compactName).join(" ");
    if (words.length && !words.every((w) => all.includes(w))) continue;
    const own = compactName(node.name);
    // Vispirms tie, kuru pašu nosaukums sākas ar meklēto, tad īsāks ceļš.
    const rank = (words.length && own.startsWith(words[words.length - 1]) ? 0 : 10) + path.length;
    rows.push({ hit: { kavId: node.id, text: path.join(", "), sel: node.sel, hasChildren: parents.has(node.id) }, rank });
  }
  return rows
    .sort((a, b) => a.rank - b.rank || a.hit.text.localeCompare(b.hit.text, "lv"))
    .slice(0, limit)
    .map((r) => r.hit);
}

/** Pēc izdotas pavadzīmes vai cilvēka izvēles. Atgriež null, ja nekas nemainās. */
export function learnCsddModel(doc: CsddLearned, input: { text: string; vin?: string; choice: CsddModelChoice }): CsddLearned | null {
  const { choice } = input;
  const key = learnedKey(input.text);
  const same = (c?: CsddModelChoice) => c?.makeId === choice.makeId && c?.modelId === choice.modelId;
  const vin = VIN_RE.test(input.vin ?? "") ? input.vin! : "";
  const known = doc.texts[key] ?? [];
  const textNew = Boolean(key) && !known.some(same);
  const vinNew = Boolean(vin) && !same(doc.vins[vin]);
  if (!textNew && !vinNew) return null;
  const cap = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).slice(-LEARNED_MAX));
  return {
    version: 1,
    texts: textNew ? cap({ ...doc.texts, [key]: [...known, choice].slice(-5) }) : doc.texts,
    vins: vinNew ? cap({ ...doc.vins, [vin]: choice }) : doc.vins,
  };
}

export const csddModelText = (c: CsddModelChoice) => `${c.make} ${c.model}`;
export { waybillAddressText };
