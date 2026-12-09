import { afterEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ record: vi.fn(async () => undefined) }));

vi.mock("@/lib/vin-check-stats-store", () => ({ recordVinCheckEvent: m.record }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ ok: true, retryAfterSec: 0 }),
}));

import { POST } from "./route";

const URL = "https://www.provin.lv/api/vin-dekoders/event";

describe("POST /api/vin-dekoders/event", () => {
  afterEach(() => {
    m.record.mockClear();
  });

  it("nederīgs JSON - 204, bez ieraksta", async () => {
    const res = await POST(new Request(URL, { method: "POST", body: "bad" }));
    expect(res.status).toBe(204);
    expect(m.record).not.toHaveBeenCalled();
  });

  it("nezināms cta - 204, bez ieraksta", async () => {
    const res = await POST(
      new Request(URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cta: "hack" }) }),
    );
    expect(res.status).toBe(204);
    expect(m.record).not.toHaveBeenCalled();
  });

  it("derīgs cta - record vienreiz", async () => {
    const body = JSON.stringify({ cta: "cta_audit", src: "direct" });
    const res = await POST(new Request(URL, { method: "POST", headers: { "content-type": "application/json" }, body }));
    expect(res.status).toBe(204);
    expect(m.record).toHaveBeenCalledOnce();
  });

  it.todo("P2: /api/vin-dekoders/event nav paraksta - tikai rate limit (publisks CTA skaitītājs)", () => {});
});