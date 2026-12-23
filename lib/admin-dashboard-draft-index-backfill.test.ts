import { beforeEach, describe, expect, it, vi } from "vitest";

import { createMemoryBlob } from "@/lib/testing/memory-blob";

const mem = createMemoryBlob();
vi.mock("@vercel/blob", () => mem.api);
vi.mock("@/lib/admin-order-draft-store", () => ({
  getOrderDraftBlobConfig: () => ({ token: "t", prefix: "o/" }),
  getOrderDraftStorageDir: () => null,
}));

const IDS = ["cs_a", "cs_b", "cs_c"];
const entry = { customerName: "K", makeModel: "BMW 320D", vin: "WBA00000000000001", notes: null, vinScan: null };
const draftReads = (ops: { op: string; key: string }[]) => ops.filter((o) => o.op === "get" && /^o\/cs_/.test(o.key)).map((o) => o.key);

/** Jauna Vercel instance: tukša atmiņa, tā pati krātuve. */
async function freshInstance() {
  vi.resetModules();
  return import("@/lib/admin-dashboard-draft-index");
}
const settle = () => new Promise((r) => setTimeout(r, 30));

describe("dashboard indeksa papildināšana no melnrakstiem", () => {
  beforeEach(() => {
    mem.reset();
    mem.set("o/admin-dashboard-draft-index.json", {
      version: 1,
      updatedAt: "2026-12-01T00:00:00Z",
      entries: Object.fromEntries(IDS.map((id) => [id, entry])),
    });
    mem.set("o/cs_a.json", { orderEdits: {} });
    mem.set("o/cs_b.json", { orderEdits: {} });
    // cs_c melnraksta nav.
  });

  it("nemainītus melnrakstus nākamā instance vairs nelasa; neesošu nelasa nekad", async () => {
    await (await freshInstance()).readDashboardDraftSummaries(IDS);
    await settle();
    expect(draftReads(mem.take()).sort()).toEqual(["o/cs_a.json", "o/cs_b.json"]);

    const rows = await (await freshInstance()).readDashboardDraftSummaries(IDS);
    await settle();
    expect(draftReads(mem.take())).toEqual([]);
    expect(rows.get("cs_a")?.makeModel).toBe("BMW 320D");
  });

  it("melnraksts mainījies (indeksa raksts pazuda) - jauno piezīmi parāda uzreiz", async () => {
    await (await freshInstance()).readDashboardDraftSummaries(IDS);
    await settle();
    mem.take();
    mem.set("o/cs_b.json", { orderEdits: { notes: "Zvanīt pēc 17" } });

    const rows = await (await freshInstance()).readDashboardDraftSummaries(IDS);
    await settle();
    expect(rows.get("cs_b")?.notes).toBe("Zvanīt pēc 17");
    expect(draftReads(mem.take())).toEqual(["o/cs_b.json"]);
  });

  it("indekss pazaudē lauku pēc pārbaudes - atzīme vairs neder, lauku atjauno no melnraksta", async () => {
    mem.set("o/cs_a.json", { orderEdits: { vin: "WBA00000000000001" } });
    await (await freshInstance()).readDashboardDraftSummaries(["cs_a"]);
    await settle();
    mem.set("o/admin-dashboard-draft-index.json", { version: 1, updatedAt: "2026-12-02T00:00:00Z", entries: { cs_a: { ...entry, vin: null } } });

    const rows = await (await freshInstance()).readDashboardDraftSummaries(["cs_a"]);
    expect(rows.get("cs_a")?.vin).toBe("WBA00000000000001");
  });

  it("melnraksta lasīšanas kļūda netiek atzīmēta kā «pārbaudīts»", async () => {
    mem.fail.get.add("o/cs_a.json");
    await (await freshInstance()).readDashboardDraftSummaries(["cs_a"]);
    await settle();
    mem.fail.get.clear();
    mem.take();
    await (await freshInstance()).readDashboardDraftSummaries(["cs_a"]);
    expect(draftReads(mem.take())).toEqual(["o/cs_a.json"]);
  });

  it("ja `list` neizdodas, lasa melnrakstus kā agrāk", async () => {
    mem.fail.list = true;
    mem.set("o/cs_a.json", { orderEdits: { notes: "N" } });
    const rows = await (await freshInstance()).readDashboardDraftSummaries(["cs_a"]);
    expect(rows.get("cs_a")?.notes).toBe("N");
  });
});
