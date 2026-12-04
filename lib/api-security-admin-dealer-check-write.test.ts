/**
 * /api/admin/dealer-check: auth un agrīna validācija (bez OneAuto zvana).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ hasSession: false }));

vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: vi.fn(async () => (auth.hasSession ? { email: "admin@test.local" } : null)),
}));

vi.mock("@/lib/oneauto-api", () => ({ getOneautoApiConfig: vi.fn(() => null) }));

vi.mock("@/lib/dealer-check-actor", () => ({ currentDealerCheckCreatorId: async () => "admin@test.local" }));

vi.mock("@/lib/dealer-check-store", () => ({
  listDealerCheckEntries: async () => [],
  readDealerCheckLedgerMonth: async () => ({ chargedCents: 0, capCents: 10000 }),
  readOwnedDealerCheck: async () => null,
  readDealerCheckByVin: async () => null,
  patchDealerCheck: vi.fn(),
  deleteDealerCheck: vi.fn(),
}));

vi.mock("@/lib/dealer-check-run", () => ({ runDealerCheck: vi.fn(), generateDealerCheckComments: vi.fn() }));

vi.mock("@/lib/dealer-check-history", () => ({
  dealerCheckListToCsv: () => "",
  dealerCheckVisibleTo: () => true,
  filterDealerCheckList: (x: unknown[]) => x,
  parseDealerCheckCsddSnapshot: () => null,
}));

vi.mock("@/lib/dealer-check", () => ({
  dealerCheckHasHttp206: () => false,
  formatDealerCheckLedgerBar: () => "",
  isDealerCheckTemplateId: () => false,
  isSafeDealerCheckId: (id: string) => /^dc_[a-z0-9]{6,40}$/.test(id),
  parseDealerCheckSearchVin: (v: string | null) => v ?? "",
}));

import { GET, POST, PATCH, DELETE } from "@/app/api/admin/dealer-check/route";

function jsonReq(body: unknown, method: string) {
  return new Request("http://localhost/api/admin/dealer-check", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  auth.hasSession = false;
});

describe("/api/admin/dealer-check", () => {
  it("GET bez sesijas 401", async () => {
    const res = await GET(new Request("http://localhost/api/admin/dealer-check"));
    expect(res.status).toBe(401);
  });

  it("POST bez sesijas 401", async () => {
    const res = await POST(jsonReq({ vin: "WBAFF41030L065449" }, "POST"));
    expect(res.status).toBe(401);
  });

  it("POST ar sesiju bez OneAuto 503", async () => {
    auth.hasSession = true;
    const res = await POST(jsonReq({ vin: "WBAFF41030L065449" }, "POST"));
    expect(res.status).toBe(503);
  });

  it("POST ar sesiju nederīgs JSON 400 (ja OneAuto konfigurēts)", async () => {
    const { getOneautoApiConfig } = await import("@/lib/oneauto-api");
    vi.mocked(getOneautoApiConfig).mockReturnValue({ apiKey: "test", baseUrl: "https://example.test" } as never);
    auth.hasSession = true;
    const res = await POST(
      new Request("http://localhost/api/admin/dealer-check", { method: "POST", body: "not-json" }),
    );
    expect(res.status).toBe(400);
  });

  it("PATCH ar sesiju bez id 400", async () => {
    auth.hasSession = true;
    const res = await PATCH(jsonReq({}, "PATCH"));
    expect(res.status).toBe(400);
  });

  it("DELETE ar sesiju bez id 400", async () => {
    auth.hasSession = true;
    const res = await DELETE(jsonReq({}, "DELETE"));
    expect(res.status).toBe(400);
  });

  it("GET ar sesiju 200", async () => {
    auth.hasSession = true;
    const res = await GET(new Request("http://localhost/api/admin/dealer-check"));
    expect(res.status).toBe(200);
  });
});