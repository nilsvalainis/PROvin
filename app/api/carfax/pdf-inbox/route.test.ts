import { afterEach, describe, expect, it, vi } from "vitest";

import { FAKE_PDF_INBOX_TOKEN, bearer, postJson } from "@/lib/test-incoming-route-helpers";

const m = vi.hoisted(() => ({
  receive: vi.fn(async () => ({ status: "chunk_saved" as const })),
}));

vi.mock("@/lib/carfax-inbox", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/carfax-inbox")>();
  return { ...actual, receiveCarfaxInboxChunk: m.receive };
});

import { POST } from "./route";

const PATH = "https://www.provin.lv/api/carfax/pdf-inbox";

describe("POST /api/carfax/pdf-inbox", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    m.receive.mockClear();
  });

  it("bez CSDD_PDF_INBOX_TOKEN - 401", async () => {
    vi.stubEnv("CSDD_PDF_INBOX_TOKEN", "");
    expect((await POST(postJson(PATH, {}, { authorization: bearer(FAKE_PDF_INBOX_TOKEN) }))).status).toBe(401);
    expect(m.receive).not.toHaveBeenCalled();
  });

  it("nepareizs tokens - 401", async () => {
    vi.stubEnv("CSDD_PDF_INBOX_TOKEN", FAKE_PDF_INBOX_TOKEN);
    expect((await POST(postJson(PATH, {}, {}))).status).toBe(401);
    expect(m.receive).not.toHaveBeenCalled();
  });

  it("nederīgs chunks - 400", async () => {
    vi.stubEnv("CSDD_PDF_INBOX_TOKEN", FAKE_PDF_INBOX_TOKEN);
    const res = await POST(postJson(PATH, { md5: "short" }, { authorization: bearer(FAKE_PDF_INBOX_TOKEN) }));
    expect(res.status).toBe(400);
    expect(m.receive).not.toHaveBeenCalled();
  });

  it("derīgs chunks izsauc receive", async () => {
    vi.stubEnv("CSDD_PDF_INBOX_TOKEN", FAKE_PDF_INBOX_TOKEN);
    const md5 = "a".repeat(32);
    const res = await POST(
      postJson(
        PATH,
        {
          md5,
          fileName: "VF1TEST0000000001.pdf",
          chunkIndex: 0,
          chunkCount: 1,
          chunkBase64: Buffer.from("%PDF-test").toString("base64"),
        },
        { authorization: bearer(FAKE_PDF_INBOX_TOKEN) },
      ),
    );
    expect(res.status).toBe(200);
    expect(m.receive).toHaveBeenCalledOnce();
  });
});