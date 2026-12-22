import { afterEach, describe, expect, it, vi } from "vitest";

const blobs = new Map<string, Buffer>();
const reads: string[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@vercel/blob", () => ({
  get: vi.fn(async (pathname: string) => {
    reads.push(pathname);
    const body = blobs.get(pathname);
    if (!body) return null;
    return { statusCode: 200, stream: new Response(new Uint8Array(body)).body, blob: { etag: "e" } };
  }),
  put: vi.fn(async (pathname: string, body: string | Buffer) => {
    blobs.set(pathname, Buffer.from(body));
    return { url: `https://store.private.blob.vercel-storage.com/${pathname}`, pathname };
  }),
  del: vi.fn(async () => undefined),
  list: vi.fn(async () => ({ blobs: [] })),
}));

import { isIrissOfferStoragePath } from "@/lib/iriss-offer-storage-path";
import { emptyIrissOfferRecord, emptyIrissPasutijums } from "@/lib/iriss-pasutijumi-types";

const ORDER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const NOW = "2026-12-22T10:00:00.000Z";
const OTHER = "cita-krauve/fails.json";
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

async function load() {
  vi.stubEnv("ADMIN_IRISS_PASUTIJUMI_DIR", "");
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_test_placeholder");
  vi.resetModules();
  return import("@/lib/iriss-pasutijumi-store");
}

function orderWith(att: Record<string, unknown>) {
  const offer = {
    ...emptyIrissOfferRecord("o1", NOW),
    attachments: [{ id: "img1", name: "a.png", mimeType: "image/png", size: 68, dataUrl: "", ...att }],
  };
  return { ...emptyIrissPasutijums(ORDER_ID, NOW), brandModel: "Volvo XC90", offers: [offer] };
}

describe("IRISS pielikumu krātuves ceļš", () => {
  afterEach(() => {
    blobs.clear();
    reads.length = 0;
    vi.resetModules();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("der tikai piedāvājumu un dokumentu mapes", () => {
    for (const ok of [
      `iriss-pasutijumi/offers/${ORDER_ID}/o1/img1`,
      `iriss-pasutijumi/offers/${ORDER_ID}/o1/img1-thumb`,
      `iriss-pasutijumi/docs/${ORDER_ID}/d1.pdf`,
      `offers/${ORDER_ID}/o1/img1`,
      "docs/d1.pdf",
    ]) {
      expect(isIrissOfferStoragePath(ok), ok).toBe(true);
    }
    for (const bad of [
      "",
      OTHER,
      `iriss-pasutijumi/${ORDER_ID}.json`,
      "iriss-pasutijumi/offers/../_list-rows.json",
      "iriss-pasutijumi/offers/%2e%2e/_list-rows.json",
      "iriss-pasutijumi/offers//x",
      "offers/a\\b",
      "offers/a?x=1",
      "/etc/passwd",
      "https://store.private.blob.vercel-storage.com/iriss-pasutijumi/offers/x",
    ]) {
      expect(isIrissOfferStoragePath(bad), bad).toBe(false);
    }
  });

  it("lasa tikai no piedāvājumu un dokumentu mapēm", async () => {
    const store = await load();
    blobs.set(OTHER, Buffer.from("saturs"));
    const rec = orderWith({ blobPath: OTHER });
    expect(await store.readIrissOfferAttachmentBytes({ dataUrl: "", blobPath: OTHER, mimeType: "image/png" })).toBeNull();
    const hydrated = await store.hydrateIrissPasutijumsImages(rec);
    expect(hydrated.offers[0]!.attachments[0]!.dataUrl).toBe("");
    const doc = { id: "d", kind: "contract" as const, name: "x", mimeType: "application/pdf", size: 1, createdAt: NOW, blobPath: OTHER };
    expect(await store.readIrissGeneratedDocumentBytes({ ...rec, generatedDocuments: [doc] }, "d")).toBeNull();
    expect(reads).not.toContain(OTHER);
  });

  it("saglabā tikai pasūtījuma bilžu mapē", async () => {
    const store = await load();
    blobs.set(OTHER, Buffer.from("saturs"));
    const res = await store.writeIrissPasutijums(orderWith({ blobPath: OTHER, dataUrl: PNG }), { expectedWorkspaceRevision: null });
    expect(res.ok).toBe(true);
    expect(blobs.get(OTHER)!.toString()).toBe("saturs");
    expect([...blobs.keys()].some((k) => k.startsWith(`${OTHER}`) && k !== OTHER)).toBe(false);
    if (res.ok) expect(res.record.offers[0]!.attachments[0]!.blobPath).toBe(`iriss-pasutijumi/offers/${ORDER_ID}/o1/img1`);
  });

  it("no cita pasūtījuma kopētai bildei - savs ceļš", async () => {
    const store = await load();
    const foreign = "iriss-pasutijumi/offers/cccccccc-cccc-4ccc-8ccc-cccccccccccc/o1/img1";
    blobs.set(foreign, Buffer.from("cita bilde"));
    const res = await store.writeIrissPasutijums(orderWith({ blobPath: foreign, dataUrl: PNG }), { expectedWorkspaceRevision: null });
    expect(res.ok).toBe(true);
    expect(blobs.get(foreign)!.toString()).toBe("cita bilde");
  });

  it("ārējas bildes tikai no publiskām adresēm", async () => {
    const store = await load();
    const fetchMock = vi.fn(async () => new Response(Buffer.alloc(64, 1), { status: 200, headers: { "content-type": "image/png" } }));
    vi.stubGlobal("fetch", fetchMock);
    await store.writeIrissPasutijums(orderWith({ blobUrl: "http://127.0.0.1/x.png" }), { expectedWorkspaceRevision: null });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
