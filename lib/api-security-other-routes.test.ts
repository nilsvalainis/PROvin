/**
 * Kategorija other (b2b-demo, iriss): auth, validācija 400, metode 405 kur attiecas.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ ok: true, retryAfterSec: 0 })),
}));
vi.mock("@/lib/b2b-demo-seed", () => ({ ensureB2bDemoSeed: vi.fn(async () => undefined) }));
vi.mock("@/lib/b2b-demo-auth", () => ({
  resolveB2bDemoActor: vi.fn(async () => null),
  loginB2bDemoUser: vi.fn(async () => ({ ok: false as const, error: "Nepareizi dati." })),
  clearB2bDemoSessionCookie: vi.fn(async () => undefined),
}));

vi.mock("@/lib/iriss-aivars-api-token", () => ({
  IRISS_AIVARS_API_TOKEN_ENV: "IRISS_AIVARS_API_TOKEN",
  irissAivarsApiTokenConfigured: () => true,
  verifyIrissAivarsApiToken: (h: string | null) => h === "Bearer aivars-test-token-fixed",
}));
vi.mock("@/lib/iriss-waybill-requests-store", () => ({
  readWaybillRequestsDoc: vi.fn(async () => ({ requests: [] })),
  claimWaybillRequest: vi.fn(),
  patchWaybillRequest: vi.fn(),
  appendWaybillRequestEvent: vi.fn(),
}));
vi.mock("@/lib/iriss-waybill-auto-server", () => ({
  autoWaybillLiveNow: () => false,
  busyWaybillPlatesNow: vi.fn(async () => new Set()),
}));
vi.mock("@/lib/iriss-waybill-csdd-plates-store", () => ({ readCsddPlatesDocSafe: vi.fn(async () => null) }));
vi.mock("@/lib/iriss-pavadzimes-store", () => ({
  readIrissPavadzimesCached: vi.fn(async () => []),
  runIrissPavadzimesDropboxSync: vi.fn(async () => ({ ok: true, itemCount: 0, indexChanged: false, pendingParse: 0, dropboxConfigured: false })),
}));
vi.mock("@/lib/iriss-ttr-control-store", () => ({
  readTtrControlDoc: vi.fn(async () => null),
  noteWaybillWorkerHeartbeat: vi.fn(),
}));
vi.mock("@/lib/iriss-csdd-registrs-token", () => ({
  verifyCsddRegistrsToken: (h: string | null) => h === "Bearer csdd-registrs-test-token",
}));
vi.mock("@/lib/iriss-autoparks-registry-dropbox", () => ({
  runAutoparksRegistryPush: vi.fn(async () => ({ ok: true, matched: 0, unmatched: [], status: 200 })),
}));
vi.mock("@/lib/pavadzimes-sync-secret", () => ({
  verifyPavadzimesSyncSecret: (s: string | null) => s === "sync-secret-test",
}));
vi.mock("@/lib/iriss-logistics-upload-token", () => ({
  IRISS_LOGISTICS_UPLOAD_TOKEN_ENV: "IRISS_LOGISTICS_UPLOAD_TOKEN",
  irissLogisticsUploadTokenConfigured: () => true,
  verifyIrissLogisticsUploadToken: (h: string | null) => h === "Bearer logistics-upload-token",
}));

const AIVARS_AUTH = { authorization: "Bearer aivars-test-token-fixed" };
const REQ_ID = "wbr_test_req_01";

type RouteCase = {
  label: string;
  importPath: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: BodyInit;
  headers?: Record<string, string>;
  ctx?: { params: Promise<Record<string, string>> };
  expectStatus: number;
};

const UNAUTH_CASES: RouteCase[] = [
  { label: "b2b-demo me", importPath: "@/app/api/b2b-demo/me/route", method: "GET", expectStatus: 401 },
  { label: "b2b-demo orders GET", importPath: "@/app/api/b2b-demo/orders/route", method: "GET", expectStatus: 401 },
  { label: "b2b-demo orders POST", importPath: "@/app/api/b2b-demo/orders/route", method: "POST", body: "{}", expectStatus: 401 },
  { label: "b2b-demo settings", importPath: "@/app/api/b2b-demo/settings/route", method: "GET", expectStatus: 401 },
  { label: "b2b-demo users", importPath: "@/app/api/b2b-demo/users/route", method: "GET", expectStatus: 401 },
  { label: "b2b-demo auction-sessions", importPath: "@/app/api/b2b-demo/auction-sessions/route", method: "GET", expectStatus: 401 },
  { label: "b2b-demo order by id", importPath: "@/app/api/b2b-demo/orders/[id]/route", method: "GET", ctx: { params: Promise.resolve({ id: "ord_demo_1" }) }, expectStatus: 401 },
  { label: "b2b-demo order history", importPath: "@/app/api/b2b-demo/orders/[id]/history/route", method: "GET", ctx: { params: Promise.resolve({ id: "ord_demo_1" }) }, expectStatus: 401 },
  { label: "b2b-demo order pdf", importPath: "@/app/api/b2b-demo/orders/[id]/pdf/route", method: "GET", ctx: { params: Promise.resolve({ id: "ord_demo_1" }) }, expectStatus: 401 },
  {
    label: "b2b-demo offer pdf",
    importPath: "@/app/api/b2b-demo/orders/[id]/offer/[offerId]/pdf/route",
    method: "GET",
    ctx: { params: Promise.resolve({ id: "ord_demo_1", offerId: "off_1" }) },
    expectStatus: 401,
  },
  { label: "iriss aivars waybill-requests GET", importPath: "@/app/api/iriss/aivars/waybill-requests/route", method: "GET", expectStatus: 401 },
  { label: "iriss aivars ttr", importPath: "@/app/api/iriss/aivars/ttr/route", method: "GET", expectStatus: 401 },
  { label: "iriss aivars waybill-plates", importPath: "@/app/api/iriss/aivars/waybill-plates/route", method: "GET", expectStatus: 401 },
  {
    label: "iriss aivars claim",
    importPath: "@/app/api/iriss/aivars/waybill-requests/[id]/claim/route",
    method: "POST",
    body: "{}",
    ctx: { params: Promise.resolve({ id: REQ_ID }) },
    expectStatus: 401,
  },
  {
    label: "iriss aivars release",
    importPath: "@/app/api/iriss/aivars/waybill-requests/[id]/release/route",
    method: "POST",
    body: "{}",
    ctx: { params: Promise.resolve({ id: REQ_ID }) },
    expectStatus: 401,
  },
  {
    label: "iriss aivars status",
    importPath: "@/app/api/iriss/aivars/waybill-requests/[id]/status/route",
    method: "GET",
    ctx: { params: Promise.resolve({ id: REQ_ID }) },
    expectStatus: 401,
  },
  {
    label: "iriss aivars events",
    importPath: "@/app/api/iriss/aivars/waybill-requests/[id]/events/route",
    method: "POST",
    body: "{}",
    ctx: { params: Promise.resolve({ id: REQ_ID }) },
    expectStatus: 401,
  },
  {
    label: "iriss aivars by id",
    importPath: "@/app/api/iriss/aivars/waybill-requests/[id]/route",
    method: "GET",
    ctx: { params: Promise.resolve({ id: REQ_ID }) },
    expectStatus: 401,
  },
  { label: "iriss csdd-registrs", importPath: "@/app/api/iriss/csdd-registrs/route", method: "POST", body: "{}", expectStatus: 401 },
  { label: "iriss pavadzimes sync", importPath: "@/app/api/iriss/pavadzimes/sync/route", method: "POST", expectStatus: 401 },
  { label: "iriss logistics cars", importPath: "@/app/api/iriss/logistics/cars/route", method: "POST", body: "{}", expectStatus: 401 },
  { label: "iriss logistics documents", importPath: "@/app/api/iriss/logistics/documents/route", method: "POST", body: "{}", expectStatus: 401 },
];

describe.each(UNAUTH_CASES)("$label bez auth", ({ importPath, method, body, ctx, expectStatus }) => {
  it(`atgriež ${expectStatus}`, async () => {
    const mod = await import(importPath);
    const handler = mod[method] as (req: Request, c?: unknown) => Promise<Response>;
    const res = await handler(
      new Request("http://localhost/", {
        method,
        headers: body !== undefined ? { "content-type": "application/json" } : undefined,
        body,
      }),
      ctx,
    );
    expect(res.status).toBe(expectStatus);
  }, 25_000);
});

describe("b2b-demo login un logout", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("POST login: nederīgs JSON - 400", async () => {
    const { POST } = await import("@/app/api/b2b-demo/login/route");
    const res = await POST(
      new Request("http://localhost/api/b2b-demo/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.1" },
        body: "not-json",
      }),
    );
    expect(res.status).toBe(400);
  });

  it("POST bootstrap: tukšs JSON - 400", async () => {
    const { POST } = await import("@/app/api/b2b-demo/bootstrap/route");
    const res = await POST(
      new Request("http://localhost/api/b2b-demo/bootstrap", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.2" },
        body: "{}",
      }),
    );
    expect(res.status).toBe(400);
  });

  it("POST logout bez sesijas - 200 (tikai dzēš cookie)", async () => {
    const { POST } = await import("@/app/api/b2b-demo/logout/route");
    const res = await POST();
    expect(res.status).toBe(200);
  });
});

describe("iriss token maršruti ar Bearer", () => {
  it("GET waybill-requests ar token - 200", async () => {
    const { GET } = await import("@/app/api/iriss/aivars/waybill-requests/route");
    const res = await GET(new Request("http://localhost/", { headers: AIVARS_AUTH }));
    expect(res.status).toBe(200);
  });

  it("POST csdd-registrs: invalid JSON - 400", async () => {
    const { POST } = await import("@/app/api/iriss/csdd-registrs/route");
    const res = await POST(
      new Request("http://localhost/", {
        method: "POST",
        headers: { authorization: "Bearer csdd-registrs-test-token", "content-type": "application/json" },
        body: "x",
      }),
    );
    expect(res.status).toBe(400);
  });

  it("POST pavadzimes sync ar sync secret - 200", async () => {
    const { POST } = await import("@/app/api/iriss/pavadzimes/sync/route");
    const res = await POST(
      new Request("http://localhost/", { method: "POST", headers: { "x-sync-secret": "sync-secret-test" } }),
    );
    expect(res.status).toBe(200);
  });
});