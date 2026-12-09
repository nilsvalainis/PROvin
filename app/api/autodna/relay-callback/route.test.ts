import { afterEach, describe, expect, it, vi } from "vitest";

import { FAKE_ORDER_SESSION, FAKE_RELAY_TOKEN, bearer, postText } from "@/lib/test-incoming-route-helpers";

const m = vi.hoisted(() => ({
  handle: vi.fn(async () => ({ ok: true as const, state: "queued" })),
}));

vi.mock("@/lib/autodna-auto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/autodna-auto")>();
  return { ...actual, handleAutodnaRelayEvent: m.handle };
});

import { POST } from "./route";

const PATH = "https://www.provin.lv/api/autodna/relay-callback";

describe("POST /api/autodna/relay-callback", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    m.handle.mockClear();
  });

  it("bez AUTODNA_RELAY_TOKEN - 401", async () => {
    vi.stubEnv("AUTODNA_RELAY_TOKEN", "");
    expect((await POST(postText(PATH, "{}", { authorization: bearer(FAKE_RELAY_TOKEN) }))).status).toBe(401);
    expect(m.handle).not.toHaveBeenCalled();
  });

  it("nepareizs tokens - 401", async () => {
    vi.stubEnv("AUTODNA_RELAY_TOKEN", FAKE_RELAY_TOKEN);
    expect((await POST(postText(PATH, "{}", { authorization: "Bearer wrong" }))).status).toBe(401);
  });

  it("pārāk liels ķermenis - 413", async () => {
    vi.stubEnv("AUTODNA_RELAY_TOKEN", FAKE_RELAY_TOKEN);
    expect((await POST(postText(PATH, "z".repeat(64_001), { authorization: bearer(FAKE_RELAY_TOKEN) }))).status).toBe(413);
  });

  it("balance notikums - 200", async () => {
    vi.stubEnv("AUTODNA_RELAY_TOKEN", FAKE_RELAY_TOKEN);
    const body = JSON.stringify({ kind: "balance", credits: 12 });
    expect((await POST(postText(PATH, body, { authorization: bearer(FAKE_RELAY_TOKEN) }))).status).toBe(200);
    expect(m.handle).toHaveBeenCalledOnce();
  });

  it("job notikums - 200", async () => {
    vi.stubEnv("AUTODNA_RELAY_TOKEN", FAKE_RELAY_TOKEN);
    const body = JSON.stringify({
      kind: "job",
      state: "queued",
      ref: FAKE_ORDER_SESSION,
      jobId: "j1",
      vin: "VF1TEST0000000001",
    });
    expect((await POST(postText(PATH, body, { authorization: bearer(FAKE_RELAY_TOKEN) }))).status).toBe(200);
  });
});