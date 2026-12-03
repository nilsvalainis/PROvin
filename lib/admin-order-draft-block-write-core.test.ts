import { describe, expect, it, vi } from "vitest";
import {
  emptyOrderDraftWorkspace,
  preferServerBlocks,
  workspaceWithBlock,
  writeOrderDraftBlockWith,
  writeOrderDraftWorkspaceWith,
  type DraftBlockWriteDeps,
} from "@/lib/admin-order-draft-block-write-core";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import type { OrderDraftWorkspaceBody } from "@/lib/admin-order-draft-types";

const SID = "cs_test_block_write";

/** Atmiņas melnraksts ar revīziju (kā `patchOrderDraft`: stale -> `stale_revision`). */
function memDraft(initial: OrderDraftWorkspaceBody | null) {
  const state = { workspace: initial, rev: initial ? 1 : 0 };
  const patch = vi.fn(async (_sid: string, ws: OrderDraftWorkspaceBody, expected: number) => {
    if (state.rev > 0 && expected !== state.rev) return { ok: false as const, error: "stale_revision", currentRevision: state.rev };
    state.workspace = structuredClone(ws);
    state.rev += 1;
    return { ok: true as const, workspaceRevision: state.rev };
  });
  const deps: DraftBlockWriteDeps = {
    read: async () => (state.workspace ? { workspace: structuredClone(state.workspace), workspaceRevision: state.rev } : null),
    patch,
  };
  return { state, deps, patch };
}

function wsWithIriss(text: string): OrderDraftWorkspaceBody {
  return { ...emptyOrderDraftWorkspace(), iriss: text };
}

describe("workspaceWithBlock", () => {
  it("maina tikai norādīto bloku, pārējais paliek", () => {
    const base = wsWithIriss("admina teksts");
    const next = workspaceWithBlock(base, "auto_records", (cur) => ({ ...cur, rawUnprocessedData: "jauns" }));
    expect(next?.iriss).toBe("admina teksts");
    const blocks = mergeSourceBlocksWithDefaults(next?.sourceBlocks);
    expect(blocks.auto_records.rawUnprocessedData).toBe("jauns");
    expect(blocks.csdd).toEqual(mergeSourceBlocksWithDefaults(base.sourceBlocks).csdd);
  });

  it("null no mutate -> nekas nav jāraksta", () => {
    expect(workspaceWithBlock(null, "asv", () => null)).toBeNull();
  });
});

describe("writeOrderDraftBlockWith", () => {
  it("ieraksta bloku ar pašreizējo revīziju", async () => {
    const d = memDraft(wsWithIriss("a"));
    const r = await writeOrderDraftBlockWith(d.deps, SID, "auto_records", (cur) => ({ ...cur, rawUnprocessedData: "X" }));
    expect(r).toMatchObject({ ok: true, written: true, attempts: 1, workspaceRevision: 2 });
    expect(d.patch).toHaveBeenCalledWith(SID, expect.anything(), 1);
  });

  it("konflikts: admins saglabāja pa vidu -> lasa no jauna, admina labojums nepazūd", async () => {
    const d = memDraft(wsWithIriss("vecais"));
    const realRead = d.deps.read;
    let first = true;
    d.deps.read = async (sid) => {
      const snap = await realRead(sid);
      if (first) {
        first = false;
        // Starp mūsu lasīšanu un rakstīšanu admins saglabā citu lauku.
        d.state.workspace = { ...d.state.workspace!, iriss: "admina jaunais" };
        d.state.rev += 1;
      }
      return snap;
    };
    const r = await writeOrderDraftBlockWith(d.deps, SID, "auto_records", (cur) => ({ ...cur, rawUnprocessedData: "OneAuto" }));
    expect(r).toMatchObject({ ok: true, written: true, attempts: 2 });
    expect(d.state.workspace?.iriss).toBe("admina jaunais");
    expect(mergeSourceBlocksWithDefaults(d.state.workspace?.sourceBlocks).auto_records.rawUnprocessedData).toBe("OneAuto");
  });

  it("citas kļūdas neatkārto", async () => {
    const d = memDraft(null);
    d.patch.mockResolvedValueOnce({ ok: false, error: "store_not_durable" } as never);
    const r = await writeOrderDraftBlockWith(d.deps, SID, "asv", (cur) => cur);
    expect(r).toEqual({ ok: false, error: "store_not_durable", attempts: 1 });
    expect(d.patch).toHaveBeenCalledTimes(1);
  });

  it("pastāvīgs konflikts -> kļūda pēc max mēģinājumiem (nekad nepārraksta aklā)", async () => {
    const d = memDraft(wsWithIriss("a"));
    d.patch.mockImplementation(async () => ({ ok: false as const, error: "stale_revision", currentRevision: 9 }));
    const r = await writeOrderDraftBlockWith(d.deps, SID, "asv", (cur) => cur, 3);
    expect(r).toEqual({ ok: false, error: "stale_revision", attempts: 3 });
  });

  it("mutate null -> neko neraksta", async () => {
    const d = memDraft(wsWithIriss("a"));
    const r = await writeOrderDraftBlockWith(d.deps, SID, "asv", () => null);
    expect(r).toEqual({ ok: true, written: false, attempts: 1 });
    expect(d.patch).not.toHaveBeenCalled();
  });
});

