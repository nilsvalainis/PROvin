import fs from "fs/promises";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const FAKE_VIN = "ZZ999ZZZZZZ999999";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/iriss-logistics-transport-invoice-pdf", () => ({
  parseTransportInvoicePdf: vi.fn(async () => ({ ok: true, amountEur: 0, confidence: "label" as const })),
}));

describe("iriss-logistics store - zinātie mass assignment parādi (FS)", () => {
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

  it("upsertLogisticsOrder saglabā priceEur no plaša patch (zināma problēma)", async () => {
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

  it("upsertLogisticsPoint ņem updatedBy no patch (zināma problēma)", async () => {
    await seedMeta();
    const mod = await import("@/lib/iriss-logistics-store");
    const point = await mod.upsertLogisticsPoint({
      name: "ZZ Punkts",
      auction: "cits",
      updatedBy: "evaazija",
      active: false,
      role: "admin",
    } as Parameters<typeof mod.upsertLogisticsPoint>[0]);
    expect(point.updatedBy).toBe("evaazija");
    expect(point.active).toBe(false);
    expect(point).not.toHaveProperty("role");
  });
});