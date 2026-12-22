// CSDD kataloga lasīšana (markas, modeļi, CSDD nodaļas, vietas, pārstāvji, adrešu koks): plāns, limiti un atsākšana. Bez IO,
// testi: lib/csdd-catalog-read.test.ts. Palaiž csdd-catalog-read.mjs. TIKAI LASA: reader ir adaptera readFormLists /
// readMakeModels / readTreeNode (ex('lapv',0,'a=3'), lapv_kmod un adrešu koka GET); laukus nepilda un neko nesaglabā.

import { isTreeGroup } from "./csdd-address-core.mjs";
import { compactName } from "./csdd-models-core.mjs";

/** Vispirms: markas no mūsu pavadzīmēm (07.11-22.12), tad biežākās Latvijas tirgū. Pārējās ar --makes=all. */
export const COMMON_MAKES = [
  "VOLVO", "MERCEDES BENZ", "VW", "AUDI", "BMW", "SKODA", "SEAT", "TOYOTA", "PEUGEOT", "ATEC",
  "FORD", "OPEL", "RENAULT", "CITROEN", "NISSAN", "MAZDA", "HONDA", "HYUNDAI", "KIA", "MITSUBISHI", "SUBARU", "SUZUKI", "LEXUS",
  "MINI", "FIAT", "DACIA", "LAND ROVER", "JAGUAR", "JEEP", "PORSCHE", "TESLA", "CUPRA", "ALFA ROMEO", "CHRYSLER", "DODGE",
  "CHEVROLET", "SMART", "SAAB", "INFINITI", "IVECO", "POLESTAR", "BRENDERUP",
].map(compactName);

/** Piesardzība pret CSDD: pauze starp pieprasījumiem, griesti vienai palaišanai, neviena paralēla pieprasījuma. */
export const PAUSE_MIN_MS = 1_500;
export const PAUSE_MAX_MS = 2_500;
export const DEFAULT_MAX_REQUESTS = 150;
export const HARD_MAX_REQUESTS = 400;
const MAX_EMPTY_IN_ROW = 5;
/** Viena pieprasījuma ilgums CSDD (žurnāls 22.12: ~0,3 s) ar rezervi - tikai laika aplēsei. */
const REQUEST_MS = 600;

/**
 * @typedef {{ id: string, name: string }} Opt
 * @typedef {{ version: 1, lists: { makes: Opt[], offices: Opt[], places: Opt[], representatives: Opt[] } | null, readAt: string, models: Record<string, Opt[]>, nodes: Record<string, { id: string, parentId: string, name: string, sel: boolean }>, groups: Record<string, { id: string, parentId: string }>, childrenRead: Record<string, boolean>, requests: number, logins: number }} CatalogState
 * @returns {CatalogState}
 */
export function emptyCatalogState() {
  return { version: 1, lists: null, readAt: "", models: {}, nodes: {}, groups: {}, childrenRead: {}, requests: 0, logins: 0 };
}

export function estimateMs(requests) {
  return requests * ((PAUSE_MIN_MS + PAUSE_MAX_MS) / 2 + REQUEST_MS);
}

const decode = (s) => String(s).replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, "&").trim();

/**
 * Sākums no jau nolasītā (zinasana/csdd-ttr-saraksti.json, 22.12: [id, nosaukums] pāri): markas, 19 marku modeļi, nodaļas un koka
 * augša. Atliek pārējo marku modeļi, vietas un pārstāvji (no formas) un koks. Tukuma novadu lasa vēlreiz (tur nav, kas izvēlams).
 */
export function seedCatalogState(json) {
  const opts = (list) => (list || []).map(([id, name]) => ({ id: String(id), name: decode(name) }));
  const makes = opts(json.markas);
  const state = emptyCatalogState();
  state.lists = { makes, offices: opts(json.csdd_nodalas), places: [], representatives: [] };
  state.readAt = new Date(`${json.nolasits}T00:00:00.000Z`).toISOString();
  for (const [key, list] of Object.entries(json.modeli || {})) {
    const hit = makes.filter((m) => compactName(m.name) === key);
    if (hit.length === 1) state.models[hit[0].id] = opts(list);
  }
  for (const n of opts(json.adresu_koks_augseja)) state.nodes[n.id] = { ...n, parentId: "", sel: true };
  return state;
}

/** Aplēse bez pieprasījumiem. Ielu daļa ir tuvināta: burtu grupas pilsētā ~25 (kokā var būt arī bez tām). */
export function estimatePlan(plan, state = emptyCatalogState()) {
  const makes = state.lists ? pendingMakes(state, plan).length : plan.makes === "all" ? null : plan.makes === "none" ? 0 : COMMON_MAKES.length;
  const regions = Object.values(state.nodes).filter((n) => !n.parentId && /NOVADS$/.test(compactName(n.name)) && !state.childrenRead[n.id]).length;
  const parts = { form: 1, makes, places: plan.places ? regions || 35 : 0, streets: plan.streets.length * 26 };
  const total = makes == null ? null : parts.form + makes + parts.places + parts.streets;
  return { ...parts, total, minutes: total == null ? null : Math.ceil(estimateMs(total) / 60_000) };
}

