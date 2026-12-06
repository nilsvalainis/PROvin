import { describe, expect, it, vi } from "vitest";

import { deleteAdminPhotosBatch } from "@/lib/admin-photo-batch-delete";

describe("deleteAdminPhotosBatch (CC-019)", () => {
  it("daļēja kļūda atgriež failedIds un ok=false skaitļus", async () => {
    const deleteOne = vi.fn(async (id: string) => {
      if (id === "bad") throw new Error("blob_fail");
    });
    const out = await deleteAdminPhotosBatch(["a", "bad", "b"], deleteOne);
    expect(out.requested).toBe(3);
    expect(out.deleted).toBe(2);
    expect(out.failedIds).toEqual(["bad"]);
  });
});