describe("preferServerBlocks", () => {
  it("fona darba bloks no servera, pārējie no apvienotā", () => {
    const merged = workspaceWithBlock(wsWithIriss("lokāls"), "auto_records", (c) => ({ ...c, rawUnprocessedData: "lokāls" }))!;
    const withAsv = workspaceWithBlock(merged, "asv", (c) => ({ ...c, comments: "lokāls asv" }))!;
    const server = workspaceWithBlock(emptyOrderDraftWorkspace(), "auto_records", (c) => ({ ...c, rawUnprocessedData: "serveris" }))!;
    const out = preferServerBlocks(withAsv, server, ["auto_records"]);
    const blocks = mergeSourceBlocksWithDefaults(out.sourceBlocks);
    expect(blocks.auto_records.rawUnprocessedData).toBe("serveris");
    expect(blocks.asv.comments).toBe("lokāls asv");
    expect(out.iriss).toBe("lokāls");
  });

  it("bez blokiem vai servera - nemaina", () => {
    const m = wsWithIriss("x");
    expect(preferServerBlocks(m, null, ["asv"])).toBe(m);
    expect(preferServerBlocks(m, m, [])).toBe(m);
  });
});

describe("writeOrderDraftWorkspaceWith (fona darbi 3: teksta lauki + vairāki bloki)", () => {
  it("konflikts (admins saglabāja pa vidu) -> lasa no jauna, admina teksts paliek, AI lauks ierakstīts", async () => {
    const d = memDraft(wsWithIriss("admina kopsavilkums"));
    let first = true;
    const r = await writeOrderDraftWorkspaceWith(d.deps, SID, (ws) => {
      if (first) {
        first = false;
        // Admins saglabā starp lasīšanu un rakstīšanu.
        d.state.workspace = { ...d.state.workspace!, apskatesPlāns: "admina plāns" };
        d.state.rev += 1;
      }
      return { ...ws, tehniskoRiskuAnalize: "<p>AI</p>" };
    });
    expect(r).toMatchObject({ ok: true, written: true, attempts: 2 });
    expect(d.state.workspace?.tehniskoRiskuAnalize).toBe("<p>AI</p>");
    expect(d.state.workspace?.apskatesPlāns).toBe("admina plāns");
    expect(d.state.workspace?.iriss).toBe("admina kopsavilkums");
  });

  it("mutate saņem normalizētus blokus; null -> neko neraksta", async () => {
    const d = memDraft(null);
    const r = await writeOrderDraftWorkspaceWith(d.deps, SID, (ws) => {
      expect(mergeSourceBlocksWithDefaults(ws.sourceBlocks).csdd).toBeDefined();
      return null;
    });
    expect(r).toEqual({ ok: true, written: false, attempts: 1 });
    expect(d.patch).not.toHaveBeenCalled();
  });

  it("cita kļūda (krātuve izslēgta) - neatkārto", async () => {
    const d = memDraft(wsWithIriss(""));
    d.patch.mockResolvedValueOnce({ ok: false, error: "store_disabled" } as never);
    const r = await writeOrderDraftWorkspaceWith(d.deps, SID, (ws) => ({ ...ws, iriss: "x" }));
    expect(r).toEqual({ ok: false, error: "store_disabled", attempts: 1 });
  });
});
