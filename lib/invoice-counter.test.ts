import fs from "fs/promises";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({ dir: "" }));
vi.mock("@/lib/admin-order-draft-store", () => ({
  getOrderDraftBlobConfig: () => null,
  getOrderDraftStorageDir: () => state.dir,
}));

import { nextInvoiceSequenceForYear } from "@/lib/invoice-counter";

describe("invoice-counter (CC-001)", () => {
  const year = 2026;
  const filename = "invoice-year-sequence-test.json";

  beforeEach(async () => {
    state.dir = await fs.mkdtemp(path.join(os.tmpdir(), "inv-seq-"));
    vi.stubEnv("VERCEL", "");
  });

  afterEach(async () => {
    await fs.rm(state.dir, { recursive: true, force: true });
    vi.unstubAllEnvs();
  });

  it("paralēli nextInvoiceSequenceForYear dod unikālus numurus viena gada", async () => {
    const [a, b, c] = await Promise.all([
      nextInvoiceSequenceForYear(year, filename),
      nextInvoiceSequenceForYear(year, filename),
      nextInvoiceSequenceForYear(year, filename),
    ]);
    expect(new Set([a, b, c]).size).toBe(3);
    expect(Math.min(a, b, c)).toBe(1);
    expect(Math.max(a, b, c)).toBe(3);
  });
});