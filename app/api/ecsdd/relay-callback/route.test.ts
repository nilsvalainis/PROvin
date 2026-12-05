import { afterEach, describe, expect, it, vi } from "vitest";

import { FAKE_ORDER_SESSION, FAKE_RELAY_TOKEN, bearer, postText } from "@/lib/test-incoming-route-helpers";

const m = vi.hoisted(() => ({
  handleJob: vi.fn(async () => ({ ok: true as const, status: { state: "queued", updatedAt: "2026-01-01T00:00:00.000Z" } })),
  handleSession: vi.fn(async () => undefined),
}));

vi.mock("@/lib/ecsdd-auto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ecsdd-auto")>();
  return { ...actual, handleEcsddJobEvent: m.handleJob, handleEcsddSessionEvent: m.handleSession };
});

import { POST } from "./route";

const PATH = "https://www.provin.lv/api/ecsdd/relay-callback";

describe("POST /api/ecsdd/relay-callback", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    m.handleJob.mockClear();
    m.handleSession.mockClear();
  });

  it("bez ECSDD_RELAY_TOKEN - 401, bez handler", async () => {
    vi.stubEnv("ECSDD_RELAY_TOKEN", "");
    const res = await POST(postText(PATH, "{}", { authorization: bearer(FAKE_RELAY_TOKEN) }));
    expect(res.status).toBe(401);
    expect(m.handleJob).not.toHaveBeenCalled();
  });

  it("nepareizs Bearer - 401", async () => {
    vi.stubEnv("ECSDD_RELAY_TOKEN", FAKE_RELAY_TOKEN);
    expect((await POST(postText(PATH, "{}", { authorization: bearer("wrong-token-24chars-exactly") }))).status).toBe(401);
    expect(m.handleJob).not.toHaveBeenCalled();
  });

  it("pārāk liels ķermenis - 413", async () => {
    vi.stubEnv("ECSDD_RELAY_TOKEN", FAKE_RELAY_TOKEN);
    const res = await POST(postText(PATH, "x".repeat(200_001), { authorization: bearer(FAKE_RELAY_TOKEN) }));
    expect(res.status).toBe(413);
    expect(m.handleJob).not.toHaveBeenCalled();
  });

  it("nederīgs JSON - 400", async () => {
    vi.stubEnv("ECSDD_RELAY_TOKEN", FAKE_RELAY_TOKEN);
    const res = await POST(postText(PATH, "{not-json", { authorization: bearer(FAKE_RELAY_TOKEN) }));
    expect(res.status).toBe(400);
    expect(m.handleJob).not.toHaveBeenCalled();
  });

  it("derīgs job notikums - 200, handler izsaukts", async () => {
    vi.stubEnv("ECSDD_RELAY_TOKEN", FAKE_RELAY_TOKEN);
    const body = JSON.stringify({
      kind: "job",
      state: "queued",
      ref: FAKE_ORDER_SESSION,
      jobId: "job_test_1",
      query: "ZZ9999",
    });
    const res = await POST(postText(PATH, body, { authorization: bearer(FAKE_RELAY_TOKEN) }));
    expect(res.status).toBe(200);
    expect(m.handleJob).toHaveBeenCalledTimes(1);
  });

  it("nederīgs ref - 400", async () => {
    vi.stubEnv("ECSDD_RELAY_TOKEN", FAKE_RELAY_TOKEN);
    const body = JSON.stringify({ kind: "job", state: "queued", ref: "../evil", jobId: "j1", query: "ZZ9999" });
    const res = await POST(postText(PATH, body, { authorization: bearer(FAKE_RELAY_TOKEN) }));
    expect(res.status).toBe(400);
    expect(m.handleJob).not.toHaveBeenCalled();
  });
});