import { describe, expect, it, vi } from "vitest";
import {
  PHOTO_GROUPS_ORDER_PERSIST_ERROR,
  persistStructuralChangeWithRollback,
} from "@/lib/workspace-structural-photo-persist";

describe("persistStructuralChangeWithRollback (DND-003)", () => {
  it("neatgriež UI, ja persist neizdodas", async () => {
    const apply = vi.fn();
    const rollback = vi.fn();
    const ok = await persistStructuralChangeWithRollback({
      persistenceEnabled: true,
      apply,
      rollback,
      persist: async () => false,
    });
    expect(apply).toHaveBeenCalledOnce();
    expect(rollback).toHaveBeenCalledOnce();
    expect(ok).toBe(false);
  });

  it("nesauc rollback, ja persist izdodas", async () => {
    const rollback = vi.fn();
    const ok = await persistStructuralChangeWithRollback({
      persistenceEnabled: true,
      apply: () => {},
      rollback,
      persist: async () => true,
    });
    expect(rollback).not.toHaveBeenCalled();
    expect(ok).toBe(true);
  });

  it("publicē gaidāmo kļūdas tekstu foto secībai", () => {
    expect(PHOTO_GROUPS_ORDER_PERSIST_ERROR).toMatch(/secību/);
  });
});