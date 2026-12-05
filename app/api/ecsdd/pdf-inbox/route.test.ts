import { afterEach, describe, expect, it, vi } from "vitest";

import { FAKE_PDF_INBOX_TOKEN, bearer, minimalPdfBase64, postJson } from "@/lib/test-incoming-route-helpers";

const m = vi.hoisted(() => ({
  listOrders: vi.fn(async () => ({ rows: [] })),
  ingestPdf: vi.fn(),
  saveDropbox: vi.fn(),
  sendPush: vi.fn(),
}));

vi.mock("@/lib/admin-orders", () => ({ listAdminOrders: m.listOrders }));
vi.mock("@/lib/pdf-source-ingest", () => ({ ingestSourcePdfFile: m.ingestPdf }));
vi.mock("@/lib/order-dropbox", () => ({ saveFileToOrderDropboxFolder: m.saveDropbox }));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: m.sendPush }));
vi.mock("@/lib/admin-order-draft-store", () => ({ readOrderDraft: async () => null }));
vi.mock("@/lib/csdd-paid-auto-store", () => ({
  readCsddPaidAutoJob: async () => null,
  updateCsddPaidAutoJob: async () => undefined,
}));
vi.mock("@/lib/csdd-paid-auto", () => ({ applyCsddPaidReportToOrderDraft: async () => false }));

import { POST } from "./route";

const PATH = "https://www.provin.lv/api/ecsdd/pdf-inbox";

describe("POST /api/ecsdd/pdf-inbox", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    m.listOrders.mockClear();
    m.ingestPdf.mockClear();
    m.saveDropbox.mockClear();
    m.sendPush.mockClear();
  });

  it("bez CSDD_PDF_INBOX_TOKEN - 401, bez pasūtījumu saraksta", async () => {
    vi.stubEnv("CSDD_PDF_INBOX_TOKEN", "");
    const res = await POST(postJson(PATH, { pdfBase64: minimalPdfBase64() }, { authorization: bearer(FAKE_PDF_INBOX_TOKEN) }));
    expect(res.status).toBe(401);
    expect(m.listOrders).not.toHaveBeenCalled();
  });

  it("nepareizs Bearer - 401", async () => {
    vi.stubEnv("CSDD_PDF_INBOX_TOKEN", FAKE_PDF_INBOX_TOKEN);
    expect((await POST(postJson(PATH, {}, { authorization: bearer("wrong-token-32-characters-exactly!!") }))).status).toBe(401);
    expect(m.listOrders).not.toHaveBeenCalled();
  });

  it("nederīgs JSON - 400", async () => {
    vi.stubEnv("CSDD_PDF_INBOX_TOKEN", FAKE_PDF_INBOX_TOKEN);
    const res = await POST(
      new Request(PATH, {
        method: "POST",
        headers: { authorization: bearer(FAKE_PDF_INBOX_TOKEN), "content-type": "application/json" },
        body: "{",
      }),
    );
    expect(res.status).toBe(400);
    expect(m.ingestPdf).not.toHaveBeenCalled();
  });

  it("nav PDF - not_csdd bez parse", async () => {
    vi.stubEnv("CSDD_PDF_INBOX_TOKEN", FAKE_PDF_INBOX_TOKEN);
    const res = await POST(postJson(PATH, { pdfBase64: Buffer.from("not-pdf").toString("base64") }, { authorization: bearer(FAKE_PDF_INBOX_TOKEN) }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "not_csdd" });
    expect(m.ingestPdf).not.toHaveBeenCalled();
  });
});