import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const blobs = new Map<string, string>();

vi.mock("@/lib/admin-orders", () => ({
  getCheckoutSessionDetail: async () => ({
    checkoutLine: "provin_select",
    paymentStatus: "paid",
    customerName: "Tests",
    customerEmail: "test@example.lv",
    phone: "20000001",
    notes: "",
  }),
}));

vi.mock("@vercel/blob", () => ({
  get: vi.fn(async () => null),
  put: vi.fn(async (pathname: string, body: string) => {
    blobs.set(pathname, typeof body === "string" ? body : "");
    return { pathname };
  }),
}));

vi.mock("@/lib/blob-read", () => ({
  isNodeNotFoundError: () => false,
  readPrivateBlobText: vi.fn(async ({ pathname }: { pathname: string }) => {
    if (!blobs.has(pathname)) return { state: "missing" as const };
    return {
      state: "ok" as const,
      text: blobs.get(pathname)!,
      etag: '"v1"',
      rawEtag: '"v1"',
    };
  }),
}));

afterEach(() => {
  blobs.clear();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("konsultāciju melnraksts uz Blob", () => {
  it("Vercel režīmā saglabā JSON Blob, nevis tikai /tmp", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "tok");
    vi.stubEnv("ADMIN_ORDER_DRAFT_BLOB_PREFIX", "admin-order-drafts/");
    vi.stubEnv("ADMIN_CONSULTATION_DRAFT_BLOB_PREFIX", "admin-consultation-drafts/");

    const store = await import("@/lib/admin-consultation-draft-store");
    expect(store.isConsultationDraftBlobEnabled()).toBe(true);

    const sid = "cs_select_ZZ9999";
    const patch = await store.patchConsultationDraft(sid, {
      orderEdits: { notes: "Konsultācijas tests" },
    });
    expect(patch.ok).toBe(true);
    expect(blobs.has(`admin-consultation-drafts/${sid}.json`)).toBe(true);

    const loaded = await store.readConsultationDraft(sid);
    expect(loaded?.orderEdits.notes).toBe("Konsultācijas tests");
  });
});