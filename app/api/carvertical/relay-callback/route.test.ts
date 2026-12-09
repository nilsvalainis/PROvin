import { afterEach, describe, expect, it, vi } from "vitest";

import { FAKE_RELAY_TOKEN, bearer, postText } from "@/lib/test-incoming-route-helpers";

const m = vi.hoisted(() => ({
  handle: vi.fn(async () => ({ ok: true as const, state: "queued" })),
}));

vi.mock("@/lib/carvertical-auto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/carvertical-auto")>();
  return { ...actual, handleCarverticalRelayEvent: m.handle };
});

import { POST } from "./route";

const PATH = "https://www.provin.lv/api/carvertical/relay-callback";

describe("POST /api/carvertical/relay-callback", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    m.handle.mockClear();
  });

  it("bez CARVERTICAL_RELAY_TOKEN - 401", async () => {
    vi.stubEnv("CARVERTICAL_RELAY_TOKEN", "");
    expect((await POST(postText(PATH, "{}", { authorization: bearer(FAKE_RELAY_TOKEN) }))).status).toBe(401);
    expect(m.handle).not.toHaveBeenCalled();
  });

  it("nepareizs tokens - 401", async () => {
    vi.stubEnv("CARVERTICAL_RELAY_TOKEN", FAKE_RELAY_TOKEN);
    expect((await POST(postText(PATH, "{}", {}))).status).toBe(401);
  });

  it("pārāk liels ķermenis - 413", async () => {
    vi.stubEnv("CARVERTICAL_RELAY_TOKEN", FAKE_RELAY_TOKEN);
    expect((await POST(postText(PATH, "y".repeat(64_001), { authorization: bearer(FAKE_RELAY_TOKEN) }))).status).toBe(413);
  });

  it("session awaiting_code - 200", async () => {
    vi.stubEnv("CARVERTICAL_RELAY_TOKEN", FAKE_RELAY_TOKEN);
    const body = JSON.stringify({ kind: "session", state: "awaiting_code" });
    expect((await POST(postText(PATH, body, { authorization: bearer(FAKE_RELAY_TOKEN) }))).status).toBe(200);
    expect(m.handle).toHaveBeenCalledOnce();
  });
});