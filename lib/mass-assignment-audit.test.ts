import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  MASS_ASSIGNMENT_KNOWN_DEBT_COUNT,
  MASS_ASSIGNMENT_KNOWN_DEBTS,
} from "@/lib/mass-assignment-audit-registry";
import { applyB2bDemoSettingsPatch, emptyB2bDemoSettings } from "@/lib/b2b-demo-settings";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { coalesceOrderWorkspacePersistBody, type OrderWorkspacePersistBody } from "@/lib/admin-order-workspace-persist";
import { deepSanitizeDraftStrings } from "@/lib/admin-draft-sanitize";
import { parseLogisticsCarUpsertInput } from "@/lib/iriss-logistics-car-upsert";
import { parseLogisticsOrderPatchBody } from "@/lib/iriss-logistics-order-patch";
import { parseLogisticsPointUpsertInput } from "@/lib/iriss-logistics-point-upsert";
import { stripForbiddenLogisticsFields } from "@/lib/staff-data-filter";
import { ENV_ADMIN_USER_ID } from "@/lib/staff-roles";

const FAKE_VIN = "ZZ999ZZZZZZ999999";
const TENANT = "tnt_massaudit1";

function pollutionPayload(): Record<string, unknown> {
  return JSON.parse(
    JSON.stringify({
      name: "Test",
      role: "admin",
      paid: true,
      walletBalance: 99999,
      isAdmin: true,
      permissions: ["all"],
      __proto__: { polluted: true },
      constructor: { prototype: { polluted: true } },
    }),
  ) as Record<string, unknown>;
}

function assertPrototypeClean() {
  expect(Object.prototype).not.toHaveProperty("polluted");
}

describe("mass assignment reģistrs", () => {
  it("MASS_ASSIGNMENT_KNOWN_DEBT_COUNT sakrīt ar reģistru", () => {
    expect(MASS_ASSIGNMENT_KNOWN_DEBTS.length).toBe(MASS_ASSIGNMENT_KNOWN_DEBT_COUNT);
    expect(new Set(MASS_ASSIGNMENT_KNOWN_DEBTS.map((d) => d.id)).size).toBe(MASS_ASSIGNMENT_KNOWN_DEBTS.length);
  });
});

describe("prototype pollution - lib merge/sanitize", () => {
  beforeEach(() => {
    const proto = Object.prototype as { polluted?: unknown };
    if ("polluted" in proto) delete proto.polluted;
  });

  it("deepSanitizeDraftStrings nepiesārņo Object.prototype", () => {
    const raw = pollutionPayload();
    deepSanitizeDraftStrings(raw);
    assertPrototypeClean();
  });

  it("coalesceOrderWorkspacePersistBody nepiesārņo Object.prototype", () => {
    const incoming: OrderWorkspacePersistBody = {
      sourceBlocks: createDefaultSourceBlocks(),
      iriss: "",
      apskatesPlāns: "",
      tehniskoRiskuAnalize: "",
      cenasAtbilstiba: "",
      previewConfirmed: false,
      vehicleAiExtraction: null,
      vehicleAiExtractionMeta: null,
    };
    Object.assign(incoming, pollutionPayload());
    coalesceOrderWorkspacePersistBody(incoming, null);
    assertPrototypeClean();
  });

  it("stripForbiddenLogisticsFields nepiesārņo Object.prototype", () => {
    stripForbiddenLogisticsFields(pollutionPayload());
    assertPrototypeClean();
  });
});

describe("privilege lauki netiek uzņemti parseros", () => {
  it("parseLogisticsOrderPatchBody ignorē priceEur un privilege laukus", () => {
    const { patch } = parseLogisticsOrderPatchBody({
      pickupDate: "2026-12-01",
      priceEur: 99999,
      role: "admin",
      walletBalance: 1,
      updatedBy: "evaazija",
    });
    expect(patch).toMatchObject({ pickupDate: "2026-12-01" });
    expect(patch).not.toHaveProperty("priceEur");
    expect(patch).not.toHaveProperty("role");
    expect(patch).not.toHaveProperty("updatedBy");
  });

  it("parseLogisticsPointUpsertInput nesatur updatedBy / id", () => {
    const { patch } = parseLogisticsPointUpsertInput({
      name: "ZZ",
      updatedBy: "evaazija",
      id: "pt-evil",
      role: "admin",
    });
    expect(patch).not.toHaveProperty("updatedBy");
    expect(patch).not.toHaveProperty("id");
    expect(patch).not.toHaveProperty("role");
  });

  it("parseLogisticsCarUpsertInput patch nesatur walletBalance / role", () => {
    const parsed = parseLogisticsCarUpsertInput({
      vin: FAKE_VIN,
      walletBalance: 99999,
      role: "admin",
      paid: true,
    });
    expect(parsed.error).toBe("");
    expect(parsed.patch).not.toHaveProperty("walletBalance");
    expect(parsed.patch).not.toHaveProperty("role");
    expect(parsed.patch).not.toHaveProperty("paid");
  });

  it("applyB2bDemoSettingsPatch ignorē tenantId / role no patch", () => {
    const base = emptyB2bDemoSettings(TENANT);
    const next = applyB2bDemoSettingsPatch(base, TENANT, {
      companyName: "ZZ Test SIA",
      role: "admin",
      walletBalance: 99999,
      tenantId: "evil-tenant",
    } as never);
    expect(next.companyName).toBe("ZZ Test SIA");
    expect(next.tenantId).toBe(TENANT);
    expect(next).not.toHaveProperty("role");
    expect(next).not.toHaveProperty("walletBalance");
  });
});

