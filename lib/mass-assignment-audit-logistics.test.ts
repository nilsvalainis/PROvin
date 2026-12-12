import fs from "fs/promises";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseLogisticsOrderPatchBody } from "@/lib/iriss-logistics-order-patch";
import { parseLogisticsPointUpsertInput } from "@/lib/iriss-logistics-point-upsert";

const FAKE_VIN = "ZZ999ZZZZZZ999999";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/iriss-logistics-transport-invoice-pdf", () => ({
  parseTransportInvoicePdf: vi.fn(async () => ({ ok: true, amountEur: 0, confidence: "label" as const })),
}));

describe("iriss-logistics PATCH/POST parseri (mass assignment)", () => {
  it("parseLogisticsOrderPatchBody nesūta priceEur uz store patch", () => {
    const { patch } = parseLogisticsOrderPatchBody({ priceEur: 123, notes: "ok", role: "admin" });
    expect(patch.notes).toBe("ok");
    expect(patch).not.toHaveProperty("priceEur");
    expect(patch).not.toHaveProperty("role");
  });

  it("parseLogisticsPointUpsertInput atmet updatedBy no POST body", () => {
    const { patch } = parseLogisticsPointUpsertInput({ name: "A", updatedBy: "hacker", active: false });
    expect(patch.active).toBe(false);
    expect(patch).not.toHaveProperty("updatedBy");
  });
});

describe("iriss-logistics store - svešas atslēgas netiek uz Order objekta", () => {
  const prevDir = process.env.ADMIN_IRISS_LOGISTICS_DIR;
  let tmpDir = "";

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "provin-mass-assign-logistics-"));
    delete process.env.VERCEL;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    process.env.ADMIN_IRISS_LOGISTICS_DIR = tmpDir;
    vi.resetModules();
  });

  afterEach(async () => {
    if (prevDir === undefined) delete process.env.ADMIN_IRISS_LOGISTICS_DIR;
    else process.env.ADMIN_IRISS_LOGISTICS_DIR = prevDir;
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    vi.resetModules();
  });

  async function seedMeta() {
    await fs.writeFile(path.join(tmpDir, "seed-meta.json"), JSON.stringify({ seeded: true }));
    await fs.writeFile(path.join(tmpDir, "orders.json"), JSON.stringify({ version: 1, items: [] }));
    await fs.writeFile(path.join(tmpDir, "points.json"), JSON.stringify({ version: 1, items: [] }));
  }

  it("upsertLogisticsOrder neuzglabā role / walletBalance kolonnās", async () => {
    await seedMeta();
    const mod = await import("@/lib/iriss-logistics-store");
    const order = await mod.upsertLogisticsOrder({
      title: "ZZ Auto",
      vin: FAKE_VIN,
      priceEur: 1,
      role: "admin",
      walletBalance: 99999,
    } as Parameters<typeof mod.upsertLogisticsOrder>[0]);
    expect(order.priceEur).toBe(1);
    expect(order).not.toHaveProperty("role");
    expect(order).not.toHaveProperty("walletBalance");
  });

  it("upsertLogisticsPoint updatedBy nonāk tikai no patch, ko maršruts kontrolē", async () => {
    await seedMeta();
    const mod = await import("@/lib/iriss-logistics-store");
    const { patch } = parseLogisticsPointUpsertInput({ name: "ZZ Punkts", auction: "cits", role: "admin" });
    const point = await mod.upsertLogisticsPoint({
      ...patch,
      name: "ZZ Punkts",
      auction: "cits",
      updatedBy: "server-actor",
    });
    expect(point.updatedBy).toBe("server-actor");
    expect(point).not.toHaveProperty("role");
  });
});