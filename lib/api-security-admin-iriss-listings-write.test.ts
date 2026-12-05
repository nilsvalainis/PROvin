/**
 * IRISS sludinājumi: dismiss PATCH.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const state = vi.hoisted(() => ({ ok: false }));

vi.mock("@/lib/staff-auth", () => ({
  requireIrissSectionApi: async () =>
    state.ok
      ? { ok: true, actor: { kind: "admin" as const, name: "Admin" } }
      : { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) },
}));

vi.mock("@/lib/iriss-listings-aggregate-store", () => ({
  readIrissListingsDismissed: async () => ({ version: 1, updatedAt: "", entries: [] }),
  writeIrissListingsDismissed: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@/lib/iriss-listings-dismiss", () => ({
  parseDismissPatches: (body: unknown) => {
    if (body && typeof body === "object" && Array.isArray((body as { patches?: unknown }).patches)) {
      return (body as { patches: unknown[] }).patches;
    }
    return [];
  },
  applyListingDismissPatches: (entries: unknown[], patches: unknown[]) => [...entries, ...patches],
}));

import { PATCH } from "@/app/api/admin/iriss-listings/dismiss/route";

beforeEach(() => {
  state.ok = false;
});

describe("PATCH /api/admin/iriss-listings/dismiss", () => {
  it("bez piekļuves 401", async () => {
    const res = await PATCH(
      new Request("http://localhost/", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patches: [{ listingId: "l1", dismissed: true }] }),
      }),
    );
    expect(res.status).toBe(401);
  });

  it("ar piekļuvi tukšs patches 400", async () => {
    state.ok = true;
    const res = await PATCH(
      new Request("http://localhost/", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(res.status).toBe(400);
  });

  it("ar piekļuvi derīgs patches 200", async () => {
    state.ok = true;
    const res = await PATCH(
      new Request("http://localhost/", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patches: [{ listingId: "l1", dismissed: true }] }),
      }),
    );
    expect(res.status).toBe(200);
  });
});