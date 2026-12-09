/**
 * Atlikušo admin maršrutu dziļākā pārbaude: sesija + nederīga ievade 400 (bez ārējiem API).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ hasSession: true }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: vi.fn(async () => (auth.hasSession ? { email: "admin@test.local" } : null)),
  getAdminOrStaffActor: vi.fn(async () => (auth.hasSession ? { kind: "admin" as const } : null)),
}));

vi.mock("@/lib/staff-auth", async () => {
  const allow = { ok: true as const, actor: { kind: "admin" as const, name: "Admin" } };
  return {
    getAdminOrStaffActor: vi.fn(async () => (auth.hasSession ? { kind: "admin" as const } : null)),
    requireAdminOnlyApi: vi.fn(async () => allow),
    requireIrissSectionApi: vi.fn(async () => allow),
    requireLogisticsApi: vi.fn(async () => allow),
  };
});

vi.mock("@/lib/iriss-autoparks-v2-access", () => ({
  requireAutoparksV2Api: vi.fn(async () => ({
    ok: true as const,
    actor: { kind: "admin" as const },
  })),
  autoparksV2Json: (body: unknown, status = 200) => Response.json(body, { status }),
}));

vi.mock("@/lib/admin-orders-backup", () => ({
  buildOrdersBackupJsonString: vi.fn(async () => "[]"),
  buildOrdersBackupZipBuffer: vi.fn(async () => Buffer.from("PK")),
  ordersBackupFilename: (f: string) => `orders.${f}`,
}));
vi.mock("@/lib/admin-iriss-pasutijumi-backup", () => ({
  buildIrissOrdersBackupJsonString: vi.fn(async () => "[]"),
  buildIrissOrdersBackupZipBuffer: vi.fn(async () => Buffer.from("PK")),
  buildIrissPasutijumiListPdfBuffer: vi.fn(async () => Buffer.from("%PDF")),
  irissOrdersBackupFilename: (f: string) => `iriss.${f}`,
}));
vi.mock("@/lib/admin-global-search-load", () => ({
  loadAdminGlobalSearch: vi.fn(async (q: string) => (q.trim() ? [{ id: "g1", items: [] }] : [])),
}));
vi.mock("@/lib/csdd-tech-data-counted", () => ({ fetchCsddTechDataCounted: vi.fn() }));
vi.mock("@/lib/scrape-listing", () => ({ scrapeListingForAdmin: vi.fn() }));

const SESSION = "cs_test_depth_01";

beforeEach(() => {
  auth.hasSession = true;
});

describe("admin eksporti un meklēšana", () => {
  it("GET /api/admin/orders/export ar sesiju 200 zip", async () => {
    const { GET } = await import("@/app/api/admin/orders/export/route");
    const res = await GET(new Request("http://localhost/api/admin/orders/export"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("zip");
  });

  it("GET /api/admin/iriss-pasutijumi/export ar sesiju 200 zip", async () => {
    const { GET } = await import("@/app/api/admin/iriss-pasutijumi/export/route");
    const res = await GET(new Request("http://localhost/api/admin/iriss-pasutijumi/export"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("zip");
  });

  it("GET /api/admin/search ar sesiju 200", async () => {
    const { GET } = await import("@/app/api/admin/search/route");
    const res = await GET(new Request("http://localhost/api/admin/search?q=test"));
    expect(res.status).toBe(200);
    const json = (await res.json()) as { groups: unknown[] };
    expect(Array.isArray(json.groups)).toBe(true);
  });
});

describe("admin rakstošie ar validāciju", () => {
  it("POST /api/admin/csdd-tech-data bez VIN 400", async () => {
    const { POST } = await import("@/app/api/admin/csdd-tech-data/route");
    const res = await POST(
      new Request("http://localhost/api/admin/csdd-tech-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: SESSION }),
      }),
    );
    expect(res.status).toBe(400);
  });

  it("POST /api/admin/scrape-listing bez url 400", async () => {
    const { POST } = await import("@/app/api/admin/scrape-listing/route");
    const res = await POST(
      new Request("http://localhost/api/admin/scrape-listing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(res.status).toBe(400);
  });

  it("POST /api/admin/ecsdd/paid/report bez sessionId 400", async () => {
    const { POST } = await import("@/app/api/admin/ecsdd/paid/report/route");
    const res = await POST(
      new Request("http://localhost/api/admin/ecsdd/paid/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(res.status).toBe(400);
  });

  it.todo("POST /api/admin/copilot/pdf-blob-upload: tukšs JSON atgriež 400 pirms sesijas pārbaudes (auth secība)");
});