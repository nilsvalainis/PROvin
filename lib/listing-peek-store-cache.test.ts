import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ doc: null as unknown, gate: null as Promise<void> | null }));
vi.mock("@/lib/json-doc-cas", () => ({
  jsonDocShapeError: () => new Error("shape"),
  readJsonDoc: async () => {
    const seen = h.doc;
    await h.gate;
    return seen;
  },
  updateJsonDoc: async (_t: unknown, mutate: (raw: unknown) => { result: unknown; next?: unknown }) => {
    const d = mutate(h.doc);
    if (d.next) h.doc = d.next;
    return d.result;
  },
}));

import { getListingPeekById, updateListingPeekStatus } from "@/lib/listing-peek-store";

describe("pieteikumu lasīšanas kešs", () => {
  it("lasīšana, kas sākta pirms statusa maiņas, veco statusu kešā neatstāj", async () => {
    h.doc = { version: 1, updatedAt: "", entries: [{ id: "a", email: "k@example.test", phone: "", listingUrl: "https://www.ss.lv/x", createdAt: "2026-12-23T10:00:00Z", status: "rejected", source: "listing_peek" }] };
    let open = () => {};
    h.gate = new Promise((r) => (open = r));
    const early = getListingPeekById("a");
    await updateListingPeekStatus("a", "in_progress");
    open();
    h.gate = null;
    await early;
    expect((await getListingPeekById("a"))?.status).toBe("in_progress");
  });
});
