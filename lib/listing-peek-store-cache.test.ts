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

import { createListingPeek, getListingPeekById, getListingPeekQueueSnapshot, updateListingPeekStatus } from "@/lib/listing-peek-store";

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

describe("bezmaksas forma vienmēr atvērta", () => {
  const entry = (i: number) => ({ id: `q${i}`, email: `k${i}@example.test`, phone: "", listingUrl: "https://www.ss.lv/x", createdAt: new Date(Date.now() - 3600_000).toISOString(), status: "new", source: "listing_peek" });
  const input = { email: "jauns@example.test", phone: "+37120000099", listingUrl: "https://www.ss.lv/msg/lv/transport/cars/audi/a4/abcde.html", vin: "WVWZZZ1JZ3W386752", heardAbout: "google" };

  it("pieteikumu pieņem arī pie 30 neatbildētiem un pasaka, ka ir rinda", async () => {
    h.doc = { version: 1, updatedAt: "", entries: Array.from({ length: 30 }, (_, i) => entry(i)) };
    const r = await createListingPeek(input);
    expect(r).toMatchObject({ ok: true, queue: true });
    expect(await getListingPeekQueueSnapshot()).toEqual({ openCount: 31, busy: true });
  });

  it("paša pieteikums rindā neskaitās", async () => {
    h.doc = { version: 1, updatedAt: "", entries: [entry(1), entry(2)] };
    expect(await createListingPeek(input)).toMatchObject({ ok: true, queue: false });
  });
});
