import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@vercel/blob", () => ({
  get: vi.fn(async () => {
    throw new Error("blob disabled in test");
  }),
  put: vi.fn(async () => {
    throw new Error("blob disabled in test");
  }),
  del: vi.fn(async () => undefined),
  list: vi.fn(async () => ({ blobs: [] })),
}));

const recordAdminChangeHistory = vi.fn(async () => undefined);
vi.mock("@/lib/admin-change-history-store", () => ({ recordAdminChangeHistory }));

const ORDER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("IRISS pasūtījuma miskaste un change-history", () => {
  const dirs: string[] = [];

  afterEach(() => {
    recordAdminChangeHistory.mockClear();
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
    dirs.length = 0;
    vi.unstubAllEnvs();
  });

  async function loadStore(dir: string) {
    vi.stubEnv("ADMIN_IRISS_PASUTIJUMI_DIR", dir);
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.resetModules();
    return import("@/lib/iriss-pasutijumi-store");
  }

  it("dzēšot un atjaunojot, ieraksta operatoru un restore action", async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "iriss-trash-hist-"));
    dirs.push(dir);
    writeFileSync(
      path.join(dir, `${ORDER_ID}.json`),
      JSON.stringify({
        id: ORDER_ID,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        workspaceRevision: 1,
        clientFirstName: "A",
        clientLastName: "B",
        phone: "+37120000001",
        brandModel: "Test",
        listStatus: "active",
      }),
      "utf8",
    );

    const store = await loadStore(dir);
    const del = await store.deleteIrissPasutijums(ORDER_ID, { historyBy: "Operators X" });
    expect(del.ok).toBe(true);
    expect(recordAdminChangeHistory).toHaveBeenCalledTimes(1);
    expect(recordAdminChangeHistory).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "iriss-order",
        recordId: ORDER_ID,
        by: "Operators X",
        action: "save",
        after: expect.objectContaining({
          deletedAt: expect.stringMatching(/\d{4}-\d{2}-\d{2}/),
        }),
      }),
    );

    recordAdminChangeHistory.mockClear();
    const back = await store.restoreIrissPasutijums(ORDER_ID, { historyBy: "Operators Y" });
    expect(back.ok).toBe(true);
    expect(recordAdminChangeHistory).toHaveBeenCalledTimes(1);
    expect(recordAdminChangeHistory).toHaveBeenCalledWith(
      expect.objectContaining({
        by: "Operators Y",
        action: "restore",
        after: expect.objectContaining({ deletedAt: "" }),
      }),
    );
  });
});