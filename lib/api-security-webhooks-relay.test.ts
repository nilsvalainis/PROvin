/**
 * Webhook un relay atzvanīšana: paraksts / Bearer obligāts, bez fona sinhronizācijas.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/iriss-pavadzimes-store", () => ({
  runIrissPavadzimesDropboxSync: vi.fn(async () => undefined),
}));
vi.mock("@/lib/iriss-autoparks-dropbox-sync", () => ({
  runAutoparksDropboxSync: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/lib/dropbox-webhook-signature", () => ({
  verifyDropboxWebhookSignature: vi.fn(() => false),
}));

describe("webhook un relay", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("GET /api/webhooks/dropbox-pavadzimes: bez challenge - 400", async () => {
    const { GET } = await import("@/app/api/webhooks/dropbox-pavadzimes/route");
    const res = await GET(new Request("http://localhost/api/webhooks/dropbox-pavadzimes"));
    expect(res.status).toBe(400);
  });

  it("GET /api/webhooks/dropbox-pavadzimes: ar challenge - 200", async () => {
    const { GET } = await import("@/app/api/webhooks/dropbox-pavadzimes/route");
    const res = await GET(new Request("http://localhost/api/webhooks/dropbox-pavadzimes?challenge=abc123"));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("abc123");
  });

  it("POST /api/webhooks/dropbox-pavadzimes: nekonfigurēts - 503", async () => {
    vi.stubEnv("DROPBOX_APP_SECRET", "");
    const { POST } = await import("@/app/api/webhooks/dropbox-pavadzimes/route");
    const res = await POST(
      new Request("http://localhost/api/webhooks/dropbox-pavadzimes", { method: "POST", body: "{}" }),
    );
    expect(res.status).toBe(503);
  });

  it("POST /api/webhooks/dropbox-pavadzimes: slikts paraksts - 403", async () => {
    vi.stubEnv("DROPBOX_APP_SECRET", "test-dropbox-secret-value");
    const { POST } = await import("@/app/api/webhooks/dropbox-pavadzimes/route");
    const res = await POST(
      new Request("http://localhost/api/webhooks/dropbox-pavadzimes", {
        method: "POST",
        headers: { "X-Dropbox-Signature": "bad" },
        body: "{}",
      }),
    );
    expect(res.status).toBe(403);
  });

  it(
    "POST /api/autodna/relay-callback: bez Bearer - 401",
    async () => {
      const { POST } = await import("@/app/api/autodna/relay-callback/route");
      const res = await POST(new Request("http://localhost/api/autodna/relay-callback", { method: "POST", body: "{}" }));
      expect(res.status).toBe(401);
    },
    20_000,
  );

  it(
    "POST /api/carvertical/relay-callback: bez Bearer - 401",
    async () => {
      const { POST } = await import("@/app/api/carvertical/relay-callback/route");
      const res = await POST(new Request("http://localhost/api/carvertical/relay-callback", { method: "POST", body: "{}" }));
      expect(res.status).toBe(401);
    },
    20_000,
  );

  it(
    "POST /api/traficom/relay-callback: bez Bearer - 401",
    async () => {
      const { POST } = await import("@/app/api/traficom/relay-callback/route");
      const res = await POST(new Request("http://localhost/api/traficom/relay-callback", { method: "POST", body: "{}" }));
      expect(res.status).toBe(401);
    },
    20_000,
  );

  it(
    "POST /api/ltab/relay-callback: bez Bearer - 401",
    async () => {
      const { POST } = await import("@/app/api/ltab/relay-callback/route");
      const res = await POST(new Request("http://localhost/api/ltab/relay-callback", { method: "POST", body: "{}" }));
      expect(res.status).toBe(401);
    },
    20_000,
  );
});