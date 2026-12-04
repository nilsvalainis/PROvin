import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  bumpEnvAdminSessionVersion,
  isB2bPartnerSessionTokenLive,
  isEnvAdminPasswordSessionLive,
  isSignedSessionTokenRevoked,
  readEnvAdminSessionVersion,
  resetSessionRevocationPositiveCacheForTests,
  revokeSignedSessionToken,
  sessionTokenRevocationRedisKey,
} from "@/lib/server-session-revocation";

const env = {
  UPSTASH_REDIS_REST_URL: "https://redis.example",
  UPSTASH_REDIS_REST_TOKEN: "t",
} as unknown as NodeJS.ProcessEnv;

const store = new Map<string, string>();

function mockRedisFetch(): typeof fetch {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    void input;
    const commands = JSON.parse(String(init?.body)) as (string | number)[][];
    const results = commands.map((cmd) => {
      const op = String(cmd[0]);
      const key = String(cmd[1]);
      if (op === "GET") return { result: store.has(key) ? store.get(key) : null };
      if (op === "SET") {
        store.set(key, String(cmd[2]));
        return { result: "OK" };
      }
      if (op === "INCR") {
        const n = (Number(store.get(key)) || 0) + 1;
        store.set(key, String(n));
        return { result: n };
      }
      return { result: null };
    });
    return new Response(JSON.stringify(results), { status: 200 });
  }) as typeof fetch;
}

describe("server session revocation (mock Redis)", () => {
  beforeEach(() => {
    store.clear();
    resetSessionRevocationPositiveCacheForTests();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logout anulē konkrēto env admin tokenu", async () => {
    const fetchImpl = mockRedisFetch();
    const exp = Date.now() + 3600_000;
    const token = "payload.sig";
    const opts = { env, fetchImpl };

    expect(await isEnvAdminPasswordSessionLive(token, { exp, ver: 0 }, opts)).toBe(true);
    await revokeSignedSessionToken(token, exp, opts);
    expect(store.has(sessionTokenRevocationRedisKey(token))).toBe(true);
    expect(await isEnvAdminPasswordSessionLive(token, { exp, ver: 0 }, opts)).toBe(false);
    expect(await isSignedSessionTokenRevoked(token, opts)).toBe(true);
  });

  it("logout_all palielina versiju un noraida vecos tokenus", async () => {
    const fetchImpl = mockRedisFetch();
    const opts = { env, fetchImpl };
    const exp = Date.now() + 3600_000;
    expect(await readEnvAdminSessionVersion(opts)).toBe(0);
    const v = await bumpEnvAdminSessionVersion(opts);
    expect(v).toBe(1);
    expect(await isEnvAdminPasswordSessionLive("t-old", { exp, ver: 0 }, opts)).toBe(false);
    expect(await isEnvAdminPasswordSessionLive("t-new", { exp, ver: 1 }, opts)).toBe(true);
  });

  it("bez Redis env fail-open: nekas nesalūzt", async () => {
    const exp = Date.now() + 3600_000;
    const token = "any.token";
    expect(await isEnvAdminPasswordSessionLive(token, { exp, ver: 0 }, { env: {} as NodeJS.ProcessEnv })).toBe(true);
    await revokeSignedSessionToken(token, exp, { env: {} as NodeJS.ProcessEnv });
    expect(await isSignedSessionTokenRevoked(token, { env: {} as NodeJS.ProcessEnv })).toBe(false);
  });

  it("B2B partnera tokens pēc logout vairs nedera", async () => {
    const fetchImpl = mockRedisFetch();
    const opts = { env, fetchImpl };
    const exp = Date.now() + 3600_000;
    const token = "partner.payload.sig";
    expect(await isB2bPartnerSessionTokenLive(token, { exp }, opts)).toBe(true);
    await revokeSignedSessionToken(token, exp, opts);
    expect(await isB2bPartnerSessionTokenLive(token, { exp }, opts)).toBe(false);
  });
});