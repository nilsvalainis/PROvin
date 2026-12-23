/**
 * Testiem: Vercel Blob atmiņā ar ETag / `ifMatch` / `allowOverwrite`, kā arī lasīšanas kļūdām.
 * `vi.mock("@vercel/blob", async () => (await import("@/lib/test-fake-blob")).fakeBlobModule)`.
 */
type Row = { body: string | Uint8Array<ArrayBuffer>; etag: string };

const rows = new Map<string, Row>();
let seq = 0;

export const fakeBlob = {
  /** Fails, kura lasīšana krīt (429). */
  failReads: new Set<string>(),
  /** Fails, kura nākamo rakstu Blob klients nosūta divreiz (pazudusi atbilde). */
  replayPut: new Set<string>(),
  /** Vienreiz izsauc tieši pirms `put` šim failam - simulē paralēlu rakstu. */
  beforePut: null as null | { pathname: string; run: () => void },
  reset(): void {
    rows.clear();
    fakeBlob.failReads.clear();
    fakeBlob.replayPut.clear();
    fakeBlob.beforePut = null;
  },
  set(pathname: string, value: unknown): void {
    seq += 1;
    rows.set(pathname, { body: value instanceof Uint8Array ? new Uint8Array(value) : typeof value === "string" ? value : JSON.stringify(value), etag: `"e${seq}"` });
  },
  text(pathname: string): string | null {
    const body = rows.get(pathname)?.body;
    return typeof body === "string" ? body : null;
  },
  json<T = Record<string, unknown>>(pathname: string): T {
    return JSON.parse(fakeBlob.text(pathname) ?? "null") as T;
  },
  paths(): string[] {
    return [...rows.keys()];
  },
};

export const fakeBlobModule = {
  async get(pathname: string) {
    if (fakeBlob.failReads.has(pathname)) throw new Error("Failed to fetch blob: 429 Too Many Requests");
    const row = rows.get(pathname);
    if (!row) return null;
    return { statusCode: 200, stream: new Response(row.body).body, blob: { etag: row.etag, contentType: "application/json" } };
  },
  async put(
    pathname: string,
    body: unknown,
    opts: { ifMatch?: string; allowOverwrite?: boolean } = {},
  ): Promise<{ pathname: string; etag: string }> {
    const hook = fakeBlob.beforePut;
    if (hook?.pathname === pathname) {
      fakeBlob.beforePut = null;
      hook.run();
    }
    const row = rows.get(pathname);
    if (opts.ifMatch && row?.etag !== opts.ifMatch) {
      throw Object.assign(new Error("Precondition failed: ETag mismatch"), { name: "BlobPreconditionFailedError" });
    }
    if (row && !opts.allowOverwrite && !opts.ifMatch) throw new Error("This blob already exists");
    fakeBlob.set(pathname, body);
    if (fakeBlob.replayPut.delete(pathname)) {
      // Atbilde pazuda, klients pats atkārto to pašu `put`: otrais mēģinājums redz jau savu rakstu.
      return fakeBlobModule.put(pathname, body, opts);
    }
    return { pathname, etag: rows.get(pathname)!.etag };
  },
  async del(pathname: string | string[]) {
    for (const p of [pathname].flat()) rows.delete(p);
  },
  async list({ prefix = "" }: { prefix?: string } = {}) {
    return {
      blobs: [...rows].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => ({ pathname: k, size: v.body.length, etag: v.etag, uploadedAt: new Date(0) })),
      hasMore: false,
    };
  },
};
