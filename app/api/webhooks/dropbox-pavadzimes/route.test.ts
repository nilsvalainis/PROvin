import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FAKE_DROPBOX_APP_SECRET } from "@/lib/test-incoming-route-helpers";

const pavadSync = vi.fn(async () => undefined);
const autoparksSync = vi.fn(async () => ({ ok: true as const }));
const afterQueue = vi.hoisted(() => ({ fns: [] as Array<() => unknown> }));

vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: (fn: () => unknown) => {
    afterQueue.fns.push(fn);
  },
}));
vi.mock("@/lib/iriss-pavadzimes-store", () => ({ runIrissPavadzimesDropboxSync: () => pavadSync() }));
vi.mock("@/lib/iriss-autoparks-dropbox-sync", () => ({ runAutoparksDropboxSync: () => autoparksSync() }));

import { GET, POST } from "./route";

function signedPost(body: string, secret: string, sig?: string): Request {
  const signature =
    sig ?? createHmac("sha256", secret).update(body, "utf8").digest("hex");
  return new Request("https://www.provin.lv/api/webhooks/dropbox-pavadzimes", {
    method: "POST",
    headers: { "X-Dropbox-Signature": signature },
    body,
  });
}

describe("Dropbox webhook /api/webhooks/dropbox-pavadzimes", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    pavadSync.mockClear();
    autoparksSync.mockClear();
    afterQueue.fns.length = 0;
  });

  it("GET challenge atgriež plain tekstu", async () => {
    const res = await GET(new Request("https://www.provin.lv/api/webhooks/dropbox-pavadzimes?challenge=abc123"));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("abc123");
  });

  it("GET bez challenge - 400", async () => {
    expect((await GET(new Request("https://www.provin.lv/api/webhooks/dropbox-pavadzimes"))).status).toBe(400);
  });

  it("POST bez DROPBOX_APP_SECRET - 503, bez sinhronizācijas", async () => {
    vi.stubEnv("DROPBOX_APP_SECRET", "");
    const res = await POST(signedPost("{}", FAKE_DROPBOX_APP_SECRET));
    expect(res.status).toBe(503);
    expect(pavadSync).not.toHaveBeenCalled();
    expect(afterQueue.fns).toHaveLength(0);
  });

  it("POST bez paraksta vai ar nepareizu parakstu - 403, bez sinhronizācijas", async () => {
    vi.stubEnv("DROPBOX_APP_SECRET", FAKE_DROPBOX_APP_SECRET);
    const body = '{"list_folder":{"accounts":["dbid:ZZ999"]}}';
    expect((await POST(signedPost(body, FAKE_DROPBOX_APP_SECRET, ""))).status).toBe(403);
    expect((await POST(signedPost(body, FAKE_DROPBOX_APP_SECRET, "deadbeef"))).status).toBe(403);
    expect(pavadSync).not.toHaveBeenCalled();
    expect(afterQueue.fns).toHaveLength(0);
  });

  it("POST ar derīgu parakstu - 200, after() reģistrē sinhronizāciju", async () => {
    vi.stubEnv("DROPBOX_APP_SECRET", FAKE_DROPBOX_APP_SECRET);
    const body = '{"list_folder":{"accounts":["dbid:ZZ999"]}}';
    const res = await POST(signedPost(body, FAKE_DROPBOX_APP_SECRET));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(afterQueue.fns.length).toBeGreaterThan(0);
    for (const fn of afterQueue.fns) await fn();
    expect(pavadSync).toHaveBeenCalledTimes(1);
    expect(autoparksSync).toHaveBeenCalledTimes(1);
  });

  it.todo("P2: GET challenge bez autentifikācijas - jebkurš var apstiprināt Dropbox URL (paredzēts Dropbox verify plūsmā)", () => {});
});