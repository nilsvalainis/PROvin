import { afterEach, describe, expect, it, vi } from "vitest";

import { FAKE_OPERATOR_ORDER_SECRET, postJson } from "@/lib/test-incoming-route-helpers";

const m = vi.hoisted(() => ({
  createOrder: vi.fn(async () => ({ ok: true as const, sessionId: "cs_test_ZZ9999" })),
}));

vi.mock("@/lib/create-operator-order", () => ({
  createOperatorOrderWithFields: m.createOrder,
}));
vi.mock("@/lib/order-dropbox", () => ({ ensureOrderDropboxFolderSafe: async () => undefined }));
vi.mock("@/lib/order-vin-scan-run", () => ({ runOrderFreeVinScan: async () => undefined }));
vi.mock("@/lib/order-plate-vin-resolve", () => ({ resolveOrderVinFromPlate: async () => null }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ ok: true, retryAfterSec: 0 }),
}));

import { POST } from "./route";

const PATH = "https://www.provin.lv/api/operator-order";

const validBody = {
  vin: "VF1TEST0000000001",
  email: "tests@example.com",
  phone: "20000000",
  listingUrl: "",
};

describe("POST /api/operator-order", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    m.createOrder.mockClear();
  });

  it("bez OPERATOR_ORDER_SECRET - 503", async () => {
    vi.stubEnv("OPERATOR_ORDER_SECRET", "");
    expect((await POST(postJson(PATH, validBody, { "x-operator-order-key": FAKE_OPERATOR_ORDER_SECRET }))).status).toBe(503);
    expect(m.createOrder).not.toHaveBeenCalled();
  });

  it("nepareizs atslēga - 401", async () => {
    vi.stubEnv("OPERATOR_ORDER_SECRET", FAKE_OPERATOR_ORDER_SECRET);
    expect((await POST(postJson(PATH, validBody, { "x-operator-order-key": "wrong-secret-value12" }))).status).toBe(401);
    expect(m.createOrder).not.toHaveBeenCalled();
  });

  it("nederīgs JSON - 400", async () => {
    vi.stubEnv("OPERATOR_ORDER_SECRET", FAKE_OPERATOR_ORDER_SECRET);
    const res = await POST(
      new Request(PATH, {
        method: "POST",
        headers: { "x-operator-order-key": FAKE_OPERATOR_ORDER_SECRET, "content-type": "application/json" },
        body: "{",
      }),
    );
    expect(res.status).toBe(400);
    expect(m.createOrder).not.toHaveBeenCalled();
  });
});