import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const blobMocks = vi.hoisted(() => ({
  delImpl: (async () => undefined) as (pathname: string) => Promise<void>,
  delCalls: [] as string[],
}));

vi.mock("@vercel/blob", () => ({
  del: vi.fn(async (pathname: string) => {
    blobMocks.delCalls.push(pathname);
    return blobMocks.delImpl(pathname);
  }),
  get: vi.fn(async () => null),
  list: vi.fn(async () => ({ blobs: [], hasMore: false })),
  put: vi.fn(async (pathname: string) => ({ pathname, etag: '"e1"' })),
}));

vi.mock("@/lib/admin-order-draft-store", () => ({
  getOrderDraftBlobConfig: () => ({ token: "tok-test", prefix: "admin-order-drafts/" }),
  getOrderDraftStorageDir: () => null,
  isSafeOrderDraftSessionId: (id: string) => /^[A-Za-z0-9_-]{3,80}$/.test(id),
  readOrderDraft: vi.fn(async () => null),
}));

vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: vi.fn(async () => ({ role: "admin" })),
}));

vi.mock("@/lib/admin-orders", () => ({
  getCheckoutSessionDetail: vi.fn(async () => ({ id: "cs_test_photo", paymentStatus: "paid" })),
}));

vi.mock("@/lib/order-photo-dropbox", () => ({
  stashOrderPhotoOriginal: vi.fn(async () => undefined),
}));

import { deleteAdminPhotosBatch } from "@/lib/admin-photo-batch-delete";
import { deleteAsvPhoto } from "@/lib/admin-asv-photo-store";
import { deleteAutoRecordsPhoto } from "@/lib/admin-auto-records-photo-store";
import { deleteCcVinPhoto } from "@/lib/admin-cc-vin-photo-store";
import { deleteIncidentPhoto } from "@/lib/admin-incident-photo-store";
import { deleteListingAnalysisPhoto } from "@/lib/admin-listing-analysis-photo-store";
import { deleteSourceBlockPhoto } from "@/lib/admin-source-block-photo-store";
import { DELETE as deleteAsvRoute } from "@/app/api/admin/asv-photo/route";
import { DELETE as deleteSourceBlockRoute } from "@/app/api/admin/source-block-photo/route";

const SID = "cs_test_photo";
const HEX_OK = "111111111111111111111111";
const HEX_FAIL = "222222222222222222222222";
const ASV_OK = `asv_ph_${HEX_OK}`;
const ASV_FAIL = `asv_ph_${HEX_FAIL}`;
const SBP_OK = `sbp_ph_${HEX_OK}`;
const SBP_FAIL = `sbp_ph_${HEX_FAIL}`;

describe("admin photo delete error propagation (CC-019 / P1-3)", () => {
  beforeEach(() => {
    blobMocks.delCalls = [];
    blobMocks.delImpl = async () => undefined;
  });

  it("visi 6 foto krātuvju dzēšanas palīgi izmet reālu Blob 500 kļūdu, nevis aprij to", async () => {
    blobMocks.delImpl = async () => {
      throw new Error("blob_500_unavailable");
    };

    const cases: Array<[string, (sessionId: string, photoId: string) => Promise<void>]> = [
      [ASV_FAIL, deleteAsvPhoto],
      [`ar_ph_${HEX_FAIL}`, deleteAutoRecordsPhoto],
      [`ih_ph_${HEX_FAIL}`, deleteCcVinPhoto],
      [`inc_ph_${HEX_FAIL}`, deleteIncidentPhoto],
      [`la_ph_${HEX_FAIL}`, deleteListingAnalysisPhoto],
      [SBP_FAIL, deleteSourceBlockPhoto],
    ];

    for (const [photoId, fn] of cases) {
      await expect(fn(SID, photoId)).rejects.toThrow("blob_500_unavailable");
    }
  });

  it("BlobNotFoundError (404) paliek idempotents un nemet kļūdu", async () => {
    blobMocks.delImpl = async () => {
      const err = new Error("Blob not found");
      err.name = "BlobNotFoundError";
      throw err;
    };

    const batch = await deleteAdminPhotosBatch([ASV_OK, ASV_FAIL], (id) => deleteAsvPhoto(SID, id));
    expect(batch).toEqual({ requested: 2, deleted: 2, failedIds: [] });
  });

  it("daļēja Blob dzēšanas kļūda atgriež failedIds un HTTP 502 maršrutā (lai UI neslēpj kļūdu)", async () => {
    blobMocks.delImpl = async (pathname: string) => {
      if (pathname.includes(HEX_FAIL)) {
        throw new Error("blob_timeout");
      }
    };

    const reqAsv = new Request("http://localhost/api/admin/asv-photo", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: SID, photoIds: [ASV_OK, ASV_FAIL] }),
    });
    const resAsv = await deleteAsvRoute(reqAsv);
    expect(resAsv.status).toBe(502);
    expect(await resAsv.json()).toEqual({
      ok: false,
      deleted: 1,
      requested: 2,
      failedIds: [ASV_FAIL],
    });

    const reqSource = new Request("http://localhost/api/admin/source-block-photo", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: SID, photoIds: [SBP_OK, SBP_FAIL] }),
    });
    const resSource = await deleteSourceBlockRoute(reqSource);
    expect(resSource.status).toBe(502);
    expect(await resSource.json()).toEqual({
      ok: false,
      deleted: 1,
      requested: 2,
      failedIds: [SBP_FAIL],
    });
  });
});
