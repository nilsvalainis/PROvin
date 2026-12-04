import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import fs from "fs/promises";
import os from "os";
import path from "path";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/iriss-logistics-transport-invoice-pdf", () => ({
  parseTransportInvoicePdf: vi.fn(async () => ({ ok: true, amountEur: 240, confidence: "label" as const })),
}));

describe("ensurePickupDateFix (via listLogisticsOrders)", () => {
  const prevVercel = process.env.VERCEL;
  const prevBlob = process.env.BLOB_READ_WRITE_TOKEN;
  const prevDir = process.env.ADMIN_IRISS_LOGISTICS_DIR;
  let tmpDir = "";

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "provin-iriss-logistics-store-"));
    delete process.env.VERCEL;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    process.env.ADMIN_IRISS_LOGISTICS_DIR = tmpDir;
    vi.resetModules();
  });

  afterEach(async () => {
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
    if (prevBlob === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
    else process.env.BLOB_READ_WRITE_TOKEN = prevBlob;
    if (prevDir === undefined) delete process.env.ADMIN_IRISS_LOGISTICS_DIR;
    else process.env.ADMIN_IRISS_LOGISTICS_DIR = prevDir;
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    vi.resetModules();
  });

  async function seedOrders(items: Record<string, unknown>[]) {
    await fs.writeFile(path.join(tmpDir, "seed-meta.json"), JSON.stringify({ seeded: true }));
    await fs.writeFile(path.join(tmpDir, "orders.json"), JSON.stringify({ version: 1, items }));
  }

  // Izdomāti VIN - reālie pirkumu VIN publiskajā repo netiek glabāti (tikai sha256 prefikss).
  const FAKE_A = "WVWZZZ0ZZ00000001";
  const FAKE_B = "WVWZZZ0ZZ00000002";
  const FAKE_C = "WVWZZZ0ZZ00000003";

  async function loadWithFakeList() {
    const mod = await import("@/lib/iriss-logistics-store");
    mod.setKnownBadPickupDatesForTests([
      { vinSha256: mod.vinSha256Prefix(FAKE_A), wrongDate: "2026-10-17" },
      { vinSha256: mod.vinSha256Prefix(FAKE_B), wrongDate: "2026-10-17" },
    ]);
    return mod;
  }

  it("real list holds only sha256 prefixes, no plain VIN", async () => {
    const src = await fs.readFile(path.join(process.cwd(), "lib/iriss-logistics-store.ts"), "utf8");
    const block = src.slice(src.indexOf("const KNOWN_BAD_PICKUP_DATES"), src.indexOf("export function vinSha256Prefix"));
    expect(block).not.toMatch(/\b[A-HJ-NPR-Z0-9]{17}\b/);
    expect(block.match(/vinSha256: "[0-9a-f]{16}"/g)?.length).toBe(6);
  });

  it("clears pickupDate only for the known-bad VIN+date pairs, leaves everything else untouched", async () => {
    await seedOrders([
      { id: "lo-1", vin: FAKE_A, pickupDate: "2026-10-17" },
      { id: "lo-2", vin: FAKE_B, pickupDate: "2026-10-17" },
      { id: "lo-3", vin: FAKE_C, pickupDate: "2026-10-21" },
      { id: "lo-4", vin: `${FAKE_A}-OTHER`, pickupDate: "2026-10-17" },
    ]);

    const mod = await loadWithFakeList();
    const orders = await mod.listLogisticsOrders();
    const byId = new Map(orders.map((o) => [o.id, o]));

    expect(byId.get("lo-1")?.pickupDate).toBe("");
    expect(byId.get("lo-2")?.pickupDate).toBe("");
    expect(byId.get("lo-3")?.pickupDate).toBe("2026-10-21");
    expect(byId.get("lo-4")?.pickupDate).toBe("2026-10-17");
  });

  it("is idempotent and does not reapply or re-touch data once the fix has run", async () => {
    await seedOrders([{ id: "lo-1", vin: FAKE_A, pickupDate: "2026-10-17" }]);

    const mod = await loadWithFakeList();
    await mod.listLogisticsOrders();

    const metaPath = path.join(tmpDir, "pickup-date-fix-v1.json");
    const metaRaw = JSON.parse(await fs.readFile(metaPath, "utf8"));
    expect(metaRaw.done).toBe(true);
    expect(metaRaw.changed).toBe(1);

    // manuāli atjauno vērtību - otrā izsaukumā labojums vairs nav jāpiemēro (vienreizējs)
    const ordersPath = path.join(tmpDir, "orders.json");
    const raw = JSON.parse(await fs.readFile(ordersPath, "utf8"));
    raw.items[0].pickupDate = "2026-10-17";
    await fs.writeFile(ordersPath, JSON.stringify(raw));

    const orders = await mod.listLogisticsOrders();
    expect(orders[0].pickupDate).toBe("2026-10-17");
  });
});

