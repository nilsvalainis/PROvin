/**
 * Klientu saites, konsultācijas, personāls, izmaksu limits, IRISS iestatījumi.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ hasSession: false }));

const STAFF_ID = "usr_abcdefgh12345678";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: vi.fn(async () => (auth.hasSession ? { email: "admin@test.local" } : null)),
}));

vi.mock("@/lib/client-link-crypto", () => ({ newClientLinkToken: () => "tok_test_safe" }));
vi.mock("@/lib/client-link", () => ({
  clientLinkAbsoluteUrl: () => "http://localhost:3040/r/tok",
  isSafeClientLinkToken: () => true,
  normalizeClientLinkAdminInput: (body: object) => {
    const b = body as { label?: string };
    if (!b.label?.trim()) return { error: "label_required" };
    return { label: b.label.trim() };
  },
}));
vi.mock("@/lib/client-link-store", () => ({
  createClientLink: vi.fn(async () => ({
    ok: true,
    record: { tokenHash: "a".repeat(64), expiresAt: "2099-01-01T00:00:00.000Z" },
  })),
  updateClientLink: vi.fn(async () => ({ ok: false, error: "not_found" })),
}));
vi.mock("@/lib/site-url", () => ({ getPublicSiteOrigin: () => "http://localhost:3040" }));

vi.mock("@/lib/staff-store", () => ({
  listStaffUsersPublic: vi.fn(async () => []),
  listStaffAudit: vi.fn(async () => []),
  readStaffAccessDoc: vi.fn(async () => ({ audit: [] })),
  inviteStaffUser: vi.fn(async () => ({
    ok: true,
    user: { id: STAFF_ID, email: "new@example.com", name: "Jauns" },
    token: "invite_tok",
  })),
  findStaffUserById: vi.fn(async (id: string) =>
    id === STAFF_ID ? { id, email: "new@example.com", name: "Jauns", sections: ["pasutijumi"] } : null,
  ),
  setStaffSections: vi.fn(async () => ({ id: STAFF_ID })),
}));

vi.mock("@/lib/staff-invite-email", () => ({ trySendStaffInviteEmail: vi.fn(async () => true) }));
vi.mock("@/lib/staff-auth", () => ({ envAdminDisplayName: () => "Admin" }));
vi.mock("@/lib/staff-roles", () => ({
  ENV_ADMIN_USER_ID: "env_admin",
  isStaffRole: (r: unknown) => r === "staff",
  normalizeStaffSections: (sections: unknown) => (Array.isArray(sections) && sections.length ? sections : []),
}));
vi.mock("@/lib/client-ip", () => ({ getClientIpFromRequest: () => "127.0.0.1" }));

vi.mock("@/lib/admin-costs-load", () => ({
  loadCostDashboard: vi.fn(async () => ({ dashboard: {}, alerts: [] })),
}));
vi.mock("@/lib/admin-costs-store", () => ({
  upsertCostLimit: vi.fn(),
  upsertCostSnapshot: vi.fn(),
}));

vi.mock("@/lib/iriss-tame-commission-store", () => ({
  readIrissTameCommissionSettings: vi.fn(async () => ({ percent: 5 })),
  writeIrissTameCommissionSettings: vi.fn(async (b: unknown) => b),
}));

import { POST as clientLinksPOST, PATCH as clientLinksPATCH } from "@/app/api/admin/client-links/route";
import { GET as staffGET, POST as staffPOST } from "@/app/api/admin/staff/users/route";
import { POST as staffIdPOST } from "@/app/api/admin/staff/users/[id]/route";
import { GET as izmaksasGET, PATCH as izmaksasPATCH } from "@/app/api/admin/izmaksas/route";
import { GET as irissSettingsGET, PUT as irissSettingsPUT } from "@/app/api/admin/iriss-settings/route";

function jsonReq(url: string, body: unknown, method = "POST") {
  return new Request(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

const staffCtx = { params: Promise.resolve({ id: STAFF_ID }) };

beforeEach(() => {
  auth.hasSession = false;
});

describe("client-links", () => {
  it("POST bez sesijas 401", async () => {
    const res = await clientLinksPOST(jsonReq("http://localhost/", { label: "Tests" }));
    expect(res.status).toBe(401);
  });

  it("POST ar sesiju bez label 400", async () => {
    auth.hasSession = true;
    const res = await clientLinksPOST(jsonReq("http://localhost/", {}));
    expect(res.status).toBe(400);
  });

  it("POST ar sesiju 200", async () => {
    auth.hasSession = true;
    const res = await clientLinksPOST(jsonReq("http://localhost/", { label: "Tests" }));
    expect(res.status).toBe(200);
  });

  it("PATCH bez sesijas 401", async () => {
    const res = await clientLinksPATCH(jsonReq("http://localhost/", { id: "a".repeat(64) }, "PATCH"));
    expect(res.status).toBe(401);
  });

  it("PATCH ar sesiju nederīgs id 400", async () => {
    auth.hasSession = true;
    const res = await clientLinksPATCH(jsonReq("http://localhost/", { id: "short" }, "PATCH"));
    expect(res.status).toBe(400);
  });
});

describe("staff users", () => {
  it("GET bez sesijas 401", async () => {
    const res = await staffGET();
    expect(res.status).toBe(401);
  });

  it("POST bez sesijas 401", async () => {
    const res = await staffPOST(jsonReq("http://localhost/", { name: "A", email: "a@example.com", sections: ["pasutijumi"] }));
    expect(res.status).toBe(401);
  });

  it("POST ar sesiju bez sadaļām 400", async () => {
    auth.hasSession = true;
    const res = await staffPOST(jsonReq("http://localhost/", { name: "A", email: "a@example.com", sections: [] }));
    expect(res.status).toBe(400);
  });

  it("POST ar sesiju uzaicinājums 200", async () => {
    auth.hasSession = true;
    const res = await staffPOST(
      jsonReq("http://localhost/", { name: "Jauns", email: "new@example.com", sections: ["pasutijumi"] }),
    );
    expect(res.status).toBe(200);
  });

  it("POST [id] bez sesijas 401", async () => {
    const res = await staffIdPOST(jsonReq("http://localhost/", { action: "set_sections", sections: ["pasutijumi"] }), staffCtx);
    expect(res.status).toBe(401);
  });

  it("POST [id] ar sesiju set_sections 200", async () => {
    auth.hasSession = true;
    const res = await staffIdPOST(
      jsonReq("http://localhost/", { action: "set_sections", sections: ["pasutijumi"] }),
      staffCtx,
    );
    expect(res.status).toBe(200);
  });
});

describe("izmaksas", () => {
  it("GET bez sesijas 401", async () => {
    const res = await izmaksasGET(new Request("http://localhost/"));
    expect(res.status).toBe(401);
  });

  it("PATCH bez sesijas 401", async () => {
    const res = await izmaksasPATCH(jsonReq("http://localhost/", { source: "anthropic" }, "PATCH"));
    expect(res.status).toBe(401);
  });

  it("PATCH ar sesiju unknown source 400", async () => {
    auth.hasSession = true;
    const res = await izmaksasPATCH(jsonReq("http://localhost/", { source: "nope", usd: 1 }, "PATCH"));
    expect(res.status).toBe(400);
  });
});

describe("iriss-settings", () => {
  it("GET bez sesijas 401", async () => {
    const res = await irissSettingsGET();
    expect(res.status).toBe(401);
  });

  it("PUT bez sesijas 401", async () => {
    const res = await irissSettingsPUT(jsonReq("http://localhost/", { percent: 3 }, "PUT"));
    expect(res.status).toBe(401);
  });

  it("PUT ar sesiju 200", async () => {
    auth.hasSession = true;
    const res = await irissSettingsPUT(jsonReq("http://localhost/", { percent: 3 }, "PUT"));
    expect(res.status).toBe(200);
  });
});