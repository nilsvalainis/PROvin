/**
 * Admin dīlera dati: auth, validācija un mock izsaukumi (bez OneAuto/Stripe/CSDD tīkla).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ hasSession: false }));

vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: vi.fn(async () => (auth.hasSession ? { email: "admin@test.local" } : null)),
}));

vi.mock("@/lib/admin-order-draft-store", () => ({
  isSafeOrderDraftSessionId: (s: string) => /^[A-Za-z0-9_-]{4,200}$/.test(s),
  readOrderDraft: async () => ({ orderEdits: { customerEmail: "klients@piemers.lv", vin: "WBAFF41030L065449" } }),
}));

vi.mock("@/lib/dealer-data-job-store", () => ({
  readDealerDataJob: async (sid: string) =>
    sid === "cs_test_dealer_1"
      ? { sessionId: sid, vin: "WBAFF41030L065449", shadowGate: { verdict: "ok", at: "2026-12-01T00:00:00.000Z" } }
      : null,
  writeDealerShadowFeedback: async (sid: string) => ({ sessionId: sid, vin: "WBAFF41030L065449", shadowFeedback: { correct: true } }),
  listDealerShadowJobs: vi.fn(async () => []),
}));

vi.mock("@/lib/dealer-data-job", () => ({
  runDealerDataJob: vi.fn(async () => ({ ok: true })),
  reparseDealerDataFromRaw: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@/lib/dealer-manual-data-sync", () => ({
  syncDealerJobWithDraftData: async (_sid: string, o: { job: unknown }) => o.job,
}));

vi.mock("@/lib/dealer-data-job-types", () => ({
  dealerDataJobSuggestsRefund: () => false,
  dealerDataJobWaitsForUpstream: () => false,
  describeDealerDataJob: () => "test",
}));

vi.mock("@/lib/order-field-validation", () => ({
  isValidVin: (v: string) => /^[A-HJ-NPR-Z0-9]{11,17}$/i.test(v),
  normalizeVin: (v: string) => v.toUpperCase(),
}));

vi.mock("@/lib/order-plate-vin-resolve", () => ({
  resolveOrderVinFromPlate: vi.fn(),
  runOrderDownstreamAfterPlateVin: vi.fn(),
}));

vi.mock("@/lib/order-vin-plate-resolution", () => ({
  classifyOrderVinOrPlateInput: () => ({ kind: "vin" }),
  orderVinPlateFailLabel: () => "fail",
}));

vi.mock("@/lib/dealer-shadow-gate-run", () => ({
  runDealerShadowGate: vi.fn(async () => ({ shadowGate: { verdict: "ok" } })),
}));

vi.mock("@/lib/report-pdf-constants", () => ({
  isReportPdfPathname: () => false,
  reportPdfPathPrefix: (sid: string) => `/reports/${sid}/`,
}));

vi.mock("@/lib/dealer-coverage-store", () => ({
  readDealerCoverageAggregate: async () => ({ counts: {}, updatedAt: "2026-12-01" }),
  recordDealerCoverageForSession: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@/lib/dealer-coverage-forecast", () => ({
  DEALER_FORECAST_SOURCES: ["checkthisreg"],
}));

vi.mock("@/lib/dealer-shadow-stats", () => ({
  buildDealerShadowStats: () => ({ total: 0, correct: 0, incorrect: 0, jobs: [] }),
  dealerShadowStatsLine: () => "0/0",
}));

vi.mock("@/lib/admin-dealer-data-refund", () => ({
  parseDealerStripeRefundMessage: (o: Record<string, unknown>) => {
    const text = typeof o.text === "string" ? o.text.trim() : "";
    if (text.length < 5) return { ok: false as const, error: "text_required" };
    return { ok: true as const, message: { text, lang: "lv" as const } };
  },
  dealerRefundEmailFacts: () => [],
}));

vi.mock("@/lib/email/html-templates", () => ({
  dealerDataOperatorMessageEmailHtml: () => "<p>preview</p>",
}));

import { GET as dealerDataGET, POST as dealerDataPOST } from "@/app/api/admin/dealer-data/route";
import { POST as refundPreviewPOST } from "@/app/api/admin/dealer-data/refund/preview/route";
import { POST as shadowFeedbackPOST } from "@/app/api/admin/dealer-data/shadow-feedback/route";
import { POST as shadowGatePOST } from "@/app/api/admin/dealer-data/shadow-gate/route";
import { GET as dealerForecastGET, POST as dealerForecastPOST } from "@/app/api/admin/dealer-forecast/route";
import { POST as sendPdfPOST } from "@/app/api/admin/dealer-data/send-pdf/route";
import { GET as shadowStatsGET } from "@/app/api/admin/dealer-data/shadow-stats/route";

const SID = "cs_test_dealer_1";

function jsonReq(url: string, body?: unknown, method = "POST") {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => {
  auth.hasSession = false;
});

describe("GET/POST /api/admin/dealer-data", () => {
  it("bez sesijas GET 401", async () => {
    const res = await dealerDataGET(new Request(`http://localhost/api/admin/dealer-data?sessionId=${SID}`));
    expect(res.status).toBe(401);
  });

  it("bez sesijas POST 401", async () => {
    const res = await dealerDataPOST(jsonReq("http://localhost/api/admin/dealer-data", { sessionId: SID }));
    expect(res.status).toBe(401);
  });

  it("ar sesiju POST bez sessionId 400", async () => {
    auth.hasSession = true;
    const res = await dealerDataPOST(jsonReq("http://localhost/api/admin/dealer-data", {}));
    expect(res.status).toBe(400);
  });

  it("ar sesiju GET ar derīgu sessionId 200", async () => {
    auth.hasSession = true;
    const res = await dealerDataGET(new Request(`http://localhost/api/admin/dealer-data?sessionId=${SID}`));
    expect(res.status).toBe(200);
  });
});

describe("POST /api/admin/dealer-data/refund/preview", () => {
  it("bez sesijas 401", async () => {
    const res = await refundPreviewPOST(jsonReq("http://localhost/api/admin/dealer-data/refund/preview", { text: "Pietiekami garš teksts." }));
    expect(res.status).toBe(401);
  });

  it("ar sesiju bez teksta 400", async () => {
    auth.hasSession = true;
    const res = await refundPreviewPOST(jsonReq("http://localhost/api/admin/dealer-data/refund/preview", {}));
    expect(res.status).toBe(400);
  });

  it("ar sesiju ar tekstu 200 un html", async () => {
    auth.hasSession = true;
    const res = await refundPreviewPOST(
      jsonReq("http://localhost/api/admin/dealer-data/refund/preview", { text: "Labdien, atmaksa notiks drīz.", lang: "lv" }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; html: string };
    expect(body.ok).toBe(true);
    expect(body.html).toContain("preview");
  });
});

describe("POST /api/admin/dealer-data/shadow-feedback", () => {
  it("bez sesijas 401", async () => {
    const res = await shadowFeedbackPOST(jsonReq("http://localhost/api/admin/dealer-data/shadow-feedback", { sessionId: SID, correct: true }));
    expect(res.status).toBe(401);
  });

  it("ar sesiju bez correct 400", async () => {
    auth.hasSession = true;
    const res = await shadowFeedbackPOST(jsonReq("http://localhost/api/admin/dealer-data/shadow-feedback", { sessionId: SID }));
    expect(res.status).toBe(400);
  });

  it("ar sesiju bez shadow gate 404", async () => {
    auth.hasSession = true;
    const res = await shadowFeedbackPOST(
      jsonReq("http://localhost/api/admin/dealer-data/shadow-feedback", { sessionId: "cs_other_missing", correct: true }),
    );
    expect(res.status).toBe(404);
  });

  it("ar sesiju ar gate 200", async () => {
    auth.hasSession = true;
    const res = await shadowFeedbackPOST(jsonReq("http://localhost/api/admin/dealer-data/shadow-feedback", { sessionId: SID, correct: true }));
    expect(res.status).toBe(200);
  });
});

describe("POST /api/admin/dealer-data/shadow-gate", () => {
  it("bez sesijas 401", async () => {
    const res = await shadowGatePOST(jsonReq("http://localhost/api/admin/dealer-data/shadow-gate", { sessionId: SID }));
    expect(res.status).toBe(401);
  });

  it("ar sesiju bez sessionId 400", async () => {
    auth.hasSession = true;
    const res = await shadowGatePOST(jsonReq("http://localhost/api/admin/dealer-data/shadow-gate", {}));
    expect(res.status).toBe(400);
  });

  it("ar sesiju 200", async () => {
    auth.hasSession = true;
    const res = await shadowGatePOST(jsonReq("http://localhost/api/admin/dealer-data/shadow-gate", { sessionId: SID, trigger: "manual" }));
    expect(res.status).toBe(200);
  });
});

describe("GET/POST /api/admin/dealer-forecast", () => {
  it("bez sesijas GET 401", async () => {
    const res = await dealerForecastGET();
    expect(res.status).toBe(401);
  });

  it("ar sesiju POST nederīgs source 400", async () => {
    auth.hasSession = true;
    const res = await dealerForecastPOST(
      jsonReq("http://localhost/api/admin/dealer-forecast", { sessionId: SID, source: "bad", hasData: true }),
    );
    expect(res.status).toBe(400);
  });

  it("ar sesiju POST derīgs ieraksts 200", async () => {
    auth.hasSession = true;
    const res = await dealerForecastPOST(
      jsonReq("http://localhost/api/admin/dealer-forecast", { sessionId: SID, source: "checkthisreg", hasData: false }),
    );
    expect(res.status).toBe(200);
  });
});

describe("GET /api/admin/dealer-data/shadow-stats", () => {
  it("bez sesijas 401", async () => {
    const res = await shadowStatsGET(new Request("http://localhost/api/admin/dealer-data/shadow-stats"));
    expect(res.status).toBe(401);
  });

  it("ar sesiju 200", async () => {
    auth.hasSession = true;
    const res = await shadowStatsGET(new Request("http://localhost/api/admin/dealer-data/shadow-stats?days=7"));
    expect(res.status).toBe(200);
  });
});

describe("POST /api/admin/dealer-data/send-pdf", () => {
  it("bez sesijas 401", async () => {
    const fd = new FormData();
    fd.set("sessionId", SID);
    const res = await sendPdfPOST(new Request("http://localhost/api/admin/dealer-data/send-pdf", { method: "POST", body: fd }));
    expect(res.status).toBe(401);
  });

  it("ar sesiju bez sessionId 400", async () => {
    auth.hasSession = true;
    const res = await sendPdfPOST(new Request("http://localhost/api/admin/dealer-data/send-pdf", { method: "POST", body: new FormData() }));
    expect(res.status).toBe(400);
  });
});