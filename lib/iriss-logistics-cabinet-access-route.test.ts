import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import type { IrissSection } from "@/lib/staff-roles";

const state = vi.hoisted(() => ({
  actor: null as null | { kind: "admin"; name: string } | { kind: "staff"; user: { sections: IrissSection[] } },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/iriss-logistics-access", () => ({
  requireIrissLogisticsApi: async () => {
    const a = state.actor;
    if (!a) {
      return {
        ok: false,
        response: NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "x-provin-access-scope": "iriss-logistics" } }),
      };
    }
    const logistics =
      a.kind === "admin" || a.user.sections.some((s) => s === "logistika" || s === "gramatvede" || s === "serviss");
    if (!logistics) {
      return {
        ok: false,
        response: NextResponse.json({ error: "forbidden" }, { status: 403, headers: { "x-provin-access-scope": "iriss-logistics" } }),
      };
    }
    return { ok: true, actor: a };
  },
}));
vi.mock("@/lib/iriss-logistics-cabinet-store", () => ({
  listCabinetAccessRules: async () => [],
  listCabinetAudit: async () => [],
  removeCabinetAccessRule: async () => true,
  upsertCabinetAccessRule: async () => ({ id: "r1", carId: "", section: "", docType: "", allow: true }),
  appendCabinetAudit: async () => undefined,
}));

import { GET } from "@/app/api/admin/iriss-logistics/cabinet-access/route";

beforeEach(() => {
  state.actor = null;
});

describe("GET /api/admin/iriss-logistics/cabinet-access", () => {
  it("staff ar loģistiku drīkst", async () => {
    state.actor = { kind: "staff", user: { sections: ["logistika"] } };
    const res = await GET();
    expect(res.status).toBe(200);
  });

  it("staff bez loģistikas saņem 403", async () => {
    state.actor = { kind: "staff", user: { sections: ["vin"] } };
    const res = await GET();
    expect(res.status).toBe(403);
  });

  it("bez sesijas saņem 401", async () => {
    const res = await GET();
    expect(res.status).toBe(401);
  });
});