function pendingMakes(state, plan) {
  const all = state.lists.makes.filter((m) => !(m.id in state.models));
  const rank = (m) => COMMON_MAKES.indexOf(compactName(m.name));
  const common = all.filter((m) => rank(m) >= 0).sort((a, b) => rank(a) - rank(b));
  return plan.makes === "all" ? [...common, ...all.filter((m) => rank(m) < 0)] : common;
}

/** Nākamais koka mezgls: novadi (pilsētas un pagasti), tad plāna pilsētu ielas ar burtu grupām. */
function nextTreeNode(state, plan) {
  const nodes = Object.values(state.nodes);
  const top = nodes.filter((n) => !n.parentId);
  const streets = plan.streets.map(compactName);
  const wantChildren = (n) => {
    const isRegion = /NOVADS$/.test(compactName(n.name)) || (top.length === 1 && n === top[0]);
    return (plan.places && isRegion) || streets.includes(compactName(n.name));
  };
  for (const n of nodes) if (wantChildren(n) && !state.childrenRead[n.id]) return { id: n.id, parentId: n.id };
  for (const g of Object.values(state.groups)) {
    const parent = state.nodes[g.parentId];
    if (parent && wantChildren(parent) && !state.childrenRead[g.id]) return { id: g.id, parentId: g.parentId };
  }
  return null;
}

function addNodes(state, list, parentId) {
  for (const x of list) {
    const id = String(x.id);
    if (isTreeGroup(x)) state.groups[id] = { id, parentId };
    else state.nodes[id] = { id, parentId, name: String(x.t).trim(), sel: x.sel === true };
  }
}

/**
 * Lasa secīgi pa vienam, pēc katra pieprasījuma saglabā. Jebkura kļūda vai negaidīta lapa -> apstājas (atkārtojumu nav).
 * Nākamā palaišana turpina no tā, kas vēl nav nolasīts.
 * @param {{ reader: any, state: ReturnType<typeof emptyCatalogState>, plan: { makes: "none" | "common" | "all", places: boolean, streets: string[] }, save: (s: object) => void, sleep: (ms: number) => Promise<void>, shouldStop?: () => Promise<string> | string, maxRequests?: number, random?: () => number, now?: () => number, log?: Function }} o
 * @returns {Promise<{ done: boolean, requests: number, stopped: string }>}
 */
export async function runCatalogRead({ reader, state, plan, save, sleep, shouldStop = () => "", maxRequests = DEFAULT_MAX_REQUESTS, random = Math.random, now = () => Date.now(), log = () => {} }) {
  const limit = Math.min(maxRequests, HARD_MAX_REQUESTS);
  let requests = 0;
  let empty = 0;
  let formOpen = false;
  const result = (done, stopped = "") => ({ done, requests, stopped });

  const nextTask = () => {
    if (!state.lists?.representatives?.length && !formOpen) return { kind: "form" };
    const make = plan.makes === "none" ? null : pendingMakes(state, plan)[0];
    // Modeļus CSDD dod tikai atvērtai formai, tāpēc jaunā palaišanā to atver vēlreiz.
    if (make) return formOpen ? { kind: "models", make } : { kind: "form" };
    const node = nextTreeNode(state, plan);
    return node ? { kind: "tree", node } : null;
  };

  for (;;) {
    const task = nextTask();
    if (!task) return result(true);
    if (requests >= limit) return result(false, `sasniegts limits ${limit}`);
    const why = await shouldStop();
    if (why) return result(false, why);
    if (requests > 0) await sleep(PAUSE_MIN_MS + Math.floor(random() * (PAUSE_MAX_MS - PAUSE_MIN_MS)));
    requests += 1;
    state.requests += 1;
    try {
      let count;
      if (task.kind === "form") {
        const { tree, ...lists } = await reader.readFormLists();
        if (!lists.makes?.length) throw new Error("negaidīta lapa: tukšs marku saraksts");
        state.lists = lists;
        state.readAt = new Date(now()).toISOString();
        addNodes(state, tree || [], "");
        formOpen = true;
        count = lists.makes.length;
      } else if (task.kind === "models") {
        const models = await reader.readMakeModels(task.make.id);
        state.models[task.make.id] = models;
        count = models.length;
      } else {
        const nodes = await reader.readTreeNode(task.node.id);
        addNodes(state, nodes, task.node.parentId);
        state.childrenRead[task.node.id] = true;
        count = nodes.length;
      }
      save(state);
      log("catalog_read", { n: requests, kind: task.kind, name: task.make?.name || state.nodes[task.node?.parentId]?.name || "", count });
      empty = count ? 0 : empty + 1;
      if (empty >= MAX_EMPTY_IN_ROW) return result(false, `${MAX_EMPTY_IN_ROW} tukšas atbildes pēc kārtas`);
    } catch (err) {
      save(state);
      return result(false, (err instanceof Error ? err.message : String(err)).slice(0, 200));
    }
  }
}

/** Nolasītais -> portāla katalogs (POST /api/iriss/aivars/csdd-catalog). */
export function buildCatalog(state) {
  if (!state.lists) throw new Error("katalogs nav nolasīts");
  const { makes, offices, places, representatives } = state.lists;
  return { version: 1, readAt: state.readAt, makes, models: state.models, offices, places, representatives, addresses: Object.values(state.nodes) };
}
