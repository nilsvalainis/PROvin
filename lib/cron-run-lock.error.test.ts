import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConditionalWriteConflict } from "@/lib/conditional-write";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  mutateImpl: async () => true as boolean,
}));

vi.mock("@/lib/admin-order-draft-store", () => ({
  getOrderDraftBlobConfig: () => ({ token: "tok-test", prefix: "admin-order-drafts/" }),
  getOrderDraftStorageDir: () => null,
}));

vi.mock("@/lib/blob-json-cas", () => ({
  mutateJsonDocument: vi.fn(async () => mocks.mutateImpl()),
}));

import { beginCronRunLock } from "@/lib/cron-run-lock";

describe("beginCronRunLock kļūdu klasifikācija (CC-015 / P1-6)", () => {
  beforeEach(() => {
    mocks.mutateImpl = async () => true;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("ne-konflikta krātuves kļūda atgriež lock_error un ieraksta console.error", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.mutateImpl = async () => {
      throw new Error("blob_503_outage");
    };

    const res = await beginCronRunLock("dealer-data-sweep", 60_000);
    expect(res).toEqual({ acquired: false, reason: "lock_error" });
    expect(errSpy).toHaveBeenCalledTimes(1);
    expect(String(errSpy.mock.calls[0]?.[0])).toContain("[cron-run-lock]");
  });

  it("ConditionalWriteConflict paliek overlap bez kļūdas loga", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.mutateImpl = async () => {
      throw new ConditionalWriteConflict();
    };

    const res = await beginCronRunLock("dealer-data-sweep", 60_000);
    expect(res).toEqual({ acquired: false, reason: "overlap" });
    expect(errSpy).not.toHaveBeenCalled();
  });
});