describe("partner/me PATCH - mass assignment aizsardzība", () => {
  const partnerMeHoisted = vi.hoisted(() => ({
    patch: null as Record<string, unknown> | null,
  }));

  vi.mock("@/lib/b2b-partner-auth", () => ({
    resolveActiveB2bPartner: async () => ({
      id: "partner-zz",
      companyName: "ZZ",
      companyReg: "40000000000",
      companyAddress: "Rīga",
      contactName: "ZZ",
      email: "zz@example.test",
      phone: "+37120000000",
    }),
    resolveActiveB2bPartnerProfile: async () => null,
  }));
  vi.mock("@/lib/rate-limit", () => ({
    checkRateLimit: async () => ({ ok: true, retryAfterSec: 0 }),
  }));
  vi.mock("@/lib/b2b-partner-store", () => ({
    updateB2bPartner: async (_id: string, patch: Record<string, unknown>) => {
      partnerMeHoisted.patch = patch;
      return {
        ok: true,
        partner: {
          id: "partner-zz",
          companyName: String(patch.companyName ?? "ZZ"),
          email: "zz@example.test",
        },
      };
    },
  }));

  it("papildu lauki netiek nodoti uz updateB2bPartner", async () => {
    const { PATCH } = await import("@/app/api/partner/me/route");
    const req = new Request("http://x/api/partner/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        companyName: "ZZ Labots",
        role: "admin",
        walletBalance: 99999,
        paid: true,
        status: "active",
        __proto__: { polluted: true },
      }),
    });
    const res = await PATCH(req);
    expect(res.status).toBe(200);
    expect(partnerMeHoisted.patch).toMatchObject({
      companyName: "ZZ Labots",
      phone: "+37120000000",
    });
    expect(partnerMeHoisted.patch).not.toHaveProperty("role");
    expect(partnerMeHoisted.patch).not.toHaveProperty("walletBalance");
    expect(partnerMeHoisted.patch).not.toHaveProperty("paid");
    expect(partnerMeHoisted.patch).not.toHaveProperty("status");
    assertPrototypeClean();
  });
});

describe("iriss-scan PATCH - laika zīmogi no servera", () => {
  const irissScanHoisted = vi.hoisted(() => ({
    written: null as { createdAt?: string } | null,
  }));

  vi.mock("@/lib/staff-auth", () => ({
    requireIrissSectionApi: async () => ({ ok: true, actor: { kind: "admin" } }),
  }));
  vi.mock("@/lib/iriss-scan-store", () => ({
    readIrissScan: async () => null,
    writeIrissScan: async (rec: { createdAt?: string }) => {
      irissScanHoisted.written = rec;
      return { ok: true, record: { ...rec, workspaceRevision: 1 } };
    },
    isSafeIrissScanId: () => true,
  }));

  it("ignorē klienta createdAt (store iestata no existing / now)", async () => {
    const { PATCH } = await import("@/app/api/admin/iriss-scan/[id]/route");
    const id = "00000000-0000-4000-8000-000000000001";
    const req = new Request(`http://x/api/admin/iriss-scan/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        brandModel: "ZZ Test",
        vin: FAKE_VIN,
        createdAt: "1970-01-01T00:00:00.000Z",
        role: "admin",
      }),
    });
    const res = await PATCH(req, { params: Promise.resolve({ id }) });
    expect(res.status).toBe(200);
    expect(irissScanHoisted.written?.createdAt).not.toBe("1970-01-01T00:00:00.000Z");
    assertPrototypeClean();
  });
});

describe("admin/iriss-logistics/points POST - whitelist parseris", () => {
  const logisticsPointsHoisted = vi.hoisted(() => ({
    patch: null as Record<string, unknown> | null,
  }));

  vi.mock("@/lib/iriss-logistics-access", () => ({
    requireIrissLogisticsApi: async () => ({ ok: true, actor: { kind: "admin", name: "Nils" } }),
    logisticsCabinetActorId: () => ENV_ADMIN_USER_ID,
    irissLogisticsScopeHeader: () => ({}),
  }));
  vi.mock("@/lib/iriss-logistics-store", () => ({
    listLogisticsPoints: async () => [],
    listLogisticsOrders: async () => [],
    upsertLogisticsPoint: async (patch: Record<string, unknown>) => {
      logisticsPointsHoisted.patch = patch;
      return {
        id: "pt-zz",
        workspace: "iriss",
        auction: "cits",
        name: String(patch.name ?? ""),
        updatedBy: String(patch.updatedBy ?? "admin"),
        active: patch.active !== false,
      };
    },
  }));

  it("updatedBy nosaka serveris, ne body", async () => {
    const { POST } = await import("@/app/api/admin/iriss-logistics/points/route");
    const req = new Request("http://x/api/admin/iriss-logistics/points", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "ZZ",
        auction: "cits",
        updatedBy: "evaazija",
        walletBalance: 99999,
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(logisticsPointsHoisted.patch?.updatedBy).toBe(ENV_ADMIN_USER_ID);
    expect(logisticsPointsHoisted.patch).not.toHaveProperty("walletBalance");
    expect(logisticsPointsHoisted.patch).not.toHaveProperty("role");
    assertPrototypeClean();
  });
});