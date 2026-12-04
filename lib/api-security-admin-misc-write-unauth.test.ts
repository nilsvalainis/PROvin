/**
 * Papildu admin rakstošie maršruti: bez sesijas obligāti 401 (kopīgs auth mock).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ hasSession: false }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: vi.fn(async () => (auth.hasSession ? { email: "admin@test.local" } : null)),
  getAdminOrStaffActor: vi.fn(async () => (auth.hasSession ? { kind: "admin" as const } : null)),
}));

vi.mock("@/lib/staff-auth", async () => {
  const { NextResponse } = await import("next/server");
  const deny = { ok: false as const, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  return {
    getAdminOrStaffActor: vi.fn(async () => null),
    getStaffSession: vi.fn(async () => null),
    requireIrissSectionApi: vi.fn(async () => deny),
    requireLogisticsApi: vi.fn(async () => deny),
  };
});

vi.mock("@/lib/admin-order-draft-store", () => ({
  isSafeOrderDraftSessionId: (id: string) => /^[a-zA-Z0-9_]+$/.test(id),
  readOrderDraft: vi.fn(async () => null),
  patchOrderDraft: vi.fn(async () => ({ ok: true })),
  listOrderDraftRevisions: vi.fn(async () => []),
}));

vi.mock("@/lib/admin-consultation-draft-store", () => ({
  listConsultationDraftRevisions: vi.fn(async () => []),
  patchConsultationDraft: vi.fn(async () => ({ ok: true })),
  restoreConsultationDraftRevision: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@/lib/admin-ai-dispatch", () => ({ hasAnyAdminAiProviderKey: () => true }));
vi.mock("@/lib/admin-ai-demo-guard", () => ({ assertAiAllowedForSession: vi.fn() }));
vi.mock("@/lib/pdf-text-extract-server", () => ({ extractPdfTextDetailed: vi.fn(), logPdfExtractResult: vi.fn() }));
vi.mock("@/lib/pdf-source-ingest", () => ({ ingestSourcePdfFile: vi.fn() }));

const SESSION = "cs_test_batch_unauth_01";
const ORDER = "11111111-1111-4111-8111-111111111111";

type RouteCase = {
  label: string;
  path: string;
  method: "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  ctx?: { params: Promise<Record<string, string>> };
};

const CASES: RouteCase[] = [
  { label: "consultation-draft POST", path: "@/app/api/admin/consultation-draft/route", method: "POST", body: { action: "restore_revision", sessionId: SESSION, revisionId: "r1" } },
  { label: "consultation-slot-photo POST", path: "@/app/api/admin/consultation-slot-photo/route", method: "POST", body: { sessionId: SESSION } },
  { label: "order-upsell POST", path: "@/app/api/admin/order-upsell/route", method: "POST", body: { sessionId: SESSION, action: "open" } },
  { label: "order-upsell mark POST", path: "@/app/api/admin/order-upsell/mark/route", method: "POST", body: { sessionId: SESSION } },
  { label: "order-upsell send POST", path: "@/app/api/admin/order-upsell/send/route", method: "POST", body: { sessionId: SESSION } },
  { label: "order-draft presence POST", path: "@/app/api/admin/order-draft/presence/route", method: "POST", body: { sessionId: SESSION } },
  { label: "order-draft seed-from-stripe POST", path: "@/app/api/admin/order-draft/seed-from-stripe/route", method: "POST", body: { sessionId: SESSION } },
  { label: "manual-orders checkout POST", path: "@/app/api/admin/manual-orders/checkout/route", method: "POST", body: {} },
  { label: "order-dropbox-sync POST", path: "@/app/api/admin/order-dropbox-sync/route", method: "POST", body: { sessionId: SESSION } },
  { label: "order-dropbox-upload POST", path: "@/app/api/admin/order-dropbox-upload/route", method: "POST", body: { sessionId: SESSION } },
  { label: "order-plate-vin-resolve POST", path: "@/app/api/admin/order-plate-vin-resolve/route", method: "POST", body: {} },
  { label: "order-vin-scan POST", path: "@/app/api/admin/order-vin-scan/route", method: "POST", body: { sessionId: SESSION } },
  { label: "order-vin-scan-photos POST", path: "@/app/api/admin/order-vin-scan-photos/route", method: "POST", body: { sessionId: SESSION } },
  { label: "prepare-draft POST", path: "@/app/api/admin/prepare-draft/route", method: "POST", body: {} },
  { label: "reports parse-pdf POST", path: "@/app/api/admin/reports/parse-pdf/route", method: "POST", body: {} },
  { label: "report-pdf POST", path: "@/app/api/admin/report-pdf/route", method: "POST", body: {} },
  {
    label: "report-pdf upload POST",
    path: "@/app/api/admin/report-pdf/upload/route",
    method: "POST",
    body: { type: "blob.generate-client-token", payload: { pathname: "x", callbackUrl: "http://localhost/" } },
  },
  { label: "contradiction-feedback POST", path: "@/app/api/admin/contradiction-feedback/route", method: "POST", body: {} },
  { label: "copilot feedback POST", path: "@/app/api/admin/copilot/feedback/route", method: "POST", body: {} },
  { label: "company-verify POST", path: "@/app/api/admin/company-verify/route", method: "POST", body: {} },
  { label: "ad-spend POST", path: "@/app/api/admin/ad-spend/route", method: "POST", body: {} },
  { label: "auction-archive-offer POST", path: "@/app/api/admin/auction-archive-offer/route", method: "POST", body: {} },
  { label: "auction-archive-report POST", path: "@/app/api/admin/auction-archive-report/route", method: "POST", body: {} },
  { label: "client-links send-email POST", path: "@/app/api/admin/client-links/send-email/route", method: "POST", body: {} },
  { label: "checkcar-import POST", path: "@/app/api/admin/checkcar-import/route", method: "POST", body: {} },
  { label: "ai-polish-lv POST", path: "@/app/api/admin/ai-polish-lv/route", method: "POST", body: { text: "tests" } },
  { label: "iriss-offer-seed translate-damage POST", path: "@/app/api/admin/iriss-offer-seed/translate-damage/route", method: "POST", body: {} },
  { label: "iriss-pasutijumi apraksti-translate POST", path: "@/app/api/admin/iriss-pasutijumi/apraksti-translate/route", method: "POST", body: {} },
  { label: "iriss-pasutijumi ecarstrade-links POST", path: "@/app/api/admin/iriss-pasutijumi/ecarstrade-links/route", method: "POST", body: {} },
  { label: "iriss-pasutijumi restore POST", path: "@/app/api/admin/iriss-pasutijumi/[id]/restore/route", method: "POST", body: {}, ctx: { params: Promise.resolve({ id: ORDER }) } },
  { label: "iriss-scan list-order PUT", path: "@/app/api/admin/iriss-scan/list-order/route", method: "PUT", body: { order: [] } },
  { label: "iriss-autoparks-v2 serviss PATCH", path: "@/app/api/admin/iriss-autoparks-v2/serviss/[id]/route", method: "PATCH", body: {}, ctx: { params: Promise.resolve({ id: "car-serv-1" }) } },
  { label: "iriss-autoparks-v2 serviss skenet POST", path: "@/app/api/admin/iriss-autoparks-v2/serviss/[id]/skenet/route", method: "POST", body: {}, ctx: { params: Promise.resolve({ id: "car-serv-1" }) } },
];

beforeEach(() => {
  auth.hasSession = false;
});

describe("reports ai-extract", () => {
  it.todo("AUD-2026-12-04: feature_disabled 410 pirms auth - jāpārbauda auth pirms atslēgta funkcijas");
  it("bez sesijas atgriež 410 (feature off, auth netiek sasniedzts)", async () => {
    const { POST } = await import("@/app/api/admin/reports/ai-extract/route");
    const res = await POST(new Request("http://localhost/", { method: "POST" }));
    expect(res.status).toBe(410);
  });
});

describe.each(CASES)("$label", ({ path, method, body, ctx }) => {
  it("bez sesijas 401", async () => {
    const mod = await import(path);
    const handler = mod[method] as (req: Request, c?: unknown) => Promise<Response>;
    const req = new Request("http://localhost/", {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const res = await handler(req, ctx);
    expect(res.status).toBe(401);
  }, 30_000);
});