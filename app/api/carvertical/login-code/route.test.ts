import { afterEach, describe, expect, it, vi } from "vitest";

import { FAKE_PDF_INBOX_TOKEN, bearer, postJson } from "@/lib/test-incoming-route-helpers";

const m = vi.hoisted(() => ({
  submitCode: vi.fn(async () => ({ outcome: "accepted" as const, httpStatus: 200 })),
}));

vi.mock("@/lib/carvertical-auto", () => ({
  submitCarverticalEmailCode: m.submitCode,
}));

import { POST } from "./route";

const PATH = "https://www.provin.lv/api/carvertical/login-code";

describe("POST /api/carvertical/login-code", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    m.submitCode.mockClear();
  });

  it("bez CSDD_PDF_INBOX_TOKEN - 401", async () => {
    vi.stubEnv("CSDD_PDF_INBOX_TOKEN", "");
    expect((await POST(postJson(PATH, { code: "123456" }, { authorization: bearer(FAKE_PDF_INBOX_TOKEN) }))).status).toBe(401);
    expect(m.submitCode).not.toHaveBeenCalled();
  });

  it("nepareizs tokens - 401", async () => {
    vi.stubEnv("CSDD_PDF_INBOX_TOKEN", FAKE_PDF_INBOX_TOKEN);
    expect((await POST(postJson(PATH, { code: "123456" }, {}))).status).toBe(401);
    expect(m.submitCode).not.toHaveBeenCalled();
  });

  it("nederīgs JSON - 400", async () => {
    vi.stubEnv("CSDD_PDF_INBOX_TOKEN", FAKE_PDF_INBOX_TOKEN);
    const res = await POST(
      new Request(PATH, {
        method: "POST",
        headers: { authorization: bearer(FAKE_PDF_INBOX_TOKEN), "content-type": "application/json" },
        body: "not-json",
      }),
    );
    expect(res.status).toBe(400);
    expect(m.submitCode).not.toHaveBeenCalled();
  });

  it("derīgs pieprasījums - submit tiek izsaukts", async () => {
    vi.stubEnv("CSDD_PDF_INBOX_TOKEN", FAKE_PDF_INBOX_TOKEN);
    const res = await POST(
      postJson(PATH, { code: "123456", receivedAt: new Date().toISOString() }, { authorization: bearer(FAKE_PDF_INBOX_TOKEN) }),
    );
    expect(res.status).toBe(200);
    expect(m.submitCode).toHaveBeenCalledOnce();
  });
});