describe("applyTransportInvoiceAutofill", () => {
  const prevVercel = process.env.VERCEL;
  const prevBlob = process.env.BLOB_READ_WRITE_TOKEN;
  const prevDir = process.env.ADMIN_IRISS_LOGISTICS_DIR;
  let tmpDir = "";

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "provin-iriss-logistics-transport-"));
    delete process.env.VERCEL;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    process.env.ADMIN_IRISS_LOGISTICS_DIR = tmpDir;
    vi.resetModules();
  });

  afterEach(async () => {
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
    if (prevBlob === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
    else process.env.BLOB_READ_WRITE_TOKEN = prevBlob;
    if (prevDir === undefined) delete process.env.ADMIN_IRISS_LOGISTICS_DIR;
    else process.env.ADMIN_IRISS_LOGISTICS_DIR = prevDir;
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    vi.resetModules();
  });

  async function seedOrder(extra: Record<string, unknown>) {
    await fs.writeFile(path.join(tmpDir, "seed-meta.json"), JSON.stringify({ seeded: true }));
    await fs.writeFile(
      path.join(tmpDir, "orders.json"),
      JSON.stringify({ version: 1, items: [{ id: "lo-1", vin: "WVWZZZ0ZZ00000004", ...extra }] }),
    );
  }

  it("fills an empty Pašizmaksas transports field from the parsed PDF amount", async () => {
    await seedOrder({ transportCostEur: null, transportCostAuto: false });
    const mod = await import("@/lib/iriss-logistics-store");
    const order = await mod.applyTransportInvoiceAutofill("lo-1", Buffer.from("pdf"), "transport-invoice.pdf");
    expect(order?.transportCostEur).toBe(240);
    expect(order?.transportCostAuto).toBe(true);
  });

  it("never overwrites a value the user entered by hand", async () => {
    await seedOrder({ transportCostEur: 999, transportCostAuto: false });
    const mod = await import("@/lib/iriss-logistics-store");
    const order = await mod.applyTransportInvoiceAutofill("lo-1", Buffer.from("pdf"), "transport-invoice.pdf");
    expect(order).toBeNull();
    const after = await mod.getLogisticsOrder("lo-1");
    expect(after?.transportCostEur).toBe(999);
  });

  it("lets a newer PDF refresh a previously auto-filled value", async () => {
    await seedOrder({ transportCostEur: 100, transportCostAuto: true });
    const mod = await import("@/lib/iriss-logistics-store");
    const order = await mod.applyTransportInvoiceAutofill("lo-1", Buffer.from("pdf"), "transport-invoice.pdf");
    expect(order?.transportCostEur).toBe(240);
    expect(order?.transportCostAuto).toBe(true);
  });
});

describe("ensureSeeded without the seed file (removed from repo 04.12)", () => {
  const prevVercel = process.env.VERCEL;
  const prevBlob = process.env.BLOB_READ_WRITE_TOKEN;
  const prevDir = process.env.ADMIN_IRISS_LOGISTICS_DIR;
  const prevSeed = process.env.IRISS_LOGISTICS_SEED_FILE;
  let tmpDir = "";

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "provin-iriss-logistics-seed-"));
    delete process.env.VERCEL;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    process.env.ADMIN_IRISS_LOGISTICS_DIR = tmpDir;
    vi.resetModules();
  });

  afterEach(async () => {
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
    if (prevBlob === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
    else process.env.BLOB_READ_WRITE_TOKEN = prevBlob;
    if (prevDir === undefined) delete process.env.ADMIN_IRISS_LOGISTICS_DIR;
    else process.env.ADMIN_IRISS_LOGISTICS_DIR = prevDir;
    if (prevSeed === undefined) delete process.env.IRISS_LOGISTICS_SEED_FILE;
    else process.env.IRISS_LOGISTICS_SEED_FILE = prevSeed;
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    vi.resetModules();
  });

  it("missing seed file: empty store stays empty, no crash, meta marks skipped", async () => {
    process.env.IRISS_LOGISTICS_SEED_FILE = path.join(tmpDir, "nav-tada-faila.json");
    const mod = await import("@/lib/iriss-logistics-store");
    expect(mod.loadPunktiJson()).toEqual({});
    expect(await mod.listLogisticsPoints()).toEqual([]);
    expect(await mod.listLogisticsOrders()).toEqual([]);
    const meta = JSON.parse(await fs.readFile(path.join(tmpDir, "seed-meta.json"), "utf8"));
    expect(meta).toMatchObject({ seeded: true, skipped: true, reason: "no_seed_file" });
  });

  it("missing seed file never overwrites existing orders", async () => {
    process.env.IRISS_LOGISTICS_SEED_FILE = path.join(tmpDir, "nav-tada-faila.json");
    await fs.writeFile(
      path.join(tmpDir, "orders.json"),
      JSON.stringify({ version: 1, items: [{ id: "lo-keep", vin: "WVWZZZ0ZZ00000031", pickupDate: "" }] }),
    );
    const mod = await import("@/lib/iriss-logistics-store");
    const orders = await mod.listLogisticsOrders();
    expect(orders.map((o) => o.id)).toEqual(["lo-keep"]);
  });

  it("already seeded prod store (seed-meta seeded:true) is not touched", async () => {
    await fs.writeFile(path.join(tmpDir, "seed-meta.json"), JSON.stringify({ seeded: true }));
    await fs.writeFile(
      path.join(tmpDir, "points.json"),
      JSON.stringify({ version: 1, items: [{ id: "p-keep", auction: "Autobid", name: "Testa punkts" }] }),
    );
    const mod = await import("@/lib/iriss-logistics-store");
    const points = await mod.listLogisticsPoints();
    expect(points.map((p) => p.id)).toEqual(["p-keep"]);
  });

  it("seeds from a fake fixture via IRISS_LOGISTICS_SEED_FILE", async () => {
    process.env.IRISS_LOGISTICS_SEED_FILE = path.join(process.cwd(), "lib/__fixtures__/iriss-logistics/punkti-izdomati.json");
    const mod = await import("@/lib/iriss-logistics-store");
    const points = await mod.listLogisticsPoints();
    expect(points.length).toBeGreaterThanOrEqual(8);
    const orders = await mod.listLogisticsOrders();
    expect(orders.length).toBeGreaterThan(0);
  });
});
