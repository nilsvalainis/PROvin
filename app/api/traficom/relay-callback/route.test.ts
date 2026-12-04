import { afterEach, describe, expect, it, vi } from "vitest";

import { FAKE_ORDER_SESSION, FAKE_RELAY_TOKEN, bearer, postText } from "@/lib/test-incoming-route-helpers";

const m = vi.hoisted(() => ({
  handle: vi.fn(async () => ({ ok: true as const, status: { state: "queued", updatedAt: "2026-01-01T00:00:00.000Z" } })),
}));

vi.mock("@/lib/traficom-fi-auto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/traficom-fi-auto")>();
  return { ...actual, handleTraficomFiRelayEvent: m.handle };
});

import { POST } from "./route";

const PATH = "https://www.provin.lv/api/traficom/relay-callback";

describe("POST /api/traficom/relay-callback", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    m.handle.mockClear();
  });

  it("bez TRAFICOM_RELAY_TOKEN - 401", async () => {
    vi.stubEnv("TRAFICOM_RELAY_TOKEN", "");
    expect((await POST(postText(PATH, "{}", { authorization: bearer(FAKE_RELAY_TOKEN) }))).status).toBe(401);
    expect(m.handle).not.toHaveBeenCalled();
  });

  it("nepareizs tokens - 401", async () => {
    vi.stubEnv("TRAFICOM_RELAY_TOKEN", FAKE_RELAY_TOKEN);
    expect((await POST(postText(PATH, "{}", {}))).status).toBe(401);
  });

  it("pārāk liels ķermenis - 413", async () => {
    vi.stubEnv("TRAFICOM_RELAY_TOKEN", FAKE_RELAY_TOKEN);
    expect((await POST(postText(PATH, "b".repeat(4_600_001), { authorization: bearer(FAKE_RELAY_TOKEN) }))).status).toBe(413);
  });

  it("derīgs notikums - 200", async () => {
    vi.stubEnv("TRAFICOM_RELAY_TOKEN", FAKE_RELAY_TOKEN);
    const body = JSON.stringify({ state: "queued", ref: FAKE_ORDER_SESSION, jobId: "j1", vin: "VF1TEST0000000001" });
    expect((await POST(postText(PATH, body, { authorization: bearer(FAKE_RELAY_TOKEN) }))).status).toBe(200);
    expect(m.handle).toHaveBeenCalledOnce();
  });
});