import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const stripeMocks = vi.hoisted(() => ({
  constructEvent: vi.fn(),
  invalidateCache: vi.fn(),
  tryBegin: vi.fn(),
  completeEvent: vi.fn(),
  releaseEvent: vi.fn(),
  stripeSig: "sig_test_valid",
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "stripe-signature": stripeMocks.stripeSig }),
}));
vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    webhooks: { constructEvent: stripeMocks.constructEvent },
    checkout: {
      sessions: { retrieve: async () => ({ id: "cs_test_zz999", payment_status: "paid", metadata: {} }) },
    },
  }),
}));
vi.mock("@/lib/stripe-webhook-dedupe-store", () => ({
  tryBeginStripeEvent: stripeMocks.tryBegin,
  completeStripeEvent: stripeMocks.completeEvent,
  releaseStripeEvent: stripeMocks.releaseEvent,
}));
vi.mock("@/lib/admin-unpaid-orders", () => ({
  invalidateUnpaidCheckoutListCache: stripeMocks.invalidateCache,
}));

const dropboxMocks = vi.hoisted(() => ({
  syncPavad: vi.fn(async () => ({ ok: true })),
  syncAutoparks: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@/lib/iriss-pavadzimes-store", () => ({
  runIrissPavadzimesDropboxSync: dropboxMocks.syncPavad,
}));
vi.mock("@/lib/iriss-autoparks-dropbox-sync", () => ({
  runAutoparksDropboxSync: dropboxMocks.syncAutoparks,
}));
vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, after: (fn: () => void) => fn() };
});

const ecsddMocks = vi.hoisted(() => ({
  handleSession: vi.fn(async () => undefined),
  handleJob: vi.fn(async () => ({ ok: true, status: { state: "result" }, httpStatus: 200 })),
}));

vi.mock("@/lib/ecsdd-auto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ecsdd-auto")>();
  return {
    ...actual,
    handleEcsddSessionEvent: ecsddMocks.handleSession,
    handleEcsddJobEvent: ecsddMocks.handleJob,
  };
});

import { verifyEcsddRelayToken } from "@/lib/ecsdd-auto";
import { verifyPavadzimesSyncSecret } from "@/lib/pavadzimes-sync-secret";

describe("Stripe webhook POST uzvedība (mock)", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_test_zz999");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_zz999");
    stripeMocks.stripeSig = "sig_test_valid";
    stripeMocks.constructEvent.mockReset();
    stripeMocks.invalidateCache.mockReset();
    stripeMocks.tryBegin.mockReset();
    stripeMocks.completeEvent.mockReset();
    stripeMocks.releaseEvent.mockReset();
    stripeMocks.constructEvent.mockImplementation((_raw: string, sig: string) => {
      if (sig !== "sig_test_valid") throw new Error("Invalid signature");
      return { type: "checkout.session.expired", id: "evt_zz999_expired", data: { object: { id: "cs_test_zz999" } } };
    });
    stripeMocks.tryBegin.mockResolvedValue(true);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  async function postStripe(body = "{}") {
    const { POST } = await import("@/app/api/webhooks/stripe/route");
    const res = await POST(new Request("http://localhost/api/webhooks/stripe", { method: "POST", body }));
    return { status: res.status, json: (await res.json()) as Record<string, unknown> };
  }

  it("noraida bez STRIPE_WEBHOOK_SECRET un neizsauc constructEvent", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    const { status } = await postStripe();
    expect(status).toBe(500);
    expect(stripeMocks.constructEvent).not.toHaveBeenCalled();
    expect(stripeMocks.invalidateCache).not.toHaveBeenCalled();
  });

  it("noraida bez stripe-signature", async () => {
    stripeMocks.stripeSig = "";
    const { status } = await postStripe();
    expect(status).toBe(400);
    expect(stripeMocks.constructEvent).not.toHaveBeenCalled();
  });

  it("noraida ar nederīgu parakstu un neapstrādā", async () => {
    stripeMocks.stripeSig = "sig_bad";
    const { status } = await postStripe();
    expect(status).toBe(400);
    expect(stripeMocks.invalidateCache).not.toHaveBeenCalled();
    expect(stripeMocks.tryBegin).not.toHaveBeenCalled();
  });

  it("derīgs constructEvent -> apstrāde (expired cache)", async () => {
    const { status, json } = await postStripe('{"id":"evt"}');
    expect(status).toBe(200);
    expect(json.received).toBe(true);
    expect(stripeMocks.constructEvent).toHaveBeenCalled();
    expect(stripeMocks.invalidateCache).toHaveBeenCalledTimes(1);
  });

  it("atkārtots checkout.completed event id -> duplicate, fulfill ķēde nestartē", async () => {
    stripeMocks.constructEvent.mockImplementation(() => ({
      type: "checkout.session.completed",
      id: "evt_zz999_dup",
      data: { object: { id: "cs_test_zz999", metadata: {} } },
    }));
    stripeMocks.tryBegin.mockResolvedValue(false);
    const { status, json } = await postStripe();
    expect(status).toBe(200);
    expect(json.duplicate).toBe(true);
    expect(stripeMocks.tryBegin).toHaveBeenCalledWith("evt_zz999_dup");
    expect(stripeMocks.completeEvent).not.toHaveBeenCalled();
  });
});

