import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const blobGet = vi.fn();
const blobPut = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@vercel/blob", () => ({
  get: (...a: unknown[]) => blobGet(...a),
  put: (...a: unknown[]) => blobPut(...a),
  del: vi.fn(),
  list: vi.fn(async () => ({ blobs: [], hasMore: false })),
}));

import { BlobReadFailedError } from "@/lib/blob-read";
import { createFsBlobB2bDemoRepository } from "@/lib/b2b-demo-store";
import { bootstrapFirstB2bDemoTenant } from "@/lib/b2b-demo-seed";

describe("b2b demo krātuve: Blob lasīšanas kļūda nav tukša krātuve", () => {
  let dir = "";
  beforeEach(() => {
    // Rezerves failu krātuve tikai pagaidu mapē, nekad repo.
    dir = mkdtempSync(path.join(tmpdir(), "b2b-demo-read-"));
    vi.spyOn(process, "cwd").mockReturnValue(dir);
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "test-token-not-real");
    blobGet.mockReset();
    blobPut.mockReset().mockResolvedValue({});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rmSync(dir, { recursive: true, force: true });
  });

  it("Blob 500 indeksa lasīšanā tiek mests, nevis atgriezts tukšs indekss", async () => {
    blobGet.mockResolvedValue({ statusCode: 500, stream: null });
    await expect(createFsBlobB2bDemoRepository().readIndex()).rejects.toBeInstanceOf(BlobReadFailedError);
  });

  it("tīkla kļūda indeksa lasīšanā tiek mesta", async () => {
    blobGet.mockRejectedValue(new Error("fetch failed"));
    await expect(createFsBlobB2bDemoRepository().readIndex()).rejects.toBeInstanceOf(BlobReadFailedError);
  });

  it("pirmā dīlera izveide pie lasīšanas kļūdas neko neieraksta", async () => {
    blobGet.mockResolvedValue({ statusCode: 503, stream: null });
    await expect(
      bootstrapFirstB2bDemoTenant({
        email: "owner@example.lv",
        password: "password123",
        companyName: "Tests",
        ownerName: "Tests",
      }),
    ).rejects.toThrow();
    expect(blobPut).not.toHaveBeenCalled();
  });

  it("objekta nav (404) joprojām nozīmē tukšu indeksu", async () => {
    blobGet.mockResolvedValue({ statusCode: 404, stream: null });
    const idx = await createFsBlobB2bDemoRepository().readIndex();
    expect(Object.keys(idx.tenants ?? {})).toHaveLength(0);
  });
});
