/**
 * IRISS pavadzīmes: augšupielāde un dzīves cikla darbības (staff auth, mock krātuve).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import type { IrissSection } from "@/lib/staff-roles";

const state = vi.hoisted(() => ({
  actor: null as null | { kind: "admin"; name: string },
}));

vi.mock("@/lib/staff-auth", () => ({
  requireIrissSectionApi: async (_section: IrissSection) => {
    if (!state.actor) return { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
    return { ok: true, actor: state.actor };
  },
  requireAdminOnlyApi: async () => {
    if (!state.actor) return { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
    return { ok: true, actor: state.actor };
  },
  isWaybillOnlyActor: () => false,
  waybillOnlyForbidden: () => NextResponse.json({ error: "forbidden" }, { status: 403 }),
}));

vi.mock("@/lib/iriss-pavadzimes-list", () => ({
  canSeeWaybillOrders: () => true,
  loadIrissPavadzimesPageData: async () => ({ rows: [], pendingParse: 0 }),
}));

vi.mock("@/lib/iriss-pavadzimes-store", () => ({
  uploadIrissPavadzime: vi.fn(async () => ({ id: "wb_test_1", number: "P99999", source: "upload", brandModel: "", plate: "", vin: "" })),
  getIrissPavadzime: async (id: string) => (id === "wb_test_1" ? { id, number: "", plate: "", brandModel: "", vin: "" } : null),
  deleteIrissPavadzime: vi.fn(async () => ({ ok: true, removed: { id: "wb_test_1" } })),
}));

vi.mock("@/lib/iriss-waybill-dropbox", () => ({ saveWaybillBytesToDropbox: vi.fn(async () => ({ ok: true })) }));

vi.mock("@/lib/iriss-pavadzimes-lifecycle", () => ({ computeWaybillLifecycles: () => new Map() }));
vi.mock("@/lib/iriss-waybill-csdd-plates-store", () => ({ readCsddPlatesDocSafe: async () => ({ plates: {} }) }));
vi.mock("@/lib/iriss-waybill-plates", () => ({ waybillWithdrawn: () => true }));
vi.mock("@/lib/iriss-pavadzimes-delete", () => ({ waybillDeleteBlocked: () => false }));
vi.mock("@/lib/admin-change-history-store", () => ({ recordAdminChangeHistory: vi.fn(() => Promise.resolve()) }));
vi.mock("@/lib/admin-change-history", () => ({ snapshotIrissWaybill: () => ({}) }));
vi.mock("@/lib/iriss-waybill-requests", () => ({ pendingWaybillRequestForPlate: () => null }));
vi.mock("@/lib/iriss-waybill-requests-store", () => ({ readWaybillRequestsDoc: async () => ({ requests: [] }), queueWaybillStop: vi.fn() }));
vi.mock("@/lib/iriss-waybill-stop", () => ({
  decideWaybillStop: () => ({ action: "not_active" }),
  isWaybillCsddNo: () => false,
  normalizeWaybillCsddNo: (n: string) => n,
}));
vi.mock("@/lib/iriss-aivars-wake", () => ({ wakeAivars: vi.fn() }));

vi.mock("next/server", async (importOriginal) => {
  const orig = await importOriginal<typeof import("next/server")>();
  return { ...orig, after: (fn: () => void | Promise<void>) => void fn() };
});

import { POST as uploadPOST } from "@/app/api/admin/iriss-pavadzimes/upload/route";
import { POST as pavadzimePOST, DELETE as pavadzimeDELETE } from "@/app/api/admin/iriss-pavadzimes/[id]/route";

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  state.actor = null;
});

describe("POST /api/admin/iriss-pavadzimes/upload", () => {
  it("bez piekļuves 401", async () => {
    const fd = new FormData();
    fd.set("file", new File(["%PDF"], "test.pdf", { type: "application/pdf" }));
    const res = await uploadPOST(new Request("http://localhost/", { method: "POST", body: fd }));
    expect(res.status).toBe(401);
  });

  it("ar admin bez faila 400", async () => {
    state.actor = { kind: "admin", name: "Admin" };
    const res = await uploadPOST(new Request("http://localhost/", { method: "POST", body: new FormData() }));
    expect(res.status).toBe(400);
  });

  it("ar admin un pdf 200", async () => {
    state.actor = { kind: "admin", name: "Admin" };
    const fd = new FormData();
    fd.set("file", new File(["%PDF-1.4"], "pavadzime.pdf", { type: "application/pdf" }));
    const res = await uploadPOST(new Request("http://localhost/", { method: "POST", body: fd }));
    expect(res.status).toBe(200);
  });
});

describe("POST/DELETE /api/admin/iriss-pavadzimes/[id]", () => {
  it("POST stop bez auth 401", async () => {
    const res = await pavadzimePOST(
      new Request("http://localhost/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "stop" }) }),
      ctx("wb_test_1"),
    );
    expect(res.status).toBe(401);
  });

  it("POST stop nederīgs id 400", async () => {
    state.actor = { kind: "admin", name: "Admin" };
    const res = await pavadzimePOST(
      new Request("http://localhost/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "stop" }) }),
      ctx("!!"),
    );
    expect(res.status).toBe(400);
  });

  it("DELETE bez auth 401", async () => {
    const res = await pavadzimeDELETE(new Request("http://localhost/", { method: "DELETE" }), ctx("wb_test_1"));
    expect(res.status).toBe(401);
  });

  it("DELETE ar admin 200", async () => {
    state.actor = { kind: "admin", name: "Admin" };
    const res = await pavadzimeDELETE(new Request("http://localhost/", { method: "DELETE" }), ctx("wb_test_1"));
    expect(res.status).toBe(200);
  });
});