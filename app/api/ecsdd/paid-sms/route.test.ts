import { afterEach, describe, expect, it, vi } from "vitest";

import { FAKE_ECSDD_PAID_TOKEN, bearer, postJson } from "@/lib/test-incoming-route-helpers";

const m = vi.hoisted(() => ({
  requestLink: vi.fn(async () => ({ status: "ok" as const, number: "+37120000000", body: "test", plate: "ZZ9999" })),
  readAutoSms: vi.fn(
    async (): Promise<{ number: string; body: string; plate: string; createdAt: string; consumedAt?: string } | null> => null,
  ),
  writeAutoSms: vi.fn(async () => undefined),
}));

vi.mock("@/lib/ecsdd-paid", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ecsdd-paid")>();
  return { ...actual, requestEcsddPaidSmsLink: m.requestLink };
});
vi.mock("@/lib/ecsdd-paid-store", () => ({
  readAutoSms: m.readAutoSms,
  writeAutoSms: m.writeAutoSms,
}));

import { GET, POST } from "./route";

const BASE = "https://www.provin.lv/api/ecsdd/paid-sms";

function authedGet(query?: Record<string, string>): Request {
  const u = new URL(BASE);
  if (query) for (const [k, v] of Object.entries(query)) u.searchParams.set(k, v);
  return new Request(u.toString(), { headers: { authorization: bearer(FAKE_ECSDD_PAID_TOKEN) } });
}

describe("/api/ecsdd/paid-sms", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    m.requestLink.mockClear();
    m.readAutoSms.mockClear();
    m.writeAutoSms.mockClear();
  });

  it("bez ECSDD_PAID_API_TOKEN - 401", async () => {
    vi.stubEnv("ECSDD_PAID_API_TOKEN", "");
    expect((await GET(authedGet())).status).toBe(401);
    expect(m.readAutoSms).not.toHaveBeenCalled();
  });

  it("nepareizs Bearer - 401", async () => {
    vi.stubEnv("ECSDD_PAID_API_TOKEN", FAKE_ECSDD_PAID_TOKEN);
    const res = await GET(new Request(BASE, { headers: { authorization: bearer("wrong-token-32-characters-exactly!") } }));
    expect(res.status).toBe(401);
    expect(m.requestLink).not.toHaveBeenCalled();
  });

  it("GET ?query= ar derīgu tokenu", async () => {
    vi.stubEnv("ECSDD_PAID_API_TOKEN", FAKE_ECSDD_PAID_TOKEN);
    const res = await GET(authedGet({ query: "ZZ9999" }));
    expect(res.status).toBe(200);
    expect(m.requestLink).toHaveBeenCalledOnce();
  });

  it("GET bez query: viena reize paņem auto SMS, otra reize none (idempotence)", async () => {
    vi.stubEnv("ECSDD_PAID_API_TOKEN", FAKE_ECSDD_PAID_TOKEN);
    const record = { number: "+37120000001", body: "link", plate: "ZZ9999", createdAt: new Date().toISOString() };
    m.readAutoSms.mockResolvedValueOnce(record).mockResolvedValueOnce({ ...record, consumedAt: new Date().toISOString() });
    const first = await GET(authedGet());
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ status: "ok", number: record.number });
    expect(m.writeAutoSms).toHaveBeenCalledOnce();
    const second = await GET(authedGet());
    expect(await second.json()).toEqual({ status: "none" });
    expect(m.requestLink).not.toHaveBeenCalled();
  });

  it("POST invalid query - 400", async () => {
    vi.stubEnv("ECSDD_PAID_API_TOKEN", FAKE_ECSDD_PAID_TOKEN);
    const res = await POST(postJson(BASE, { query: "!" }, { authorization: bearer(FAKE_ECSDD_PAID_TOKEN) }));
    expect(res.status).toBe(400);
    expect(m.requestLink).not.toHaveBeenCalled();
  });
});