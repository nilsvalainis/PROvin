import { beforeEach, describe, expect, it, vi } from "vitest";

import { createMemoryBlob } from "@/lib/testing/memory-blob";

const mem = createMemoryBlob();
vi.mock("@vercel/blob", () => mem.api);

const { listBlobJsonVersions } = await import("@/lib/blob-list-versions");

describe("listBlobJsonVersions", () => {
  beforeEach(() => mem.reset());

  it("izlasa visas lapas, tikai augšējā līmeņa JSON; versija mainās līdz ar saturu", async () => {
    for (let i = 0; i < 1500; i++) mem.set(`d/f${i}.json`, i);
    mem.set("d/f1/photos/a.json", 1);
    mem.set("d/note.txt", 1);
    const before = await listBlobJsonVersions("d/", "t");
    expect(before.size).toBe(1500);
    expect(mem.take()).toHaveLength(2);
    mem.set("d/f7.json", 7);
    const after = await listBlobJsonVersions("d/", "t");
    expect(after.get("f7")).not.toBe(before.get("f7"));
    expect(after.get("f8")).toBe(before.get("f8"));
  });

  it("kļūda tiek mesta, nevis pārvērsta par tukšu mapi", async () => {
    mem.fail.list = true;
    await expect(listBlobJsonVersions("d/", "t")).rejects.toThrow("503");
  });
});
