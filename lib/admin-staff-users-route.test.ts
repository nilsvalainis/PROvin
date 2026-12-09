import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const state = vi.hoisted(() => ({ admin: false, staff: false }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/staff-auth", () => ({
  requireAdminOnlyApi: async () => {
    if (state.admin) return { ok: true, actor: { kind: "admin", name: "Nils" } };
    if (state.staff) return { ok: false, response: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
    return { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  },
  envAdminDisplayName: () => "Nils",
}));
vi.mock("@/lib/staff-store", () => ({
  listStaffUsersPublic: async () => [],
  listStaffAudit: async () => [],
  readStaffAccessDoc: async () => ({ audit: [] }),
}));

import { GET } from "@/app/api/admin/staff/users/route";

beforeEach(() => {
  state.admin = false;
  state.staff = false;
});

describe("GET /api/admin/staff/users", () => {
  it("tikai administrators", async () => {
    state.admin = true;
    expect((await GET()).status).toBe(200);
  });

  it("staff saņem 403", async () => {
    state.staff = true;
    expect((await GET()).status).toBe(403);
  });

  it("bez sesijas 401", async () => {
    expect((await GET()).status).toBe(401);
  });
});