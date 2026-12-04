import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import type { IrissSection } from "@/lib/staff-roles";

const state = vi.hoisted(() => ({
  actor: null as null | { kind: "admin"; name: string } | { kind: "staff"; user: { sections: IrissSection[] } },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/staff-auth", () => ({
  requireIrissSectionApi: async (section: IrissSection) => {
    const a = state.actor;
    if (!a) return { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
    if (a.kind === "staff" && !a.user.sections.includes(section)) {
      return { ok: false, response: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
    }
    return { ok: true, actor: a };
  },
}));
vi.mock("@/lib/traficom-fi-auto", () => ({ readTraficomFiRelayConfig: () => null, startTraficomFiLookup: async () => ({ ok: true, started: false, status: null }) }));
vi.mock("@/lib/traficom-fi-auto-store", () => ({ readTraficomFiAutoStatus: async () => null }));

import { GET } from "@/app/api/admin/vin-scan/traficom/route";

const VIN = "WBA00000000000001";

beforeEach(() => {
  state.actor = null;
});

describe("GET /api/admin/vin-scan/traficom", () => {
  it("staff ar VIN sadaļu drīkst", async () => {
    state.actor = { kind: "staff", user: { sections: ["vin"] } };
    const res = await GET(new Request(`http://localhost/api/admin/vin-scan/traficom?vin=${VIN}`));
    expect(res.status).toBe(200);
  });

  it("staff bez VIN sadaļas saņem 403", async () => {
    state.actor = { kind: "staff", user: { sections: ["logistika"] } };
    const res = await GET(new Request(`http://localhost/api/admin/vin-scan/traficom?vin=${VIN}`));
    expect(res.status).toBe(403);
  });

  it("bez sesijas saņem 401", async () => {
    const res = await GET(new Request(`http://localhost/api/admin/vin-scan/traficom?vin=${VIN}`));
    expect(res.status).toBe(401);
  });
});