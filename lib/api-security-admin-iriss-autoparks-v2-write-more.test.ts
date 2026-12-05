/**
 * Autoparks v2 rakstīšanas maršruti: statuss, jauns auto, iegāde/izdevumi.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import { emptyCarV2 } from "@/lib/iriss-autoparks-v2";

const access = vi.hoisted(() => ({ ok: true }));

const car = { id: "ap-test-1", make: "Volvo", model: "V60", year: "2015", status: "prep_waiting" as const };

vi.mock("@/lib/iriss-autoparks-v2-access", () => ({
  requireAutoparksV2Api: async () =>
    access.ok
      ? { ok: true, perms: { summas: true }, actorId: "admin", actorName: "Admin" }
      : { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) },
  autoparksV2Json: (body: unknown, status = 200) => NextResponse.json(body, { status }),
}));

vi.mock("@/lib/iriss-autoparks-v2-store", () => ({
  readAutoparksV2Car: async (id: string) => (id === "ap-test-1" ? { car, v2: emptyCarV2() } : null),
  updateCarV2: vi.fn(async () => emptyCarV2()),
  readAutoparksV2State: async () => ({ cars: {} }),
  changeAutoparksStatusV2: vi.fn(async () => ({ ok: true, status: "prep_waiting", historyId: "h1" })),
  restoreAutoparksCarV2: vi.fn(),
  undoAutoparksStatusV2: vi.fn(),
}));

vi.mock("@/lib/iriss-autoparks-store", () => ({
  readAutoparksState: async () => ({ cars: [car] }),
  createAutoparksCarDedup: vi.fn(async () => ({ car, created: true, matchedBy: null })),
}));

vi.mock("@/lib/iriss-autoparks", async (importOriginal) => {
  const orig = await importOriginal<typeof import("@/lib/iriss-autoparks")>();
  return { ...orig, isAutoparksOwner: () => true };
});

vi.mock("@/lib/iriss-autoparks-v2-list", () => ({ autoparksV2ListRows: () => [] }));
vi.mock("@/lib/iriss-autoparks-transit", () => ({ carIdsWithActiveLogistics: () => [], findActiveOrderForVin: () => null }));
vi.mock("@/lib/iriss-logistics-store", () => ({ listLogisticsOrders: async () => [] }));
vi.mock("@/lib/iriss-logistics-archive", () => ({ isLogisticsOrderActive: () => false }));
vi.mock("@/lib/iriss-autoparks-dropbox-sync", () => ({ linkAutoparksCarToDropbox: vi.fn() }));
vi.mock("@/lib/iriss-autoparks-v2-format", () => ({ parseEurInput: () => 100 }));
vi.mock("@/lib/iriss-autoparks-v2-iegade", () => ({
  autoparksV2IegadeView: vi.fn(),
  refreshAutoparksV2Vat: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => {
  const orig = await importOriginal<typeof import("next/server")>();
  return { ...orig, after: (fn: () => void | Promise<void>) => void fn() };
});

import { POST as statussPOST } from "@/app/api/admin/iriss-autoparks-v2/pamatdati/[id]/statuss/route";
import { POST as pamatdatiPOST } from "@/app/api/admin/iriss-autoparks-v2/pamatdati/route";
import { PATCH as iegadePATCH } from "@/app/api/admin/iriss-autoparks-v2/iegade/[id]/route";
import { PATCH as izdevumiPATCH } from "@/app/api/admin/iriss-autoparks-v2/izdevumi/[id]/route";

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

function json(body: unknown) {
  return new Request("http://localhost/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

beforeEach(() => {
  access.ok = true;
});

describe("Autoparks v2 write maršruti", () => {
  it("statuss bez tiesībām 401", async () => {
    access.ok = false;
    const res = await statussPOST(json({ status: "prep_waiting" }), ctx("ap-test-1"));
    expect(res.status).toBe(401);
  });

  it("statuss nederīgs JSON 400", async () => {
    const res = await statussPOST(new Request("http://localhost/", { method: "POST", body: "x" }), ctx("ap-test-1"));
    expect(res.status).toBe(400);
  });

  it("statuss derīgs 200", async () => {
    const res = await statussPOST(json({ status: "prep_waiting" }), ctx("ap-test-1"));
    expect(res.status).toBe(200);
  });

  it("pamatdati POST bez auto datiem 400", async () => {
    const res = await pamatdatiPOST(json({}));
    expect(res.status).toBe(400);
  });

  it("pamatdati POST ar marku 200", async () => {
    const res = await pamatdatiPOST(json({ make: "Volvo", model: "V60" }));
    expect(res.status).toBe(200);
  });

  it("iegade PATCH bez auto 404", async () => {
    const res = await iegadePATCH(json({ auction: "test" }), ctx("missing"));
    expect(res.status).toBe(404);
  });

  it("izdevumi PATCH bez auto 404", async () => {
    const res = await izdevumiPATCH(json({ text: "Riepas" }), ctx("missing"));
    expect(res.status).toBe(404);
  });
});