describe("Dropbox webhook POST uzvedība (mock)", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.stubEnv("DROPBOX_APP_SECRET", "dropbox_secret_zz999");
    dropboxMocks.syncPavad.mockClear();
    dropboxMocks.syncAutoparks.mockClear();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  async function postDropbox(body: string, sig: string | null) {
    const { POST } = await import("@/app/api/webhooks/dropbox-pavadzimes/route");
    const headers: Record<string, string> = {};
    if (sig) headers["X-Dropbox-Signature"] = sig;
    const res = await POST(
      new Request("http://localhost/api/webhooks/dropbox-pavadzimes", { method: "POST", body, headers }),
    );
    return res.status;
  }

  it("trūkst DROPBOX_APP_SECRET -> 503, sync nepalaižas", async () => {
    vi.stubEnv("DROPBOX_APP_SECRET", "");
    const status = await postDropbox("{}", "ab");
    expect(status).toBe(503);
    expect(dropboxMocks.syncPavad).not.toHaveBeenCalled();
  });

  it("nederīgs paraksts -> 403", async () => {
    const status = await postDropbox("{}", "deadbeef");
    expect(status).toBe(403);
    expect(dropboxMocks.syncPavad).not.toHaveBeenCalled();
  });

  it("derīgs paraksts -> 200 un sync", async () => {
    const body = '{"list_folder":{"accounts":["dbid:ZZ999"]}}';
    const sig = createHmac("sha256", "dropbox_secret_zz999").update(body, "utf8").digest("hex");
    const status = await postDropbox(body, sig);
    expect(status).toBe(200);
    expect(dropboxMocks.syncPavad).toHaveBeenCalled();
  });
});

describe("e.csdd relay callback POST uzvedība (mock)", () => {
  beforeEach(() => {
    ecsddMocks.handleSession.mockClear();
    ecsddMocks.handleJob.mockClear();
    vi.stubEnv("ECSDD_RELAY_TOKEN", "relay_token_zz999_16");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  async function postRelay(auth: string | null, body: string) {
    const { POST } = await import("@/app/api/ecsdd/relay-callback/route");
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (auth) headers.authorization = auth;
    const res = await POST(new Request("http://localhost/api/ecsdd/relay-callback", { method: "POST", body, headers }));
    return res.status;
  }

  it("401 bez handler izsaukuma", async () => {
    const status = await postRelay(null, JSON.stringify({ kind: "session", session: { state: "idle" } }));
    expect(status).toBe(401);
    expect(ecsddMocks.handleSession).not.toHaveBeenCalled();
    expect(ecsddMocks.handleJob).not.toHaveBeenCalled();
  });

  it("401 ar nepareizu tokenu", async () => {
    const status = await postRelay("Bearer wrong", "{}");
    expect(status).toBe(401);
    expect(ecsddMocks.handleJob).not.toHaveBeenCalled();
  });

  it("200 ar derīgu tokenu pirms apstrādes", async () => {
    expect(verifyEcsddRelayToken("Bearer relay_token_zz999_16")).toBe(true);
    const status = await postRelay(
      "Bearer relay_token_zz999_16",
      JSON.stringify({ kind: "session", session: { state: "awaiting_smartid", verificationCode: "ZZ99" } }),
    );
    expect(status).toBe(200);
    expect(ecsddMocks.handleSession).toHaveBeenCalledTimes(1);
  });
});

describe("iriss pavadzīmju sync POST uzvedība (mock)", () => {
  beforeEach(() => {
    dropboxMocks.syncPavad.mockClear();
    vi.stubEnv("PAVADZIMES_SYNC_SECRET", "pav_sync_secret_zz999");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("401 bez noslēpuma, sync netiek izsaukts", async () => {
    const { POST } = await import("@/app/api/iriss/pavadzimes/sync/route");
    const res = await POST(new Request("http://localhost/api/iriss/pavadzimes/sync", { method: "POST" }));
    expect(res.status).toBe(401);
    expect(dropboxMocks.syncPavad).not.toHaveBeenCalled();
  });

  it("200 ar x-sync-secret", async () => {
    expect(verifyPavadzimesSyncSecret("pav_sync_secret_zz999")).toBe(true);
    const { POST } = await import("@/app/api/iriss/pavadzimes/sync/route");
    const res = await POST(
      new Request("http://localhost/api/iriss/pavadzimes/sync", {
        method: "POST",
        headers: { "x-sync-secret": "pav_sync_secret_zz999" },
      }),
    );
    expect(res.status).toBe(200);
    expect(dropboxMocks.syncPavad).toHaveBeenCalledTimes(1);
  });
});