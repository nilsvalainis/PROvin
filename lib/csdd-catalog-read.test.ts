import { describe, expect, it } from "vitest";
import {
  buildCatalog,
  COMMON_MAKES,
  emptyCatalogState,
  estimatePlan,
  HARD_MAX_REQUESTS,
  PAUSE_MAX_MS,
  PAUSE_MIN_MS,
  runCatalogRead,
  seedCatalogState,
} from "@/scripts/iriss-ttr/csdd-catalog-core.mjs";

const MAKES = ["AUDI", "VOLVO", "ŠKODA", "ZIL"].map((name, i) => ({ id: String(i + 1), name }));
type Node = { id: string; sel: boolean; t: string };
const TREE: Record<string, Node[]> = {
  "10": [{ id: "11", sel: true, t: "TUKUMS" }, { id: "12", sel: true, t: "SMĀRDES PAGASTS" }],
  "11": [{ id: "g1", sel: false, t: "R" }, { id: "g2", sel: false, t: "S" }],
  g1: [{ id: "31", sel: true, t: "RĪGAS IELA" }],
  g2: [{ id: "32", sel: true, t: "SMILŠU IELA" }],
};

function setup(over: Record<string, unknown> = {}) {
  const calls: string[] = [];
  const sleeps: number[] = [];
  const saves: string[] = [];
  const reader = {
    readFormLists: async () => {
      calls.push("form");
      return {
        makes: MAKES,
        offices: [{ id: "24", name: "TUKUMS, Vilkājas iela 9A" }],
        places: [{ id: "1", name: "VIETA" }],
        representatives: [{ id: "5", name: "PĀRSTĀVIS" }],
        tree: [{ id: "10", sel: true, t: "TUKUMA NOVADS" }, { id: "20", sel: true, t: "RĪGA" }],
      };
    },
    readMakeModels: async (id: string) => {
      calls.push(`models:${id}`);
      return [{ id: `${id}00`, name: "X" }];
    },
    readTreeNode: async (id: string) => {
      calls.push(`tree:${id}`);
      return TREE[id] ?? [];
    },
    ...over,
  };
  const state = emptyCatalogState();
  const run = (more: object = {}) =>
    runCatalogRead({
      reader,
      state,
      plan: { makes: "common", places: true, streets: ["Tukums"] },
      save: (s: object) => void saves.push(JSON.stringify(s)),
      sleep: async (ms: number) => void sleeps.push(ms),
      ...more,
    });
  return { calls, sleeps, saves, state, run };
}

describe("CSDD kataloga lasīšana (tikai lasa)", () => {
  it("forma vienreiz, mūsu markas pirmās, novadi un izvēlētās pilsētas ielas; burtu grupas adresē nenonāk", async () => {
    const t = setup();
    expect(await t.run()).toEqual({ done: true, requests: 8, stopped: "" });
    expect(t.calls).toEqual(["form", "models:2", "models:1", "models:3", "tree:10", "tree:11", "tree:g1", "tree:g2"]);
    expect(t.sleeps).toHaveLength(7);
    expect(t.sleeps.every((ms) => ms >= PAUSE_MIN_MS && ms <= PAUSE_MAX_MS)).toBe(true);
    const catalog = buildCatalog(t.state);
    expect(catalog.addresses).toContainEqual({ id: "31", parentId: "11", name: "RĪGAS IELA", sel: true });
    expect(catalog.addresses.map((a) => a.name)).not.toContain("R");
    expect(Object.keys(catalog.models)).toEqual(["1", "2", "3"]);
  });

  it("negaidīta lapa -> uzreiz apstājas, nolasītais paliek diskā; nākamreiz turpina no turienes", async () => {
    let broken = true;
    const t = setup();
    const bad = setup({
      readMakeModels: async (id: string) => {
        if (id === "1" && broken) throw new Error("negaidīta lapa pēc modeļu ielādes");
        t.calls.push(`models:${id}`);
        return [{ id: `${id}00`, name: "X" }];
      },
    });
    const res = await bad.run();
    expect(res).toMatchObject({ done: false, requests: 3, stopped: expect.stringContaining("negaidīta lapa") });
    expect(Object.keys(JSON.parse(bad.saves.at(-1)!).models)).toEqual(["2"]);
    broken = false;
    expect((await bad.run()).done).toBe(true);
    // Forma atvērta otrreiz (modeļi vajag atvērtu formu), VOLVO vēlreiz nelasa.
    expect(bad.calls.filter((c) => c === "form")).toHaveLength(2);
    expect(t.calls).toEqual(["models:2", "models:1", "models:3"]);
  });

  it("limits, worker darbs un tukšas atbildes aptur; griestus ar argumentu nevar pārsniegt", async () => {
    const t = setup();
    expect(await t.run({ maxRequests: 2 })).toEqual({ done: false, requests: 2, stopped: "sasniegts limits 2" });
    const busy = setup();
    expect(await busy.run({ shouldStop: () => "worker pilda pavadzīmes darbu" })).toMatchObject({ done: false, requests: 0 });
    expect(busy.calls).toEqual([]);
    const many = Array.from({ length: 900 }, (_, i) => ({ id: String(i + 1), name: `M${i}` }));
    const lists = { makes: many, offices: [], places: [], representatives: [], tree: [] };
    const all = { makes: "all", places: false, streets: [] };
    expect(await setup({ readFormLists: async () => lists }).run({ plan: all, maxRequests: 100_000 })).toMatchObject({ done: false, requests: HARD_MAX_REQUESTS });
    expect(await setup({ readFormLists: async () => lists, readMakeModels: async () => [] }).run({ plan: all })).toMatchObject({ requests: 6, stopped: expect.stringContaining("tukšas") });
    expect(await setup({ readFormLists: async () => ({ ...lists, makes: [] }) }).run()).toMatchObject({ done: false, stopped: expect.stringContaining("tukšs marku saraksts") });
  });

  it("aplēse bez pieprasījumiem; visām markām skaits zināms tikai pēc formas", () => {
    expect(estimatePlan({ makes: "common", places: true, streets: ["TUKUMS", "RĪGA"] })).toMatchObject({ total: COMMON_MAKES.length + 1 + 35 + 52, minutes: 6 });
    expect(estimatePlan({ makes: "all", places: false, streets: [] })).toMatchObject({ total: null, minutes: null });
  });

  it("sāk no jau nolasītajiem sarakstiem: forma vēl vajadzīga pārstāvjiem un modeļiem, nolasītās markas izlaiž", async () => {
    const seed = seedCatalogState({
      nolasits: "2026-12-22",
      markas: [["1", "AUDI"], ["2", "VOLVO"], ["3", "ŠKODA"], ["4", "LYNK&amp;CO"]],
      modeli: { AUDI: [["10", "A4"]], SKODA: [["30", "SUPERB"]] },
      csdd_nodalas: [["0", "VENTSPILS, Ganību iela 154a"]],
      adresu_koks_augseja: [["10", "TUKUMA NOVADS"], ["20", "RĪGA"]],
    });
    expect(estimatePlan({ makes: "common", places: true, streets: [] }, seed)).toMatchObject({ makes: 1, places: 1, total: 3 });
    expect(seed.lists!.makes[3].name).toBe("LYNK&CO");
    const t = setup();
    expect((await t.run({ state: seed })).done).toBe(true);
    expect(t.calls).toEqual(["form", "models:2", "tree:10", "tree:11", "tree:g1", "tree:g2"]);
    expect(buildCatalog(seed).models["1"]).toEqual([{ id: "10", name: "A4" }]);
  });
});
