/**
 * Eksporta API maršruti: sesija un lomas (mock, bez prod datiem).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import { emptyAdVisitDoc } from "@/lib/admin-ad-visits";
import { DEALER_CHECK_OWNER_ID, type DealerCheckHistoryEntry } from "@/lib/dealer-check-history";
import type { IrissSection } from "@/lib/staff-roles";

vi.mock("server-only", () => ({}));

type IrissActor =
  | { kind: "admin"; name: string }
  | { kind: "staff"; user: { id: string; sections: IrissSection[] } };

const auth = vi.hoisted(() => ({
  adminSession: true as boolean,
  irissActor: { kind: "admin", name: "admin" } as IrissActor | null,
  dealerEntries: [] as DealerCheckHistoryEntry[],
}));

vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: async () => auth.adminSession,
}));

vi.mock("@/lib/staff-auth", () => ({
  requireIrissSectionApi: async (section: IrissSection) => {
    const a = auth.irissActor;
    if (!a) return { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
    if (a.kind === "staff" && !a.user.sections.includes(section)) {
      return { ok: false, response: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
    }
    return { ok: true, actor: a };
  },
}));

vi.mock("@/lib/admin-orders-backup", () => ({
  buildOrdersBackupJsonString: async () => '{"version":1}',
  buildOrdersBackupZipBuffer: async () => Buffer.from("PK"),
  ordersBackupFilename: (ext: string) => `provin-orders-backup-2099-01-01.${ext}`,
}));

vi.mock("@/lib/dealer-check-actor", () => ({
  currentDealerCheckCreatorId: async () => "env-admin",
}));

vi.mock("@/lib/dealer-check-store", () => ({
  listDealerCheckEntries: async () => auth.dealerEntries,
  readDealerCheckLedgerMonth: async () => ({}),
}));

vi.mock("@/lib/dealer-check", async (importOriginal) => {
  const orig = await importOriginal<typeof import("@/lib/dealer-check")>();
  return {
    ...orig,
    formatDealerCheckLedgerBar: () => "",
  };
});

vi.mock("@/lib/admin-orders", () => ({
  listAdminOrders: async () => ({ rows: [] }),
}));

vi.mock("@/lib/admin-order-amount-filter", () => ({
  filterAdminOrdersForDashboard: (rows: unknown[]) => rows,
}));

vi.mock("@/lib/admin-ad-spend-store", () => ({
  readAdSpendRows: async () => [],
}));

vi.mock("@/lib/admin-ad-visit-store", () => ({
  readAdVisitDoc: async () => emptyAdVisitDoc(),
}));

vi.mock("@/lib/admin-iriss-pasutijumi-backup", () => ({
  buildIrissOrdersBackupJsonString: async () => '{"version":1}',
  buildIrissOrdersBackupZipBuffer: async () => Buffer.from("PK"),
  buildIrissPasutijumiListPdfBuffer: async () => new Uint8Array([37, 80, 68, 70]),
  irissOrdersBackupFilename: (ext: string) => `provin-iriss-pasutijumi-backup-2099-01-01.${ext}`,
}));

function dealerEntry(patch: Partial<DealerCheckHistoryEntry> = {}): DealerCheckHistoryEntry {
  return {
    id: "dc-route-export-1",
    vin: "ZZ999ZZZZZZZZ9999",
    plate: "ZZ999",
    template: "cits",
    createdAt: "2026-10-01T10:00:00.000Z",
    fetchedAt: "2026-10-01T10:00:00.000Z",
    createdBy: DEALER_CHECK_OWNER_ID,
    status: "open",
    orderId: "",
    chargedCents: 18,
    hasData: true,
    autoparksTitle: "VW Golf",
    ...patch,
  };
}

beforeEach(() => {
  auth.adminSession = true;
  auth.irissActor = { kind: "admin", name: "admin" };
  auth.dealerEntries = [dealerEntry()];
});

describe("GET /api/admin/orders/export", () => {
  it("bez admin sesijas - 401", async () => {
    auth.adminSession = false;
    const { GET } = await import("@/app/api/admin/orders/export/route");
    const res = await GET(new Request("https://www.provin.lv/api/admin/orders/export?format=json"));
    expect(res.status).toBe(401);
  });

  it("ar admin - attachment JSON ar filename*", async () => {
    const { GET } = await import("@/app/api/admin/orders/export/route");
    const res = await GET(new Request("https://www.provin.lv/api/admin/orders/export?format=json"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("application/json");
    const cd = res.headers.get("Content-Disposition") ?? "";
    expect(cd).toMatch(/^attachment;/);
    expect(cd).toContain("filename*=");
  });

  it("ar admin - zip ar filename*", async () => {
    const { GET } = await import("@/app/api/admin/orders/export/route");
    const res = await GET(new Request("https://www.provin.lv/api/admin/orders/export?format=zip"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("application/zip");
    expect(res.headers.get("Content-Disposition")).toContain("filename*=");
  });
});

describe("GET /api/admin/dealer-check?format=csv", () => {
  it("bez admin - 401", async () => {
    auth.adminSession = false;
    const { GET } = await import("@/app/api/admin/dealer-check/route");
    const res = await GET(new Request("https://www.provin.lv/api/admin/dealer-check?format=csv"));
    expect(res.status).toBe(401);
  });

  it("ar admin - text/csv, formulas neitralizētas", async () => {
    auth.dealerEntries = [dealerEntry({ autoparksTitle: "=EVIL" })];
    const { GET } = await import("@/app/api/admin/dealer-check/route");
    const res = await GET(new Request("https://www.provin.lv/api/admin/dealer-check?format=csv"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(res.headers.get("content-disposition")).toContain("filename*=");
    expect(await res.text()).toContain("'=EVIL");
  });
});

describe("GET /api/admin/ad-attribution/export", () => {
  it("bez admin - 401", async () => {
    auth.adminSession = false;
    const { GET } = await import("@/app/api/admin/ad-attribution/export/route");
    const res = await GET(new Request("https://www.provin.lv/api/admin/ad-attribution/export"));
    expect(res.status).toBe(401);
  });

  it("ar admin - CSV galvene", async () => {
    const { GET } = await import("@/app/api/admin/ad-attribution/export/route");
    const res = await GET(new Request("https://www.provin.lv/api/admin/ad-attribution/export?product=provin&period=30"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/csv");
    expect(res.headers.get("Content-Disposition")).toContain("filename*=");
    expect((await res.text()).startsWith("section,")).toBe(true);
  });
});

describe("GET /api/admin/iriss-pasutijumi/export", () => {
  it("bez sesijas - 401", async () => {
    auth.irissActor = null;
    const { GET } = await import("@/app/api/admin/iriss-pasutijumi/export/route");
    const res = await GET(new Request("https://www.provin.lv/api/admin/iriss-pasutijumi/export?format=json"));
    expect(res.status).toBe(401);
  });

  it("darbiniekam bez pasūtījumu sadaļas - 403", async () => {
    auth.irissActor = { kind: "staff", user: { id: "u1", sections: ["vin"] } };
    const { GET } = await import("@/app/api/admin/iriss-pasutijumi/export/route");
    const res = await GET(new Request("https://www.provin.lv/api/admin/iriss-pasutijumi/export?format=json"));
    expect(res.status).toBe(403);
  });

  it("admin - JSON eksports", async () => {
    const { GET } = await import("@/app/api/admin/iriss-pasutijumi/export/route");
    const res = await GET(new Request("https://www.provin.lv/api/admin/iriss-pasutijumi/export?format=json"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("application/json");
  });
});