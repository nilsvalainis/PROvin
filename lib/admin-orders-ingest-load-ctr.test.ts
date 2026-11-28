import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({
  jobs: new Map<string, { sessionId: string; vin: string; status: string; attempts: number; createdAt: string; updatedAt: string }>(),
  raw: new Map<string, string>(),
  drafts: new Map<string, unknown>(),
  rawReads: [] as string[],
  draftReads: [] as string[],
}));

vi.mock("@/lib/dealer-data-job-store", () => ({
  readDealerDataJobs: async (ids: readonly string[]) => new Map(ids.filter((id) => store.jobs.has(id)).map((id) => [id, store.jobs.get(id)])),
}));
vi.mock("@/lib/order-client-marks-store", () => ({ readOrderClientMarks: async () => null }));
vi.mock("@/lib/carvertical-auto-store", () => ({
  readVendorAutoRaw: async (rel: string) => {
    store.rawReads.push(rel);
    const v = store.raw.get(rel);
    return v ? new TextEncoder().encode(v) : null;
  },
  writeVendorAutoRaw: async () => ({ ok: true }),
}));
vi.mock("@/lib/admin-order-draft-store", () => ({
  isSafeOrderDraftSessionId: (id: string) => /^[a-zA-Z0-9_]+$/.test(id),
  readOrderDraft: async (id: string) => {
    store.draftReads.push(id);
    return store.drafts.get(id) ?? null;
  },
}));

import { loadAdminOrderIngests } from "@/lib/admin-orders-ingest-load";

const NOW = Date.parse("2026-11-28T12:00:00Z");
const created = Math.floor(NOW / 1000) - 4 * 3600;

function job(id: string, status: string, vin = "WVWZZZ1KZPW000663") {
  store.jobs.set(id, { sessionId: id, vin, status, attempts: 1, createdAt: "2026-11-28T08:00:00Z", updatedAt: "2026-11-28T08:05:00Z" });
}
function draft(id: string, makeModel: string, year: string, make = makeModel.split(" ")[0]) {
  store.drafts.set(id, {
    orderEdits: {},
    workspace: { sourceBlocks: { csdd: { makeModel, registry: { data: { make, year } } } } },
  });
}
const row = (id: string, makeModel: string | null, vin = "WVWZZZ1KZPW000663") => ({
  id,
  created,
  checkoutLine: "dealer",
  amountTotal: 1749,
  vin,
  makeModel,
});

describe("loadAdminOrderIngests - «Jāpasūta CheckThisReg» sarakstā", () => {
  beforeEach(() => {
    store.jobs.clear();
    store.raw.clear();
    store.drafts.clear();
    store.rawReads.length = 0;
    store.draftReads.length = 0;
  });

  it("skaita tikai «datu nav» + marka/gads + nav PDF + nav atzīmes", async () => {
    job("golf", "no_data");
    draft("golf", "VOLKSWAGEN GOLF", "2019");
    job("troc", "no_data");
    draft("troc", "VOLKSWAGEN T-ROC", "2020");
    job("old", "no_data"); // VW pirms 2017 - nav
    draft("old", "VOLKSWAGEN PASSAT", "2012");
    job("done", "done");
    draft("done", "VOLKSWAGEN POLO", "2021");
    job("volvo", "no_data", "YV1CM985000000409");
    job("pdf", "no_data");
    draft("pdf", "VOLKSWAGEN TIGUAN", "2021");
    store.raw.set("ctr_inbox/orders/pdf.json", JSON.stringify({ status: "data", at: "2026-11-28T09:00:00Z" }));
    job("hid", "no_data");
    draft("hid", "VOLKSWAGEN ARTEON", "2021");
    store.raw.set("ctr_inbox/tasks/hid.json", JSON.stringify({ state: "dismissed", at: "2026-11-28T09:00:00Z" }));
    job("ord", "no_data");
    draft("ord", "VOLKSWAGEN TOUAREG", "2021");
    store.raw.set("ctr_inbox/tasks/ord.json", JSON.stringify({ state: "ordered", at: "2026-11-28T09:00:00Z" }));

    const rows = [
      row("golf", "VOLKSWAGEN GOLF"),
      row("troc", "VOLKSWAGEN T-ROC"),
      row("old", "VOLKSWAGEN PASSAT"),
      row("done", "VOLKSWAGEN POLO"),
      row("volvo", "VOLVO XC90", "YV1CM985000000409"),
      row("pdf", "VOLKSWAGEN TIGUAN"),
      row("hid", "VOLKSWAGEN ARTEON"),
      row("ord", "VOLKSWAGEN TOUAREG"),
    ];
    const info = await loadAdminOrderIngests(rows, new Map(), NOW);
    const todo = rows.filter((r) => info.get(r.id)?.ctrTodo).map((r) => [r.id, info.get(r.id)?.ctrTodo?.car]);
    expect(todo).toEqual([
      ["golf", "Volkswagen Golf"],
      ["troc", "Volkswagen T-Roc"],
    ]);
    // Melnrakstu nelasa auto, kas nav sarakstā vai kur ielase nav «datu nav».
    expect(store.draftReads).not.toContain("volvo");
    expect(store.draftReads).not.toContain("done");
    expect(store.rawReads.some((p) => p.includes("/volvo") || p.includes("/done"))).toBe(false);
  });
});
