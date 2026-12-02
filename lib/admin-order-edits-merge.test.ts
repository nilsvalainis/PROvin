import { describe, expect, it, vi } from "vitest";
import {
  diffOrderEditsForPatch,
  filterOrderEditsPatchByBase,
  orderEditsEtag,
  rebaseLocalOrderEdits,
} from "@/lib/admin-order-edits-merge";
import { writeOrderDraftOrderEditsWith, type OrderEditsWriteDeps } from "@/lib/admin-order-draft-block-write-core";
import { pickOrderEditsForHydration, serializeOrderEditsForLocalStorage } from "@/lib/admin-order-edits-persist";
import type { OrderDraftOrderEdits } from "@/lib/admin-order-draft-types";

describe("orderEditsEtag", () => {
  it("mainās ar jebkuru lauku, nemainās ar atslēgu secību", () => {
    const a = orderEditsEtag({ notes: "x", mileageComment: "m" });
    expect(orderEditsEtag({ mileageComment: "m", notes: "x" })).toBe(a);
    expect(orderEditsEtag({ notes: "x", mileageComment: "m2" })).not.toBe(a);
    expect(orderEditsEtag({ notes: "x" })).not.toBe(orderEditsEtag({ notes: "x", mileageComment: "" }));
    expect(orderEditsEtag({ notes: "x", clientLangOverride: "en" })).not.toBe(orderEditsEtag({ notes: "x" }));
  });
});

describe("filterOrderEditsPatchByBase (serveris)", () => {
  it("lauks, ko klients nav mainījis, bet serverī AI ierakstīja - paliek servera", () => {
    const current = { mileageComment: "<p>AI</p>", notes: "n" };
    const incoming = { mileageComment: "", notes: "n2" };
    const r = filterOrderEditsPatchByBase(current, incoming, { mileageComment: "", notes: "n" });
    expect(r.patch).toEqual({ notes: "n2" });
    expect(r.kept).toEqual(["mileageComment"]);
  });

  it("klients pats mainīja lauku - klients uzvar (admina rakstītais)", () => {
    const r = filterOrderEditsPatchByBase({ mileageComment: "<p>AI</p>" }, { mileageComment: "admins" }, { mileageComment: "" });
    expect(r.patch).toEqual({ mileageComment: "admins" });
  });

  it("bez bāzes - kā līdz šim (vecs klients)", () => {
    const r = filterOrderEditsPatchByBase({ mileageComment: "<p>AI</p>" }, { mileageComment: "" }, undefined);
    expect(r.patch).toEqual({ mileageComment: "" });
  });
});

describe("diffOrderEditsForPatch (pārlūks)", () => {
  it("sūta tikai mainītos laukus + to bāzi", () => {
    const d = diffOrderEditsForPatch({ notes: "jauns", mileageComment: "vecs", vin: "V" }, { notes: "n", mileageComment: "vecs", vin: "V" });
    expect(d).toEqual({ patch: { notes: "jauns" }, base: { notes: "n" }, changed: true });
    expect(diffOrderEditsForPatch({ notes: "n" }, { notes: "n" }).changed).toBe(false);
  });

  it("lauks, kura serverī nav - bāze tukša", () => {
    expect(diffOrderEditsForPatch({ internalComment: "x" }, {})).toEqual({ patch: { internalComment: "x" }, base: { internalComment: "" }, changed: true });
    expect(diffOrderEditsForPatch({ internalComment: "" }, {}).changed).toBe(false);
  });
});

describe("rebaseLocalOrderEdits (pārlūks)", () => {
  it("pieņem servera lauku tikai, ja lapa to nav mainījusi", () => {
    const local = { mileageComment: "vecs", internalComment: "admins raksta" };
    const lastServer = { mileageComment: "vecs", internalComment: "" };
    const server = { mileageComment: "<p>AI</p>", internalComment: "<p>AI2</p>" };
    const r = rebaseLocalOrderEdits(local, lastServer, server);
    expect(r.next).toEqual({ mileageComment: "<p>AI</p>", internalComment: "admins raksta" });
    expect(r.adopted).toEqual(["mileageComment"]);
  });
});

describe("writeOrderDraftOrderEditsWith (serveris raksta ar etag)", () => {
  function mem(initial: OrderDraftOrderEdits) {
    const state = { edits: { ...initial } };
    const patch = vi.fn(async (_sid: string, fields: OrderDraftOrderEdits, etag: string) => {
      if (etag !== orderEditsEtag(state.edits)) return { ok: false as const, error: "stale_order_edits" };
      state.edits = { ...state.edits, ...fields };
      return { ok: true as const };
    });
    const deps: OrderEditsWriteDeps = { read: async () => ({ orderEdits: { ...state.edits } }), patch };
    return { state, deps, patch };
  }

  it("raksta tikai atgrieztos laukus", async () => {
    const { state, deps } = mem({ notes: "n", internalComment: "i" });
    const r = await writeOrderDraftOrderEditsWith(deps, "s", () => ({ mileageComment: "AI" }));
    expect(r).toMatchObject({ ok: true, written: true });
    expect(state.edits).toEqual({ notes: "n", internalComment: "i", mileageComment: "AI" });
  });

  it("konflikts (admins saglabāja pa vidu) -> lasa no jauna, mutate redz admina tekstu", async () => {
    const { state, deps, patch } = mem({ mileageComment: "" });
    let first = true;
    const r = await writeOrderDraftOrderEditsWith(deps, "s", (cur) => {
      if (first) {
        first = false;
        state.edits = { ...state.edits, mileageComment: "admins" };
        return { mileageComment: "AI" };
      }
      return cur.mileageComment ? null : { mileageComment: "AI" };
    });
    expect(r).toMatchObject({ ok: true, written: false, attempts: 2 });
    expect(patch).toHaveBeenCalledTimes(1);
    expect(state.edits.mileageComment).toBe("admins");
  });

  it("cita kļūda -> neatkārto", async () => {
    const deps: OrderEditsWriteDeps = { read: async () => ({ orderEdits: {} }), patch: vi.fn(async () => ({ ok: false as const, error: "store_disabled" })) };
    expect(await writeOrderDraftOrderEditsWith(deps, "s", () => ({ notes: "x" }))).toEqual({ ok: false, error: "store_disabled", attempts: 1 });
  });
});

describe("localStorage hidratācija ar servera bāzi", () => {
  it("lokāli nemainīts lauks ņem servera vērtību (fona AI ierakstīja, kamēr pasūtījums aizvērts)", () => {
    const raw = serializeOrderEditsForLocalStorage(
      { mileageComment: "vecs", notes: "lokāli labots" },
      { mileageComment: "vecs", notes: "n" },
    );
    const picked = pickOrderEditsForHydration({ orderEdits: { mileageComment: "<p>AI</p>", notes: "n" } }, raw);
    expect(picked.mileageComment).toBe("<p>AI</p>");
    expect(picked.notes).toBe("lokāli labots");
  });

  it("vecs ieraksts bez bāzes - kā līdz šim (lokālais uzvar)", () => {
    const raw = JSON.stringify({ savedAt: "2026-12-01T10:00:00.000Z", orderEdits: { mileageComment: "vecs" } });
    expect(pickOrderEditsForHydration({ orderEdits: { mileageComment: "<p>AI</p>" } }, raw).mileageComment).toBe("vecs");
  });
});
