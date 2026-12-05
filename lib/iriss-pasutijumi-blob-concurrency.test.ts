import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const blobs = new Map<string, { body: string; etag: string }>();
let etagSeq = 0;

vi.mock("@vercel/blob", () => ({
  get: vi.fn(async (pathname: string) => {
    const row = blobs.get(pathname);
    if (!row) return null;
    return {
      statusCode: 200,
      stream: new Response(row.body).body,
      blob: { etag: row.etag },
    };
  }),
  put: vi.fn(async (pathname: string, body: string, opts: { ifMatch?: string }) => {
    const row = blobs.get(pathname);
    if (opts.ifMatch) {
      const strong = row?.etag.replace(/^W\//, "") ?? null;
      if (strong !== opts.ifMatch) {
        const err = new Error("precondition failed");
        err.name = "BlobPreconditionFailedError";
        throw err;
      }
    } else if (row) {
      const err = new Error("precondition failed");
      err.name = "BlobPreconditionFailedError";
      throw err;
    }
    etagSeq += 1;
    const etag = `"e${etagSeq}"`;
    blobs.set(pathname, { body: typeof body === "string" ? body : "", etag });
    return { pathname, etag };
  }),
  del: vi.fn(async () => undefined),
  list: vi.fn(async () => ({ blobs: [], hasMore: false })),
}));

const ORDER_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

beforeEach(() => {
  blobs.clear();
  etagSeq = 0;
  delete process.env.ADMIN_IRISS_PASUTIJUMI_DIR;
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "test-token");
  vi.stubEnv("IRISS_PASUTIJUMI_BLOB_PREFIX", "iriss-pasutijumi/");
  vi.stubEnv("IRISS_PASUTIJUMI_LOCAL_MIRROR_DIR", "disabled");
  vi.stubEnv("IRISS_PASUTIJUMI_LOCAL_FULL_BUNDLE", "0");
  vi.stubEnv("VERCEL", "1");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("IRISS pasūtījumi Blob ifMatch", () => {
  it("otrā cilne ar novecojušu revīziju saņem stale_revision", async () => {
    const { emptyIrissPasutijums } = await import("@/lib/iriss-pasutijumi-types");
    const { writeIrissPasutijums } = await import("@/lib/iriss-pasutijumi-store");
    const { IRISS_STALE_REVISION } = await import("@/lib/iriss-pasutijumi-save-safety");

    const base = emptyIrissPasutijums(ORDER_ID, "2026-12-04T10:00:00.000Z");
    const first = await writeIrissPasutijums({ ...base, notes: "A" }, { expectedWorkspaceRevision: null });
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const second = await writeIrissPasutijums(
      { ...first.record, notes: "B" },
      { expectedWorkspaceRevision: first.record.workspaceRevision },
    );
    expect(second.ok).toBe(true);
    if (!second.ok) return;

    const stale = await writeIrissPasutijums(
      { ...first.record, notes: "konflikts" },
      { expectedWorkspaceRevision: first.record.workspaceRevision },
    );
    expect(stale.ok).toBe(false);
    if (stale.ok) return;
    expect(stale.error).toBe(IRISS_STALE_REVISION);
    expect(stale.stale).toBe(true);
    expect(stale.record?.notes).toBe("B");
  });
});