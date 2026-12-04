import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IrissSection } from "@/lib/staff-roles";

const state = vi.hoisted(() => ({
  actor: null as
    | null
    | { kind: "admin"; name: string }
    | { kind: "staff"; user: { name: string; sections: IrissSection[] } },
  restoreCalls: 0,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/staff-auth", () => ({
  getAdminOrStaffActor: async () => state.actor,
  isWaybillOnlyActor: (a: NonNullable<typeof state.actor>) =>
    a.kind === "staff" && a.user.sections.length === 1 && a.user.sections[0] === "pavadzimes",
}));
vi.mock("@/lib/admin-auth", () => ({ adminActorLabel: () => "Nils" }));
vi.mock("@/lib/admin-change-history-store", () => ({
  listAdminChangeHistory: async () => [],
  loadAdminChangeSnapshot: async () => null,
}));
vi.mock("@/lib/iriss-pasutijumi-store", () => ({ readIrissPasutijums: async () => null, writeIrissPasutijums: async () => ({ ok: false }) }));
vi.mock("@/lib/iriss-pavadzimes-store", () => ({
  restoreIrissPavadzimeSnapshot: async () => {
    state.restoreCalls += 1;
    return null;
  },
}));

import { POST } from "@/app/api/admin/change-history/route";

const body = { kind: "iriss-waybill", recordId: "p02801", entryId: "e1" };

beforeEach(() => {
  state.actor = null;
  state.restoreCalls = 0;
});

describe("POST /api/admin/change-history auth secība", () => {
  it("bez aktora 401 un nelasa JSON", async () => {
    const req = new Request("http://localhost/api/admin/change-history", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const jsonSpy = vi.spyOn(req, "json");
    const res = await POST(req);
    expect(res.status).toBe(401);
    expect(jsonSpy).not.toHaveBeenCalled();
    expect(state.restoreCalls).toBe(0);
  });

  it("partneris (tikai pavadzīmes) 403 pirms atjaunošanas", async () => {
    state.actor = { kind: "staff", user: { name: "Partneris", sections: ["pavadzimes"] } };
    const res = await POST(
      new Request("http://localhost/api/admin/change-history", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
    expect(res.status).toBe(403);
    expect(state.restoreCalls).toBe(0);
  });
});