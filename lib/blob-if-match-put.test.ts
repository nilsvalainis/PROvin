import { afterEach, describe, expect, it, vi } from "vitest";
import { ConditionalWriteConflict } from "@/lib/conditional-write";

type PutCall = {
  pathname: string;
  body: string;
  ifMatch?: string;
  allowOverwrite?: boolean;
};

const blobState = vi.hoisted(() => ({
  getMissing: false,
  getEtag: 'W/"abc"',
  getBody: JSON.stringify({ ok: true }),
  rejectWeakIfMatch: true,
  alwaysConflict: false,
  conflictOnceThenPopulateEtag: null as string | null,
  puts: [] as PutCall[],
}));

vi.mock("@vercel/blob", () => ({
  BlobNotFoundError: class BlobNotFoundError extends Error {
    constructor(message = "not found") {
      super(message);
      this.name = "BlobNotFoundError";
    }
  },
  get: vi.fn(async () => {
    if (blobState.getMissing) return null;
    return {
      statusCode: 200,
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(blobState.getBody));
          controller.close();
        },
      }),
      blob: { etag: blobState.getEtag },
    };
  }),
  put: vi.fn(async (pathname: string, body: string, putOpts: { ifMatch?: string; allowOverwrite?: boolean }) => {
    blobState.puts.push({
      pathname,
      body,
      ifMatch: putOpts.ifMatch,
      allowOverwrite: putOpts.allowOverwrite,
    });
    if (blobState.conflictOnceThenPopulateEtag) {
      blobState.getMissing = false;
      blobState.getEtag = blobState.conflictOnceThenPopulateEtag;
      blobState.conflictOnceThenPopulateEtag = null;
      const err = new Error("Precondition failed: blob already exists.");
      err.name = "BlobPreconditionFailedError";
      throw err;
    }
    if (blobState.alwaysConflict) {
      const err = new Error("Precondition failed: ETag mismatch.");
      err.name = "BlobPreconditionFailedError";
      throw err;
    }
    if (blobState.rejectWeakIfMatch && putOpts.ifMatch && /^W\//i.test(putOpts.ifMatch)) {
      const err = new Error("Precondition failed: ETag mismatch.");
      err.name = "BlobPreconditionFailedError";
      throw err;
    }
    const next = putOpts.ifMatch ? putOpts.ifMatch.replace(/^W\//i, "") : '"fresh"';
    return { url: `https://blob.test/${pathname}`, etag: `W/${next.replace(/^W\//i, "")}` };
  }),
}));

afterEach(async () => {
  blobState.getMissing = false;
  blobState.getEtag = 'W/"abc"';
  blobState.getBody = JSON.stringify({ ok: true });
  blobState.rejectWeakIfMatch = true;
  blobState.alwaysConflict = false;
  blobState.conflictOnceThenPopulateEtag = null;
  blobState.puts = [];
  const { put } = await import("@vercel/blob");
  vi.mocked(put).mockClear();
});

describe("blob ifMatch save path", () => {
  it("liels (>64KB) objekts ar vājo ETag saglabājas pēc W/ noņemšanas", async () => {
    const large = JSON.stringify({ pad: "X".repeat(70_000), note: "operatora teksts" });
    expect(Buffer.byteLength(large, "utf8")).toBeGreaterThan(64 * 1024);
    blobState.getEtag = 'W/"large-1"';
    blobState.getBody = large;
    blobState.rejectWeakIfMatch = true;
    const { putBlobBodyIfMatch } = await import("@/lib/blob-if-match-put");
    const written = await putBlobBodyIfMatch({
      pathname: "admin-order-drafts/cs_test.json",
      body: large,
      token: "tok",
      etag: 'W/"large-1"',
      seen: true,
    });
    expect(blobState.puts).toHaveLength(1);
    expect(blobState.puts[0]?.ifMatch).toBe('"large-1"');
    expect(blobState.puts[0]?.ifMatch).not.toMatch(/^W\//i);
    expect(blobState.puts[0]?.body.length).toBeGreaterThan(64 * 1024);
    expect(written.etag).toBe('"large-1"');
    expect(written.etag).not.toMatch(/^W\//i);
  });

  it("tas pats vājais ETag bez normalizācijas tiktu noraidīts", async () => {
    const { put } = await import("@vercel/blob");
    await expect(
      put("x.json", "{}", {
        access: "private",
        token: "tok",
        addRandomSuffix: false,
        allowOverwrite: true,
        ifMatch: 'W/"raw"',
      }),
    ).rejects.toMatchObject({ name: "BlobPreconditionFailedError" });
    expect(blobState.puts[0]?.ifMatch).toBe('W/"raw"');
  });

  it("konflikta atkārtojumu izsīkums izmet kļūdu, nevis klusē", async () => {
    blobState.getEtag = '"stale"';
    blobState.alwaysConflict = true;
    const { writeBlobBodyWithConflictRetry, BLOB_CAS_ATTEMPTS } = await import("@/lib/blob-if-match-put");
    await expect(
      writeBlobBodyWithConflictRetry({
        pathname: "admin-order-drafts/cs_test.json",
        body: JSON.stringify({ workspace: { iriss: "jauns teksts" } }),
        token: "tok",
      }),
    ).rejects.toBeInstanceOf(ConditionalWriteConflict);
    expect(blobState.puts).toHaveLength(BLOB_CAS_ATTEMPTS);
  });

  it("pirmā rakstīšana uz neesoša Blob lieto allowOverwrite: false un atkārto pēc konkurenta izveides (P0-3)", async () => {
    blobState.getMissing = true;
    blobState.conflictOnceThenPopulateEtag = 'W/"created-by-other"';
    const { writeBlobBodyWithConflictRetry } = await import("@/lib/blob-if-match-put");
    await writeBlobBodyWithConflictRetry({
      pathname: "admin-order-drafts/cs_new.json",
      body: JSON.stringify({ plate: "ZZ999-9" }),
      token: "tok",
    });
    expect(blobState.puts).toHaveLength(2);
    expect(blobState.puts[0]?.allowOverwrite).toBe(false);
    expect(blobState.puts[0]?.ifMatch).toBeUndefined();
    expect(blobState.puts[1]?.allowOverwrite).toBe(true);
    expect(blobState.puts[1]?.ifMatch).toBe('"created-by-other"');
  });
});
