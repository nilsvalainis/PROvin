import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addVinObservations, readVinMemoryStrict } from "@/lib/vin-memory-store";

const VIN = "WVWZZZ3CZJE123456";
let dir = "";
beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "vin-preview-"));
  vi.stubEnv("ADMIN_ORDER_DRAFT_DIR", dir);
  vi.stubEnv("VERCEL", "");
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await fs.rm(dir, { recursive: true, force: true });
});

describe("readVinMemoryStrict", () => {
  it("nav faila = nav ierakstu; ir ieraksts = atdod", async () => {
    expect(await readVinMemoryStrict(VIN)).toBeNull();
    await addVinObservations([{ vin: VIN, date: "2024-03-10", source: "autobid", km: 184_000 }]);
    expect((await readVinMemoryStrict(VIN))?.observations).toHaveLength(1);
  });

  it("bojāts fails ir kļūda, nevis «ierakstu nav»", async () => {
    await fs.mkdir(path.join(dir, "vin_memory"), { recursive: true });
    await fs.writeFile(path.join(dir, "vin_memory", "WVW.json"), "{bojāts");
    await expect(readVinMemoryStrict(VIN)).rejects.toThrow();
  });
});
