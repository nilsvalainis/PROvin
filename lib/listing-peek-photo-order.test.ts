import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type StoredBlob = { body: string; etag: string };

const state = vi.hoisted(() => ({
  blobs: new Map<string, StoredBlob>(),
  seq: 0,
  jpegWriteShouldFail: false,
  writtenJpegs: [] as string[],
  deletedJpegs: [] as string[],
  onBeforeJpegWrite: null as null | (() => void),
}));

vi.mock("@vercel/blob", () => ({
  get: vi.fn(async (pathname: string) => {
    const entry = state.blobs.get(pathname);
    if (!entry) return null;
    return {
      statusCode: 200,
      stream: new Response(entry.body).body,
      blob: { etag: entry.etag },
    };
  }),
  put: vi.fn(async (pathname: string, body: string, opts: { allowOverwrite?: boolean; ifMatch?: string }) => {
    const existing = state.blobs.get(pathname);
    if (opts.allowOverwrite === false && existing) {
      const err = new Error("Precondition failed: blob already exists");
      err.name = "BlobPreconditionFailedError";
      throw err;
    }
    if (opts.ifMatch && (!existing || existing.etag.replace(/^W\//i, "") !== opts.ifMatch.replace(/^W\//i, ""))) {
      const err = new Error("Precondition failed: ETag mismatch");
      err.name = "BlobPreconditionFailedError";
      throw err;
    }
    state.seq += 1;
    const etag = `"lp-${state.seq}"`;
    state.blobs.set(pathname, { body, etag });
    return { pathname, etag };
  }),
}));

vi.mock("@/lib/listing-peek-photo-bytes", () => ({
  writeListingPeekPhotoJpeg: vi.fn(async (_entryId: string, photoId: string) => {
    state.onBeforeJpegWrite?.();
    if (state.jpegWriteShouldFail) {
      throw new Error("jpeg_blob_put_failed");
    }
    state.writtenJpegs.push(photoId);
  }),
  deleteListingPeekPhotoJpeg: vi.fn(async (_entryId: string, photoId: string) => {
    state.deletedJpegs.push(photoId);
  }),
}));

import { addListingPeekPhoto } from "@/lib/listing-peek-store";

const INDEX_KEY = "listing-peeks/index.json";

function seedEntry(photos: Array<{ id: string }> = []) {
  state.blobs.set(INDEX_KEY, {
    body: JSON.stringify({
      version: 1,
      updatedAt: "2026-12-04T10:00:00.000Z",
      entries: [
        {
          id: "peek_1",
          email: "client@example.com",
          phone: "+37100000000",
          listingUrl: "https://example.com/ad/1",
          vin: "ZZ999-9",
          createdAt: "2026-12-04T10:00:00.000Z",
          status: "new",
          source: "public",
          ...(photos.length > 0 ? { photos } : {}),
        },
      ],
    }),
    etag: '"lp-seed"',
  });
}

describe("addListingPeekPhoto rakstīšanas secība un rollback (P1-5)", () => {
  beforeEach(() => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "tok-test");
    vi.stubEnv("VERCEL", "1");
    state.blobs.clear();
    state.seq = 0;
    state.jpegWriteShouldFail = false;
    state.writtenJpegs = [];
    state.deletedJpegs = [];
    state.onBeforeJpegWrite = null;
  });

  it("ja JPEG augšupielāde neizdodas, index.json netiek sabojāts ar neesošu photoId", async () => {
    seedEntry();
    state.jpegWriteShouldFail = true;

    await expect(addListingPeekPhoto("peek_1", Buffer.from([0xff, 0xd8, 0xff]))).rejects.toThrow("jpeg_blob_put_failed");
    const doc = JSON.parse(state.blobs.get(INDEX_KEY)!.body) as { entries: Array<{ photos?: unknown[] }> };
    expect(doc.entries[0]?.photos).toBeUndefined();
  });

  it("ja pēc JPEG augšupielādes ieraksts vairs neeksistē, augšupielādētais JPEG tiek satīrīts", async () => {
    seedEntry();
    state.onBeforeJpegWrite = () => {
      // Simulējam ieraksta dzēšanu starp pirms-pārbaudi un indeksa CAS mutāciju.
      state.blobs.set(INDEX_KEY, {
        body: JSON.stringify({ version: 1, updatedAt: "2026-12-04T10:01:00.000Z", entries: [] }),
        etag: '"lp-removed"',
      });
    };

    const res = await addListingPeekPhoto("peek_1", Buffer.from([0xff, 0xd8, 0xff]));
    expect(res).toEqual({ ok: false, reason: "missing" });
    expect(state.writtenJpegs).toHaveLength(1);
    expect(state.deletedJpegs).toEqual(state.writtenJpegs);
  });
});
