/**
 * Atlikušie publiskie maršruti: token/sesijas auth, validācija, mocki (bez tīkla un bez PII).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const INBOX_TOKEN = "test-inbox-token-32-characters-min";
const PAID_TOKEN = "test-ecsdd-paid-token-32chars!!";
const VIN = "WBAFF41030L065449";
const SESSION = "cs_test_invoice_sess_01";

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ ok: true, retryAfterSec: 0 })),
}));
vi.mock("@/lib/carfax-inbox", () => ({
  verifyPdfInboxToken: vi.fn((h: string | null) => {
    const secret = process.env.CSDD_PDF_INBOX_TOKEN ?? "";
    return h === `Bearer ${secret}` && secret.length >= 24;
  }),
  receiveCarfaxInboxChunk: vi.fn(async () => ({ status: "chunk_saved" as const })),
}));
vi.mock("@/lib/ecsdd-paid", () => ({
  verifyEcsddPaidApiToken: vi.fn((h: string | null) => {
    const secret = process.env.ECSDD_PAID_API_TOKEN ?? "";
    return h === `Bearer ${secret}` && secret.length >= 24;
  }),
  requestEcsddPaidSmsLink: vi.fn(async () => ({
    status: "ok" as const,
    number: "+37060000000",
    body: "https://e.csdd.lv/example",
    plate: "AB1234",
  })),
}));
vi.mock("@/lib/ecsdd-paid-store", () => ({
  readAutoSms: vi.fn(async () => null),
  writeAutoSms: vi.fn(async () => undefined),
}));
vi.mock("@/lib/admin-orders", () => ({ listAdminOrders: vi.fn(async () => ({ rows: [] })) }));
vi.mock("@/lib/admin-order-draft-store", () => ({ readOrderDraft: vi.fn(async () => null) }));
vi.mock("@/lib/csdd-paid-auto-store", () => ({ readCsddPaidAutoJob: vi.fn(async () => null) }));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: vi.fn(async () => undefined) }));
vi.mock("@/lib/order-dropbox", () => ({ saveFileToOrderDropboxFolder: vi.fn() }));
vi.mock("@/lib/pdf-source-ingest", () => ({ ingestSourcePdfFile: vi.fn() }));
vi.mock("@/lib/csdd-paid-auto", () => ({ applyCsddPaidReportToOrderDraft: vi.fn() }));
vi.mock("@/lib/invoice-storage", () => ({
  getOrBuildInvoicePdfForSession: vi.fn(async (sid: string) =>
    sid === SESSION ? { invoiceNumber: "TEST-001", bytes: new Uint8Array([37, 80, 68, 70]) } : null,
  ),
}));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: () => undefined,
  })),
}));
vi.mock("@/lib/iriss-offer-client-link-load", () => ({
  openUsableIrissOfferLink: vi.fn(async () => ({
    link: { tokenHash: "h".repeat(64), orderId: "ord-1", offerId: "off-1" },
    offer: { validUntilAt: "2099-01-01T00:00:00.000Z" },
  })),
  irissOfferLinkNotCurrent: vi.fn(async () => false),
}));
vi.mock("@/lib/iriss-offer-client-link-store", () => ({
  respondIrissOfferClientLink: vi.fn(async () => ({ ok: true, record: {} })),
  recordIrissOfferDecisionSummary: vi.fn(),
}));
vi.mock("@/lib/iriss-offer-decision-effects", () => ({ runIrissOfferDecisionEffects: vi.fn() }));
vi.mock("@/lib/iriss-offer-notify", () => ({
  irissOfferNotifyFacts: vi.fn(),
  notifyIrissOfferQuestion: vi.fn(),
}));
vi.mock("@/lib/iriss-pasutijumi-store", () => ({ readIrissPasutijums: vi.fn(async () => null) }));

import { receiveCarfaxInboxChunk } from "@/lib/carfax-inbox";
import { requestEcsddPaidSmsLink } from "@/lib/ecsdd-paid";
import { getOrBuildInvoicePdfForSession } from "@/lib/invoice-storage";
import { authorizeInvoiceDownload } from "@/lib/thanks-session";

vi.mock("@/lib/thanks-session", async (orig) => {
  const actual = await orig<typeof import("@/lib/thanks-session")>();
  return {
    ...actual,
    readThanksSessionIdFromToken: vi.fn(async () => null),
    readInvoiceLinkSessionId: vi.fn(async () => null),
    authorizeInvoiceDownload: vi.fn((input: Parameters<typeof actual.authorizeInvoiceDownload>[0]) => {
      if (input.linkSessionId === SESSION || input.cookieSessionId === SESSION) {
        return { ok: true as const, sessionId: SESSION };
      }
      return { ok: false as const, status: 401 as const, error: "unauthorized" };
    }),
  };
});

function bearer(token: string): HeadersInit {
  return { authorization: `Bearer ${token}`, "content-type": "application/json" };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CSDD_PDF_INBOX_TOKEN", INBOX_TOKEN);
  vi.stubEnv("ECSDD_PAID_API_TOKEN", PAID_TOKEN);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/carfax/pdf-inbox", () => {
  it("bez Bearer 401", async () => {
    const { POST } = await import("@/app/api/carfax/pdf-inbox/route");
    const res = await POST(new Request("http://localhost/api/carfax/pdf-inbox", { method: "POST", body: "{}" }));
    expect(res.status).toBe(401);
  });

  it("nederīgs JSON 400", async () => {
    const { POST } = await import("@/app/api/carfax/pdf-inbox/route");
    const res = await POST(
      new Request("http://localhost/api/carfax/pdf-inbox", { method: "POST", headers: bearer(INBOX_TOKEN), body: "x" }),
    );
    expect(res.status).toBe(400);
  });

  it("nederīgs md5 400", async () => {
    const { POST } = await import("@/app/api/carfax/pdf-inbox/route");
    const res = await POST(
      new Request("http://localhost/api/carfax/pdf-inbox", {
        method: "POST",
        headers: bearer(INBOX_TOKEN),
        body: JSON.stringify({ md5: "bad", fileName: `CARFAX - ${VIN}.pdf`, chunkIndex: 0, chunkCount: 1, chunkBase64: "QQ==" }),
      }),
    );
    expect(res.status).toBe(400);
  });

  it("pareiza ievade ar mock 200", async () => {
    const { POST } = await import("@/app/api/carfax/pdf-inbox/route");
    const res = await POST(
      new Request("http://localhost/api/carfax/pdf-inbox", {
        method: "POST",
        headers: bearer(INBOX_TOKEN),
        body: JSON.stringify({
          md5: "a".repeat(32),
          fileName: `CARFAX - ${VIN}.pdf`,
          chunkIndex: 0,
          chunkCount: 1,
          chunkBase64: Buffer.from("%PDF-test").toString("base64"),
        }),
      }),
    );
    expect(res.status).toBe(200);
    expect(vi.mocked(receiveCarfaxInboxChunk)).toHaveBeenCalled();
  });
});

describe("GET/POST /api/ecsdd/paid-sms", () => {
  it("bez Bearer GET 401", async () => {
    const { GET } = await import("@/app/api/ecsdd/paid-sms/route");
    const res = await GET(new Request("http://localhost/api/ecsdd/paid-sms"));
    expect(res.status).toBe(401);
  });

  it("nederīgs query 400", async () => {
    const { GET } = await import("@/app/api/ecsdd/paid-sms/route");
    const res = await GET(
      new Request("http://localhost/api/ecsdd/paid-sms?query=!!", { headers: bearer(PAID_TOKEN) }),
    );
    expect(res.status).toBe(400);
  });

  it("pareizs query ar mock 200", async () => {
    const { GET } = await import("@/app/api/ecsdd/paid-sms/route");
    const res = await GET(
      new Request("http://localhost/api/ecsdd/paid-sms?query=AB1234", { headers: bearer(PAID_TOKEN) }),
    );
    expect(res.status).toBe(200);
    expect(vi.mocked(requestEcsddPaidSmsLink)).toHaveBeenCalled();
  });

  it("POST bez Bearer 401", async () => {
    const { POST } = await import("@/app/api/ecsdd/paid-sms/route");
    const res = await POST(
      new Request("http://localhost/api/ecsdd/paid-sms", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: "AB1234" }),
      }),
    );
    expect(res.status).toBe(401);
  });
});

describe("POST /api/ecsdd/pdf-inbox", () => {
  it("bez Bearer 401", async () => {
    const { POST } = await import("@/app/api/ecsdd/pdf-inbox/route");
    const res = await POST(new Request("http://localhost/api/ecsdd/pdf-inbox", { method: "POST", body: "{}" }));
    expect(res.status).toBe(401);
  });

  it("nederīgs JSON 400", async () => {
    const { POST } = await import("@/app/api/ecsdd/pdf-inbox/route");
    const res = await POST(
      new Request("http://localhost/api/ecsdd/pdf-inbox", { method: "POST", headers: bearer(INBOX_TOKEN), body: "{" }),
    );
    expect(res.status).toBe(400);
  });

  it("nav PDF 200 not_csdd", async () => {
    const { POST } = await import("@/app/api/ecsdd/pdf-inbox/route");
    const res = await POST(
      new Request("http://localhost/api/ecsdd/pdf-inbox", {
        method: "POST",
        headers: bearer(INBOX_TOKEN),
        body: JSON.stringify({ pdfBase64: Buffer.from("not-pdf").toString("base64"), fileName: "x.pdf" }),
      }),
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as { status: string };
    expect(json.status).toBe("not_csdd");
  });
});

describe("GET /api/invoice/download", () => {
  it("bez sesijas 401 JSON", async () => {
    const { GET } = await import("@/app/api/invoice/download/route");
    const res = await GET(new Request("http://localhost/api/invoice/download", { headers: { accept: "application/json" } }));
    expect(res.status).toBe(401);
    expect(vi.mocked(getOrBuildInvoicePdfForSession)).not.toHaveBeenCalled();
  });

  it("session_id bez sīkdatnes 401", async () => {
    const { GET } = await import("@/app/api/invoice/download/route");
    const res = await GET(
      new Request(`http://localhost/api/invoice/download?session_id=${SESSION}`, {
        headers: { accept: "application/json" },
      }),
    );
    expect(res.status).toBe(401);
    expect(vi.mocked(authorizeInvoiceDownload)).toHaveBeenCalled();
  });

  it("autorizēts mock 200 PDF", async () => {
    vi.mocked(authorizeInvoiceDownload).mockReturnValueOnce({ ok: true, sessionId: SESSION });
    const { GET } = await import("@/app/api/invoice/download/route");
    const res = await GET(
      new Request(`http://localhost/api/invoice/download?t=mock-token`, { headers: { accept: "application/json" } }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/pdf");
    expect(vi.mocked(getOrBuildInvoicePdfForSession)).toHaveBeenCalledWith(SESSION);
  });
});

describe("POST /api/iriss-offer-link/respond", () => {
  function originReq(body: unknown, origin: string | null): Request {
    return new Request("http://localhost/api/iriss-offer-link/respond", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: origin ?? "",
      },
      body: JSON.stringify(body),
    });
  }

  it("cits origin 404 (paslēpts)", async () => {
    const { POST } = await import("@/app/api/iriss-offer-link/respond/route");
    const res = await POST(
      originReq({ token: "a".repeat(48), action: "approve" }, "https://evil.example"),
    );
    expect(res.status).toBe(404);
  });

  it("nederīgs JSON 404", async () => {
    const { POST } = await import("@/app/api/iriss-offer-link/respond/route");
    const res = await POST(
      new Request("http://localhost/api/iriss-offer-link/respond", {
        method: "POST",
        headers: { origin: "http://localhost", "content-type": "application/json" },
        body: "{",
      }),
    );
    expect(res.status).toBe(404);
  });

  it("nederīgs token 404", async () => {
    const { POST } = await import("@/app/api/iriss-offer-link/respond/route");
    const res = await POST(originReq({ token: "short", action: "approve" }, "http://localhost"));
    expect(res.status).toBe(404);
  });

  it("pareiza ievade ar mock 200", async () => {
    const { POST } = await import("@/app/api/iriss-offer-link/respond/route");
    const res = await POST(originReq({ token: "a".repeat(48), action: "approve" }, "http://localhost"));
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok: boolean };
    expect(json.ok).toBe(true);
  });
});