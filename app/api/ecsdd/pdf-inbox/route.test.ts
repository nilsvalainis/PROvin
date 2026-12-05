import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin-push", () => ({ sendAdminPush: vi.fn() }));
vi.mock("@/lib/admin-orders", () => ({ listAdminOrders: vi.fn(async () => ({ rows: [] })) }));
vi.mock("@/lib/order-dropbox", () => ({ saveFileToOrderDropboxFolder: vi.fn() }));
vi.mock("@/lib/pdf-source-ingest", () => ({ ingestSourcePdfFile: vi.fn() }));

const TOKEN = "a".repeat(32);

beforeEach(() => {
  vi.stubEnv("CSDD_PDF_INBOX_TOKEN", TOKEN);
});

describe("POST /api/ecsdd/pdf-inbox", () => {
  it("pārāk liels Content-Length -> 413", async () => {
    const { POST } = await import("@/app/api/ecsdd/pdf-inbox/route");
    const res = await POST(
      new Request("http://localhost/api/ecsdd/pdf-inbox", {
        method: "POST",
        headers: {
          authorization: `Bearer ${TOKEN}`,
          "content-type": "application/json",
          "Content-Length": String(50_000_000),
        },
        body: "{}",
      }),
    );
    expect(res.status).toBe(413);
    expect(((await res.json()) as { error: string }).error).toBe("too_large");
  });

  it("nav PDF parakste -> 400", async () => {
    const { POST } = await import("@/app/api/ecsdd/pdf-inbox/route");
    const body = JSON.stringify({
      pdfBase64: Buffer.from("<html>").toString("base64"),
      fileName: "izzina.pdf",
    });
    const res = await POST(
      new Request("http://localhost/api/ecsdd/pdf-inbox", {
        method: "POST",
        headers: {
          authorization: `Bearer ${TOKEN}`,
          "content-type": "application/json",
          "Content-Length": String(Buffer.byteLength(body)),
        },
        body,
      }),
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { status: string; reason: string }).status).toBe("not_csdd");
  });
});