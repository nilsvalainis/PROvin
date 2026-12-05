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

import { beginCronRunLock, endCronRunLock } from "@/lib/cron-run-lock";

describe("cron-run-lock (CC-015)", () => {
  beforeEach(async () => {
    state.dir = await fs.mkdtemp(path.join(os.tmpdir(), "cron-lock-"));
    vi.stubEnv("VERCEL", "");
  });

  afterEach(async () => {
    await fs.rm(state.dir, { recursive: true, force: true });
    vi.unstubAllEnvs();
  });

  it("aktīvs lease bloķē otru beginCronRunLock tajā pašā scope", async () => {
    const now = Date.now();
    const first = await beginCronRunLock("test-scope", 60_000, now);
    expect(first.acquired).toBe(true);
    if (!first.acquired) return;

    const second = await beginCronRunLock("test-scope", 60_000, now);
    expect(second.acquired).toBe(false);
    if (second.acquired) return;
    expect(second.reason).toBe("overlap");

    await endCronRunLock(first);
    const third = await beginCronRunLock("test-scope", 60_000, now);
    expect(third.acquired).toBe(true);
  });
});