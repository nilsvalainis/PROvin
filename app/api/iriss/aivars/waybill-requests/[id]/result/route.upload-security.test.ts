import { describe, expect, it, vi } from "vitest";

vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: () => undefined,
}));
vi.mock("@/lib/iriss-aivars-api-token", () => ({
  irissAivarsApiTokenConfigured: () => true,
  verifyIrissAivarsApiToken: (h: string | null) => h === "Bearer test-token-123456",
}));
vi.mock("@/lib/iriss-waybill-requests-store", () => ({
  readWaybillRequestsDoc: vi.fn(async () => ({ requests: [] })),
  completeWaybillRequest: vi.fn(),
  handAutoFailureToAivars: vi.fn(),
}));
vi.mock("@/lib/iriss-pavadzimes-store", () => ({ uploadIrissPavadzime: vi.fn() }));
vi.mock("@/lib/iriss-waybill-dropbox", () => ({ ensureWaybillRequestInDropbox: vi.fn() }));

const AUTH = { authorization: "Bearer test-token-123456", "content-type": "application/json" };

describe("POST waybill result upload drošība", () => {
  it("pārāk liels Content-Length -> 413", async () => {
    const { POST } = await import("@/app/api/iriss/aivars/waybill-requests/[id]/result/route");
    const res = await POST(
      new Request("http://localhost/result", {
        method: "POST",
        headers: { ...AUTH, "Content-Length": String(50_000_000) },
        body: "{}",
      }),
      { params: Promise.resolve({ id: "wbr_test" }) },
    );
    expect(res.status).toBe(413);
    expect(((await res.json()) as { error: string }).error).toBe("too_large");
  });

  it("pdfBase64 bez PDF parakstes -> 400", async () => {
    const { POST } = await import("@/app/api/iriss/aivars/waybill-requests/[id]/result/route");
    const body = JSON.stringify({ ok: true, pdfBase64: Buffer.from("not-pdf").toString("base64"), waybillNo: "P09999" });
    const res = await POST(
      new Request("http://localhost/result", {
        method: "POST",
        headers: { ...AUTH, "Content-Length": String(Buffer.byteLength(body)) },
        body,
      }),
      { params: Promise.resolve({ id: "wbr_test" }) },
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe("not_pdf");
  });
});