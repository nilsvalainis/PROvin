/**
 * Loģistikas admin rakstīšana: kabinets, saņemšana, dokumenti, šofera saites, izsoles avoti.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const auth = vi.hoisted(() => ({ hasAdmin: false, hasLogistics: false }));

vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: vi.fn(async () => (auth.hasAdmin ? { email: "admin@test.local" } : null)),
}));

vi.mock("@/lib/iriss-logistics-access", () => ({
  requireIrissLogisticsApi: async () =>
    auth.hasLogistics
      ? { ok: true, actor: { kind: "admin" as const } }
      : { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) },
  logisticsCabinetWriteForbidden: () => null,
  logisticsCabinetActorId: () => "admin",
  logisticsCabinetAccessQuery: () => ({ write: true, admin: true }),
  irissLogisticsScopeHeader: () => ({ "x-provin-access-scope": "logistics" }),
}));

vi.mock("@/lib/iriss-logistics-cabinet-store", () => ({
  listCabinetAccessRules: async () => [],
  listCabinetAudit: async () => [],
  removeCabinetAccessRule: vi.fn(async () => true),
  appendCabinetAudit: vi.fn(),
  upsertCabinetAccessRule: vi.fn(async () => ({ id: "rule-1" })),
  getCabinetDocument: async (id: string) => (id === "doc-1" ? { id, carId: "lo-1", section: "B", type: "pickup_pdf", deletedAt: "" } : null),
  softDeleteCabinetDocument: vi.fn(async () => ({ id: "doc-1", carId: "lo-1", section: "B", type: "pickup_pdf" })),
}));

vi.mock("@/lib/iriss-logistics-cabinet-access", () => ({
  evaluateCabinetAccess: () => true,
  isCabinetAccessDocKey: (v: unknown) => v === "pickup_pdf",
  isCabinetAccessRole: (v: unknown) => v === "editor",
}));

vi.mock("@/lib/iriss-logistics-cabinet", () => ({
  isCabinetSectionId: (v: unknown) => v === "B",
  isCabinetPickupStage: (v: unknown) => v === "planned",
}));

vi.mock("@/lib/staff-roles", () => ({ ENV_ADMIN_USER_ID: "env-admin" }));

vi.mock("@/lib/iriss-logistics-store", () => ({
  getLogisticsOrder: async (id: string) => (id === "lo-1" ? { id, status: "organize_pickup" } : null),
  listLogisticsAuctionSources: async () => [{ id: "src-1", name: "Copart", enabled: true }],
  setLogisticsAuctionSourceEnabled: vi.fn(async () => ({ id: "src-1", name: "Copart", enabled: false })),
  upsertLogisticsAuctionSource: vi.fn(async (s: unknown) => s),
  removeLogisticsAuctionSource: vi.fn(),
  getIrissLogisticsStorageState: () => ({ enabled: true, reason: "" }),
  writeLogisticsAuctionSources: vi.fn(),
  createLogisticsAuctionSource: vi.fn(),
}));

vi.mock("@/lib/iriss-logistics-cabinet-store", () => ({
  listCabinetAccessRules: async () => [],
  listCabinetAudit: async () => [],
  removeCabinetAccessRule: vi.fn(async () => true),
  appendCabinetAudit: vi.fn(),
  upsertCabinetAccessRule: vi.fn(async (rule: unknown) => rule),
  getCabinetDocument: async (id: string) =>
    id === "doc-1" ? { id, carId: "lo-1", section: "B", type: "pickup_pdf", deletedAt: "", title: "doc" } : null,
  softDeleteCabinetDocument: vi.fn(async () => ({ id: "doc-1", carId: "lo-1", section: "B", type: "pickup_pdf", title: "doc" })),
  upsertCabinetPickup: vi.fn(async (p: unknown) => p),
}));

vi.mock("@/lib/iriss-logistics-driver-link-store", () => ({
  createDriverLink: vi.fn(async () => ({ token: "tok_test", expiresAt: "2099-01-01" })),
  revokeDriverLinks: vi.fn(async () => 1),
}));

vi.mock("@/lib/iriss-logistics-driver-link", () => ({
  driverLinkPath: (t: string) => `/driver/${t}`,
  isDriverLinkBucket: (v: unknown) => v === "next",
  isCargoBucket: (v: unknown) => v === "next" || v === "after" || v === "none",
}));

vi.mock("@/lib/iriss-logistics-auction-sources", () => ({
  createLogisticsAuctionSource: vi.fn(),
  normalizeLogisticsAuctionSource: (x: unknown) => x,
}));

vi.mock("@/lib/iriss-logistics-geocode-server", () => ({
  geocodeLogisticsAddress: vi.fn(async () => ({ ok: true, cached: false, lat: 56.9, lng: 24.1 })),
  geocodeLogisticsAddressChoices: vi.fn(async () => ({ ok: true, cached: false, choices: [] })),
}));

import { POST as cabinetAccessPOST } from "@/app/api/admin/iriss-logistics/cabinet-access/route";
import { PATCH as pickupPATCH } from "@/app/api/admin/iriss-logistics/orders/[id]/pickup/route";
import { DELETE as documentDELETE } from "@/app/api/admin/iriss-logistics/documents/[id]/route";
import { POST as driverLinkPOST, DELETE as driverLinkDELETE } from "@/app/api/admin/iriss-logistics/driver-link/route";
import { PUT as auctionSourcesPUT } from "@/app/api/admin/iriss-logistics/auction-sources/route";
import { PATCH as auctionSourcePATCH } from "@/app/api/admin/iriss-logistics/auction-sources/[id]/route";
import { POST as geocodePOST } from "@/app/api/admin/iriss-logistics/geocode/route";

const orderCtx = (id: string) => ({ params: Promise.resolve({ id }) });

function json(method: string, body: unknown) {
  return new Request("http://localhost/", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

beforeEach(() => {
  auth.hasAdmin = false;
  auth.hasLogistics = false;
});

describe("POST /api/admin/iriss-logistics/cabinet-access", () => {
  it("bez admin sesijas 401", async () => {
    const res = await cabinetAccessPOST(json("POST", { section: "B", docType: "pickup_pdf", role: "editor" }));
    expect(res.status).toBe(401);
  });

  it("ar sesiju nederīga noteikuma 400", async () => {
    auth.hasAdmin = true;
    const res = await cabinetAccessPOST(json("POST", { section: "bad", docType: "pickup_pdf", role: "editor" }));
    expect(res.status).toBe(400);
  });

  it("ar sesiju derīga noteikuma 200", async () => {
    auth.hasAdmin = true;
    const res = await cabinetAccessPOST(json("POST", { section: "B", docType: "pickup_pdf", role: "editor", userId: "u1" }));
    expect(res.status).toBe(200);
  });
});

describe("Loģistikas kravas maršruti", () => {
  it("pickup PATCH bez loģistikas 401", async () => {
    const res = await pickupPATCH(json("PATCH", { stage: "planned" }), orderCtx("lo-1"));
    expect(res.status).toBe(401);
  });

  it("pickup PATCH nederīgs stage 400", async () => {
    auth.hasLogistics = true;
    const res = await pickupPATCH(json("PATCH", { stage: "nope" }), orderCtx("lo-1"));
    expect(res.status).toBe(400);
  });

  it("pickup PATCH 200", async () => {
    auth.hasLogistics = true;
    const res = await pickupPATCH(json("PATCH", { stage: "planned" }), orderCtx("lo-1"));
    expect(res.status).toBe(200);
  });

  it("document DELETE 200", async () => {
    auth.hasLogistics = true;
    const res = await documentDELETE(new Request("http://localhost/", { method: "DELETE" }), orderCtx("doc-1"));
    expect(res.status).toBe(200);
  });

  it("driver-link POST nederīgs bucket 400", async () => {
    auth.hasLogistics = true;
    const res = await driverLinkPOST(json("POST", { bucket: "none" }));
    expect(res.status).toBe(400);
  });

  it("driver-link POST 200", async () => {
    auth.hasLogistics = true;
    const res = await driverLinkPOST(json("POST", { bucket: "next" }));
    expect(res.status).toBe(200);
  });

  it("driver-link DELETE 200", async () => {
    auth.hasLogistics = true;
    const res = await driverLinkDELETE(json("DELETE", { bucket: "next" }));
    expect(res.status).toBe(200);
  });

  it("auction-sources PUT bez items 400", async () => {
    auth.hasLogistics = true;
    const res = await auctionSourcesPUT(json("PUT", {}));
    expect(res.status).toBe(400);
  });

  it("auction-source PATCH enabled 200", async () => {
    auth.hasLogistics = true;
    const res = await auctionSourcePATCH(json("PATCH", { enabled: false }), orderCtx("src-1"));
    expect(res.status).toBe(200);
  });

  it("geocode POST 200", async () => {
    auth.hasLogistics = true;
    const res = await geocodePOST(json("POST", { address: "Rīga" }));
    expect(res.status).toBe(200);
  });
});