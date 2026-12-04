import { afterEach, describe, expect, it, vi } from "vitest";

import { FAKE_ORDER_SESSION, FAKE_RELAY_TOKEN, bearer, postText } from "@/lib/test-incoming-route-helpers";

const m = vi.hoisted(() => ({
  handle: vi.fn(async () => ({ ok: true as const, status: { state: "queued", updatedAt: "2026-01-01T00:00:00.000Z" } })),
}));

vi.mock("@/lib/ltab-auto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ltab-auto")>();
  return { ...actual, handleLtabRelayEvent: m.handle };
});

import { POST } from "./route";

const PATH = "https://www.provin.lv/api/ltab/relay-callback";

describe("POST /api/ltab/relay-callback", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    m.handle.mockClear();
  });

  it("fail closed bez LTAB_RELAY_TOKEN - 401", async () => {
    vi.stubEnv("LTAB_RELAY_TOKEN", "");
    const res = await POST(postText(PATH, "{}", { authorization: bearer(FAKE_RELAY_TOKEN) }));
    expect(res.status).toBe(401);
    expect(m.handle).not.toHaveBeenCalled();
  });

  it("nepareizs tokens - 401", async () => {
    vi.stubEnv("LTAB_RELAY_TOKEN", FAKE_RELAY_TOKEN);
    expect((await POST(postText(PATH, "{}", { authorization: bearer("x".repeat(24)) }))).status).toBe(401);
  });

  it("pārāk liels ķermenis - 413", async () => {
    vi.stubEnv("LTAB_RELAY_TOKEN", FAKE_RELAY_TOKEN);
    expect((await POST(postText(PATH, "a".repeat(4_400_001), { authorization: bearer(FAKE_RELAY_TOKEN) }))).status).toBe(413);
    expect(m.handle).not.toHaveBeenCalled();
  });

  it("derīgs notikums - 200", async () => {
    vi.stubEnv("LTAB_RELAY_TOKEN", FAKE_RELAY_TOKEN);
    const body = JSON.stringify({ state: "queued", ref: FAKE_ORDER_SESSION, jobId: "j1", plate: "ZZ9999" });
    const res = await POST(postText(PATH, body, { authorization: bearer(FAKE_RELAY_TOKEN) }));
    expect(res.status).toBe(200);
    expect(m.handle).toHaveBeenCalledOnce();
  });
});