import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type StoredBlob = { body: string; etag: string };

const state = vi.hoisted(() => ({
  blobs: new Map<string, StoredBlob>(),
  seq: 0,
  puts: [] as Array<{ pathname: string; allowOverwrite?: boolean; ifMatch?: string }>,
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
    state.puts.push({ pathname, allowOverwrite: opts.allowOverwrite, ifMatch: opts.ifMatch });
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
    const etag = `"v-${state.seq}"`;
    state.blobs.set(pathname, { body, etag });
    return { pathname, etag };
  }),
}));

import { mutateJsonDocument } from "@/lib/blob-json-cas";

describe("mutateJsonDocument (Blob + duālās rakstīšanas CAS regresijas)", () => {
  let tmpDir: string;
  let fp: string;

  beforeEach(async () => {
    vi.stubEnv("VERCEL", "");
    state.blobs.clear();
    state.seq = 0;
    state.puts = [];
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "blob-cas-dual-"));
    fp = path.join(tmpDir, "doc.json");
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("P0-3: pirmā rakstīšana uz neesoša Blob lieto allowOverwrite: false un paralēli izsaukumi nezaudē izmaiņas", async () => {
    const inc = () =>
      mutateJsonDocument<Record<string, number>, number>({
        blobPathname: "test/counter.json",
        token: "tok",
        filesystemPath: null,
        empty: () => ({}),
        parse: (t) => JSON.parse(t) as Record<string, number>,
        serialize: (v) => JSON.stringify(v),
        mutate: (cur) => {
          const next = (cur.n ?? 0) + 1;
          return { next: { ...cur, n: next }, result: next };
        },
      });

    const [a, b] = await Promise.all([inc(), inc()]);
    expect(new Set([a, b])).toEqual(new Set([1, 2]));
    expect(state.puts[0]?.allowOverwrite).toBe(false);
    expect(state.puts[0]?.ifMatch).toBeUndefined();
    const stored = JSON.parse(state.blobs.get("test/counter.json")!.body) as { n: number };
    expect(stored.n).toBe(2);
  });

  it("P0-2: Blob + lokālais FS spogulis nemet ETag konfliktu un neveic liekas Blob mutācijas", async () => {
    state.blobs.set("test/dual.json", { body: JSON.stringify({ n: 10 }), etag: '"blob-etag-1"' });
    // Lokālais FS satur atšķirīgu saturu (atšķirīgs SHA-256 nekā Blob ETag).
    await fs.writeFile(fp, JSON.stringify({ n: 1 }), "utf8");

    const result = await mutateJsonDocument<{ n: number }, number>({
      blobPathname: "test/dual.json",
      token: "tok",
      filesystemPath: fp,
      empty: () => ({ n: 0 }),
      parse: (t) => JSON.parse(t) as { n: number },
      serialize: (v) => JSON.stringify(v),
      mutate: (cur) => ({ next: { n: cur.n + 1 }, result: cur.n + 1 }),
    });

    expect(result).toBe(11);
    expect(state.puts).toHaveLength(1);
    expect(state.puts[0]?.ifMatch).toBe('"blob-etag-1"');
    expect(JSON.parse(state.blobs.get("test/dual.json")!.body)).toEqual({ n: 11 });
    expect(JSON.parse(await fs.readFile(fp, "utf8"))).toEqual({ n: 11 });
  });

  it("P1-1: vienādas Date.now() milisekundes FS rakstīšanā neizraisa .tmp faila sadursmi", async () => {
    await fs.writeFile(fp, JSON.stringify({ n: 0 }), "utf8");
    const fixedNow = 1_800_000_000_000;
    vi.spyOn(Date, "now").mockReturnValue(fixedNow);

    const inc = () =>
      mutateJsonDocument<{ n: number }, number>({
        blobPathname: null,
        token: null,
        filesystemPath: fp,
        empty: () => ({ n: 0 }),
        parse: (t) => JSON.parse(t) as { n: number },
        serialize: (v) => JSON.stringify(v),
        mutate: (cur) => ({ next: { n: cur.n + 1 }, result: cur.n + 1 }),
      });

    const [a, b] = await Promise.all([inc(), inc()]);
    expect(new Set([a, b])).toEqual(new Set([1, 2]));
    expect(JSON.parse(await fs.readFile(fp, "utf8"))).toEqual({ n: 2 });
  });
});
