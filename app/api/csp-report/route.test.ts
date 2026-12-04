import { afterEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ record: vi.fn(async () => undefined) }));

vi.mock("@/lib/csp-report-store", () => ({ recordCspReport: m.record }));

import { POST } from "./route";

const URL = "https://www.provin.lv/api/csp-report";

describe("POST /api/csp-report", () => {
  afterEach(() => {
    m.record.mockClear();
  });

  it("pārāk liels ķermenis (content-length) - 204, bez ieraksta", async () => {
    const res = await POST(
      new Request(URL, {
        method: "POST",
        headers: { "content-length": "20000" },
        body: "{}",
      }),
    );
    expect(res.status).toBe(204);
    expect(m.record).not.toHaveBeenCalled();
  });

  it("nederīgs JSON - 204, bez stack atbildē", async () => {
    const res = await POST(new Request(URL, { method: "POST", body: "not-json" }));
    expect(res.status).toBe(204);
    expect(m.record).not.toHaveBeenCalled();
    const text = await res.text();
    expect(text).toBe("");
  });

  it("derīgs CSP ziņojums - 204 un record", async () => {
    const body = JSON.stringify({
      "csp-report": {
        "document-uri": "https://www.provin.lv/lv",
        "violated-directive": "script-src",
        "blocked-uri": "https://evil.example/test.js",
      },
    });
    const res = await POST(new Request(URL, { method: "POST", body }));
    expect(res.status).toBe(204);
    expect(m.record).toHaveBeenCalledOnce();
  });

  it.todo("P2: /api/csp-report nav autentifikācijas - publisks POST (paredzēts pārlūku report-uri)", () => {});
});