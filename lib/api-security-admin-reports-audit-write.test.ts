/**
 * Audita un atskaišu admin rakstīšana (bez AI tīkla).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ hasSession: false }));

const SESSION = "cs_test_session_audit_01";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: vi.fn(async () => (auth.hasSession ? { email: "admin@test.local" } : null)),
}));

vi.mock("@/lib/admin-order-draft-store", () => ({
  isSafeOrderDraftSessionId: (id: string) => /^[a-zA-Z0-9_]+$/.test(id) && id.length <= 200,
}));

vi.mock("@/lib/admin-audit-result-color-store", () => ({
  setAuditResultColor: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@/lib/admin-audit-learnings-store", () => ({
  approveAuditAggregateLearning: vi.fn(async () => ({ ok: true })),
  summarizeAuditLearnings: vi.fn(async () => ({ pending: 0 })),
}));

vi.mock("@/lib/admin-ai-aggregate-knowledge", () => ({
  backfillAuditAggregateLearnings: vi.fn(async () => ({ added: 0 })),
  promoteAuditKnowledgeCandidates: vi.fn(async () => ({ promoted: 0 })),
}));

vi.mock("@/lib/admin-audit-knowledge-items-store", () => ({
  editKnowledgeItem: vi.fn(),
  getKnowledgeUsage: vi.fn(async () => ({})),
  listKnowledgeItemsFromStore: vi.fn(async () => []),
  readKnowledgeItemsDoc: vi.fn(async () => ({ items: [] })),
  reviewKnowledgeItem: vi.fn(),
  summarizeKnowledgeStore: vi.fn(async () => ({ total: 0 })),
}));

vi.mock("@/lib/admin-ai-field-revisions-store", () => ({
  recordAiDraftRevision: vi.fn(),
  getAiFieldRevisions: vi.fn(async () => []),
}));

vi.mock("@/lib/feature-flags-v2", () => ({ isTrainingV2Enabled: () => false }));

vi.mock("@/lib/admin-audit-complete-store", () => ({
  setAuditDeadlineComplete: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@/lib/admin-ai-dispatch", () => ({ hasAnyAdminAiProviderKey: () => true }));
vi.mock("@/lib/admin-ai-demo-guard", () => ({ assertAiAllowedForSession: vi.fn() }));
vi.mock("@/lib/client-report-translate", () => ({
  translateClientReportTexts: vi.fn(async () => ({ texts: {}, usage: null })),
}));
vi.mock("@/lib/admin-ai-route-response", () => ({
  nextJsonBodyWithAiUsage: (body: unknown) => new Response(JSON.stringify(body), { status: 200 }),
}));

vi.mock("@/lib/client-report-link-store", () => ({
  readClientReportLinkDoc: vi.fn(async () => ({ links: [] })),
  readClientReportPdfInfo: vi.fn(async () => ({ available: false, version: 0, sentAt: null, lang: "lv" })),
  createClientReportLink: vi.fn(async () => ({ ok: true, url: "http://localhost/r/tok", expiresAt: "2099-01-01" })),
  revokeClientReportLinks: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@/lib/client-report-link", () => ({
  activeClientReportLink: () => null,
  clientReportLinkAbsoluteUrl: () => "http://localhost/r/tok",
  clientReportLinkTtlDays: () => 30,
  resolveClientReportLinkLocale: () => "lv",
}));

vi.mock("@/lib/site-url", () => ({ getPublicSiteOrigin: () => "http://localhost:3040" }));

import { POST as colorPOST } from "@/app/api/admin/audit-result-color/route";
import { POST as knowledgePOST } from "@/app/api/admin/audit-knowledge/route";
import { POST as deadlinePOST } from "@/app/api/admin/audit-deadline-complete/route";
import { POST as translatePOST } from "@/app/api/admin/report-translate/route";
import { GET as clientReportGET, POST as clientReportPOST } from "@/app/api/admin/client-report-link/route";

function jsonReq(body: unknown) {
  return new Request("http://localhost/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  auth.hasSession = false;
});

describe("audit-result-color", () => {
  it("bez sesijas 401", async () => {
    const res = await colorPOST(jsonReq({ sessionId: SESSION, color: "green" }));
    expect(res.status).toBe(401);
  });

  it("ar sesiju nederīga krāsa 400", async () => {
    auth.hasSession = true;
    const res = await colorPOST(jsonReq({ sessionId: SESSION, color: "purple" }));
    expect(res.status).toBe(400);
  });

  it("ar sesiju green 200", async () => {
    auth.hasSession = true;
    const res = await colorPOST(jsonReq({ sessionId: SESSION, color: "green" }));
    expect(res.status).toBe(200);
  });
});

describe("audit-knowledge", () => {
  it("bez sesijas 401", async () => {
    const res = await knowledgePOST(jsonReq({ action: "status" }));
    expect(res.status).toBe(401);
  });

  it("ar sesiju status 200", async () => {
    auth.hasSession = true;
    const res = await knowledgePOST(jsonReq({ action: "status" }));
    expect(res.status).toBe(200);
  });

  it("ar sesiju trūkst action 400", async () => {
    auth.hasSession = true;
    const res = await knowledgePOST(jsonReq({}));
    expect(res.status).toBe(400);
  });
});

describe("audit-deadline-complete", () => {
  it("bez sesijas 401", async () => {
    const res = await deadlinePOST(jsonReq({ sessionId: SESSION }));
    expect(res.status).toBe(401);
  });

  it("ar sesiju bez complete 400", async () => {
    auth.hasSession = true;
    const res = await deadlinePOST(jsonReq({ sessionId: SESSION }));
    expect(res.status).toBe(400);
  });

  it("ar sesiju complete 200", async () => {
    auth.hasSession = true;
    const res = await deadlinePOST(jsonReq({ sessionId: SESSION, complete: true }));
    expect(res.status).toBe(200);
  });
});

describe("report-translate", () => {
  it("bez sesijas 401", async () => {
    const res = await translatePOST(jsonReq({ sessionId: SESSION, lang: "en", texts: {} }));
    expect(res.status).toBe(401);
  });

  it("ar sesiju nederīga valoda 400", async () => {
    auth.hasSession = true;
    const res = await translatePOST(jsonReq({ sessionId: SESSION, lang: "lv", texts: {} }));
    expect(res.status).toBe(400);
  });
});

describe("client-report-link", () => {
  it("GET bez sesijas 401", async () => {
    const res = await clientReportGET(new Request(`http://localhost/?sessionId=${SESSION}`));
    expect(res.status).toBe(401);
  });

  it("POST bez sesijas 401", async () => {
    const res = await clientReportPOST(jsonReq({ sessionId: SESSION, action: "revoke" }));
    expect(res.status).toBe(401);
  });
});