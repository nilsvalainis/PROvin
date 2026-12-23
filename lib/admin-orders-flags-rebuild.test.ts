import { beforeEach, describe, expect, it, vi } from "vitest";

import type { OrderFlagsIndexDoc } from "@/lib/admin-orders-flags-index-core";
import { createMemoryBlob } from "@/lib/testing/memory-blob";

const mem = createMemoryBlob();
vi.mock("@vercel/blob", () => mem.api);
vi.mock("@/lib/admin-order-draft-store", () => ({
  getOrderDraftBlobConfig: () => ({ token: "t", prefix: "o/" }),
  getOrderDraftStorageDir: () => null,
  isSafeOrderDraftSessionId: () => true,
}));

const { getOrderFlags } = await import("@/lib/admin-orders-flags");

const INDEX = "o/orders_flags_index/v1.json";
const IDS = Array.from({ length: 30 }, (_, i) => `cs_${i}`);
const settle = () => new Promise((r) => setTimeout(r, 60));
const sourceGets = () => mem.take().filter((o) => o.op === "get" && o.key !== INDEX).length;

/** Padara indeksu vecāku par 10 min, lai nākamais pieprasījums sāk pārbūvi. */
function expireIndex() {
  mem.set(INDEX, { ...(mem.read(INDEX) as OrderFlagsIndexDoc), builtAt: "2020-01-01T00:00:00Z" });
}

describe("karodziņu indeksa pārbūve", () => {
  beforeEach(async () => {
    vi.stubEnv("VERCEL", "1");
    mem.reset();
    for (const id of IDS.slice(0, 25)) mem.set(`o/audit_complete/${id}.json`, { complete: true, at: "2026-12-01T00:00:00Z" });
    await getOrderFlags(IDS);
    await settle();
    mem.take();
  });

  it("nemainītiem pasūtījumiem avota failus vairs nelasa (3 list, 0 GET)", async () => {
    expireIndex();
    mem.take();
    const { complete } = await getOrderFlags(IDS);
    await settle();
    const ops = mem.take();
    expect(ops.filter((o) => o.op === "list")).toHaveLength(3);
    expect(ops.filter((o) => o.op === "get" && o.key !== INDEX)).toHaveLength(0);
    expect(complete.get("cs_0")).toBe(true);
    expect(complete.get("cs_29")).toBe(false);
  });

  it("izmaiņu, kas indeksā nenonāca, pārbūve atrod un nolasa tikai to vienu pasūtījumu", async () => {
    mem.set("o/audit_complete/cs_29.json", { complete: true, at: "2026-12-02T00:00:00Z" });
    expireIndex();
    mem.take();
    await getOrderFlags(IDS);
    await settle();
    expect(sourceGets()).toBe(3);
    expect((await getOrderFlags(IDS)).complete.get("cs_29")).toBe(true);
  });

  it("avota lasīšanas kļūda netiek iesaldēta: nākamā pārbūve lasa vēlreiz", async () => {
    mem.set("o/audit_result_color/cs_1.json", { color: "red" });
    mem.fail.get.add("o/audit_result_color/cs_1.json");
    expireIndex();
    await getOrderFlags(IDS);
    await settle();
    mem.fail.get.clear();
    expireIndex();
    await getOrderFlags(IDS);
    await settle();
    expect((await getOrderFlags(IDS)).color.get("cs_1")).toBe("red");
  });

  it("ja `list` neizdodas, pārbūvē visu no avota", async () => {
    mem.fail.list = true;
    expireIndex();
    mem.take();
    await getOrderFlags(IDS);
    await settle();
    expect(sourceGets()).toBe(IDS.length * 3);
  });
});
