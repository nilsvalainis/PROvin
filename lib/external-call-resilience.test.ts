/**
 * Ārējo HTTP/SDK izsaukumu noturība (lib slānis; app/api maršruti izmanto šīs funkcijas).
 * Tīkls un maksas API vienmēr ar mock.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { emptyCsddTechData, fetchCsddTechData, parseCsddTechDataXml } from "@/lib/csdd-tech-data";
import { buildOneautoProductResult } from "@/lib/oneauto-product-result";
import { testEnv } from "@/lib/test-process-env";

vi.mock("server-only", () => ({}));

const VIN = "WVWZZZ7NZEV015204";
const PLATE = "ZZ9999";

const csddEnv = {
  CSDD_RELAY_URL: "https://relay.test.invalid/csdd",
  CSDD_RELAY_TOKEN: "test_relay_token_32_chars_min_xx",
};

function hangUntilAbort(init?: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    const signal = init?.signal;
    if (!signal) {
      reject(new Error("expected_abort_signal"));
      return;
    }
    if (signal.aborted) {
      reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
      return;
    }
    signal.addEventListener("abort", () => {
      reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
    });
  });
}

describe("CSDD relejs (lib/csdd-tech-data.ts)", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("pieprasījumam ir AbortSignal; lēna atbilde beidzas ar noildzi, ne karājas", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => hangUntilAbort(init));

    const p = fetchCsddTechData(PLATE, { env: csddEnv, timeoutMs: 800 });
    await vi.advanceTimersByTimeAsync(800);
    const res = await p;

    expect(res).toEqual({ found: false, message: "CSDD pieprasījums noildza" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((fetchMock.mock.calls[0] as [string, RequestInit])[1].signal).toBeDefined();
  });

  it("HTTP 5xx un 429 atgriež kontrolētu found:false, bez throw", async () => {
    for (const status of [500, 502, 503, 429]) {
      fetchMock.mockResolvedValueOnce(new Response("upstream", { status }));
      const res = await fetchCsddTechData(PLATE, { env: csddEnv });
      expect(res.found).toBe(false);
      expect(res.message).toContain(String(status));
    }
  });

  it("tīkla kļūda un nederīga XML atbilde nesalauž formu - tikai found:false", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await fetchCsddTechData(PLATE, { env: csddEnv })).toMatchObject({
      found: false,
      message: "Neizdevās sasniegt CSDD releju",
    });

    fetchMock.mockResolvedValueOnce(
      new Response("{not-xml", { status: 200, headers: { "content-type": "text/html" } }),
    );
    const bad = await fetchCsddTechData(PLATE, { env: csddEnv });
    expect(bad.found).toBe(false);
    expect(parseCsddTechDataXml("{not-xml").found).toBe(false);
  });

  it("daļēji tukšs TL_DATI dod tukšus laukus, ne izņēmumu", () => {
    const res = parseCsddTechDataXml("<TL_DATI><RN></RN><VIN></VIN></TL_DATI>");
    expect(res).toEqual({ found: false, message: "CSDD reģistrā šāds numurs netika atrasts" });
    expect(emptyCsddTechData().vin).toBe("");
  });
});

describe("MINI checkout maršruts (app/api/checkout/mini-csdd/route.ts)", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("CSDD kļūda/taimauts atgriež variant normal bez stack klientam", async () => {
    vi.doMock("@/lib/rate-limit", () => ({
      checkRateLimit: vi.fn(async () => ({ ok: true })),
    }));
    vi.doMock("@/lib/vin-check-stats-store", () => ({
      recordVinCheckEvent: vi.fn(async () => undefined),
    }));
    vi.doMock("@/lib/csdd-tech-data-counted", () => ({
      fetchCsddTechDataCounted: vi.fn(async () => ({
        found: false,
        message: "CSDD pieprasījums noildza",
      })),
    }));

    const { POST } = await import("@/app/api/checkout/mini-csdd/route");
    const req = new Request("http://localhost/api/checkout/mini-csdd", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.10" },
      body: JSON.stringify({ vin: VIN }),
    });
    const res = await POST(req);
    const body = await res.json();
    expect(body).toEqual({ variant: "normal" });
    expect(JSON.stringify(body)).not.toMatch(/stack|Error:|at /i);
  });

  it("negaidīts throw no CSDD slāņa - joprojām normal, bez stack", async () => {
    vi.doMock("@/lib/rate-limit", () => ({
      checkRateLimit: vi.fn(async () => ({ ok: true })),
    }));
    vi.doMock("@/lib/csdd-tech-data-counted", () => ({
      fetchCsddTechDataCounted: vi.fn(async () => {
        throw new Error("internal_only_detail_xyz");
      }),
    }));

    const { POST } = await import("@/app/api/checkout/mini-csdd/route");
    const req = new Request("http://localhost/api/checkout/mini-csdd", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.11" },
      body: JSON.stringify({ vin: VIN }),
    });
    const text = JSON.stringify(await (await POST(req)).json());
    expect(text).toContain('"normal"');
    expect(text).not.toContain("internal_only_detail");
    expect(text).not.toMatch(/stack/i);
  });
});

describe("Outvin API (lib/outvin-api.ts)", () => {
  const outvinEnv = testEnv({
    OUTVIN_EMAIL: "outvin-test@example.invalid",
    OUTVIN_PASSWORD: "fake_outvin_password",
    OUTVIN_BASE_URL: "https://api.outvin.test/v1/",
  });

  beforeEach(() => {
    vi.stubEnv("OUTVIN_EMAIL", outvinEnv.OUTVIN_EMAIL!);
    vi.stubEnv("OUTVIN_PASSWORD", outvinEnv.OUTVIN_PASSWORD!);
    vi.stubEnv("OUTVIN_BASE_URL", outvinEnv.OUTVIN_BASE_URL!);
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("429/5xx/šķidra JSON atbilde - strukturēts ok:false, bez throw (izņemot auth)", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { fetchOutvinHistoryResult } = await import("@/lib/outvin-api");

    fetchMock.mockResolvedValueOnce(new Response('{"partial":', { status: 200 }));
    const odd = await fetchOutvinHistoryResult(VIN, 1);
    expect(odd.ok).toBe(true);
    expect(odd.body).toEqual(expect.objectContaining({ raw: expect.any(String) }));

    fetchMock.mockResolvedValueOnce(new Response("", { status: 429 }));
    const limited = await fetchOutvinHistoryResult(VIN, 1);
    expect(limited).toMatchObject({ ok: false, skipReason: "rate_limited", body: null });

    fetchMock.mockResolvedValueOnce(new Response("error", { status: 503 }));
    const down = await fetchOutvinHistoryResult(VIN, 1);
    expect(down.ok).toBe(false);
    expect(down.skipReason).toMatch(/server_503/);
    expect(down.body).toBeNull();
  });

  it("lēns Outvin beidzas ar timeout skipReason, bez atkārtota pieprasījuma", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => hangUntilAbort(init));
    vi.stubGlobal("fetch", fetchMock);

    const { fetchOutvinHistoryResult } = await import("@/lib/outvin-api");
    const p = fetchOutvinHistoryResult(VIN, 1, { timeoutMs: 600 });
    await vi.advanceTimersByTimeAsync(600);
    const res = await p;

    expect(res).toMatchObject({ ok: false, skipReason: "timeout", body: null });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((fetchMock.mock.calls[0] as [string, RequestInit])[1].signal).toBeDefined();
  });
});

describe("OneAuto API (lib/oneauto-api.ts)", () => {
  beforeEach(() => {
    vi.stubEnv("ONEAUTO_API_KEY", "oneauto_fake_api_key_1234567890");
    vi.stubEnv("ONEAUTO_API_BASE_URL", "https://api.oneauto.test");
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("5xx un 429 klasificē kā kļūdu bez throw (buildOneautoProductResult)", () => {
    for (const status of [502, 503]) {
      const r = buildOneautoProductResult({ ok: false, status, payload: { error: "upstream" } });
      expect(r.ok).toBe(false);
      expect(r.error).toBe("upstream_error");
      expect(r.payload).toBeTruthy();
    }
    expect(buildOneautoProductResult({ ok: false, status: 429, payload: { error: "rate" } }).ok).toBe(false);
    const rawJson = buildOneautoProductResult({ ok: false, status: 500, payload: { raw: "not-json" } });
    expect(rawJson.ok).toBe(false);
  });

  it("202 poll ir ierobežots (max 40 atkārtojumi), ne bezgalīgs", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockImplementation(async () => {
      return new Response(JSON.stringify({ success: true, request_id: "req-poll-1" }), {
        status: 202,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    vi.doMock("@/lib/admin-costs-persist", () => ({ persistPaidSourceCostAsync: vi.fn(async () => undefined) }));
    vi.doMock("@/lib/admin-costs-live", () => ({ adminCostsEurToUsd: () => 1.08 }));
    vi.doMock("@/lib/oneauto-daily-spend-store", () => ({ recordOneautoDailySpend: vi.fn(async () => undefined) }));

    const { fetchOneautoProducts } = await import("@/lib/oneauto-api");
    const p = fetchOneautoProducts({ vin: VIN, products: ["vin_decoder"] });
    await vi.runAllTimersAsync();
    const out = await p;

    expect(out.results.vin_decoder?.error).toBe("pending");
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(41);
  });

  it("lēns GET beidzas ar timeout kļūdu, bez atkārtota maksas pieprasījuma", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => hangUntilAbort(init));
    vi.stubGlobal("fetch", fetchMock);

    vi.doMock("@/lib/admin-costs-persist", () => ({ persistPaidSourceCostAsync: vi.fn(async () => undefined) }));
    vi.doMock("@/lib/admin-costs-live", () => ({ adminCostsEurToUsd: () => 1.08 }));
    vi.doMock("@/lib/oneauto-daily-spend-store", () => ({ recordOneautoDailySpend: vi.fn(async () => undefined) }));

    const { fetchOneautoProducts } = await import("@/lib/oneauto-api");
    const p = fetchOneautoProducts({ vin: VIN, products: ["vin_decoder"], timeoutMs: 500 });
    await vi.advanceTimersByTimeAsync(500);
    const out = await p;

    expect(out.results.vin_decoder?.error).toBe("timeout");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((fetchMock.mock.calls[0] as [string, RequestInit])[1].signal).toBeDefined();
  });
});

describe("autoDNA API (lib/autodna-api.ts)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("5xx un nederīgs JSON atgriež autodna_upstream_error / invalid_response, ne throw", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("oops", { status: 502, headers: { "content-type": "application/json" } }))
      .mockResolvedValueOnce(new Response("{broken", { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const { autodnaGetReport } = await import("@/lib/autodna-api");
    const cfg = {
      baseUrl: "https://api.autodna.test/api/",
      email: "dna@example.invalid",
      apiKey: "fake_autodna_key_12345678",
    };

    const down = await autodnaGetReport({ vin: VIN }, cfg);
    expect(down.ok).toBe(false);
    if (down.ok) throw new Error("expected failure");
    expect(down.code).toBe("autodna_upstream_error");

    const badJson = await autodnaGetReport({ vin: VIN }, cfg);
    expect(badJson.ok).toBe(false);
    if (badJson.ok) throw new Error("expected failure");
    expect(badJson.code).toBe("autodna_invalid_response");
    expect(badJson.message).not.toMatch(/stack/i);
  });

  it("lēns multipart POST beidzas ar code timeout, bez atkārtota pieprasījuma", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => hangUntilAbort(init));
    vi.stubGlobal("fetch", fetchMock);

    const { autodnaGetReport } = await import("@/lib/autodna-api");
    const cfg = {
      baseUrl: "https://api.autodna.test/api/",
      email: "dna@example.invalid",
      apiKey: "fake_autodna_key_12345678",
    };

    const p = autodnaGetReport({ vin: VIN }, cfg, { timeoutMs: 700 });
    await vi.advanceTimersByTimeAsync(700);
    const res = await p;

    expect(res.ok).toBe(false);
    if (res.ok) throw new Error("expected failure");
    expect(res.code).toBe("timeout");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((fetchMock.mock.calls[0] as [string, RequestInit])[1].signal).toBeDefined();
  });
});

describe("IRISS izsoļu relejs (lib/iriss-listings-relay.ts)", () => {
  const cfg = { baseUrl: "https://relay.test.invalid/listings", token: "t".repeat(32), timeoutMs: 5_000 };

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it(
    "lēns fetch tiek pārtraukts ar timeoutMs; atgriež fetch_failed, ne throw",
    async () => {
      const { fetchViaIrissRelay } = await import("@/lib/iriss-listings-relay");
      const src = {
        platform: "openline" as const,
        sourceUrl: "https://www.openlane.eu/en/findcar",
        orderId: "ord-test",
        orderBrandModel: "Volvo",
      };

      const started = Date.now();
      const r = await fetchViaIrissRelay(cfg, src, {
        timeoutMs: 120,
        fetchImpl: (_url, init) => hangUntilAbort(init),
      });
      const elapsed = Date.now() - started;

      expect(r.status).toBe("fetch_failed");
      expect(r.note).toMatch(/neatbildēja/i);
      expect(r.vehicles).toEqual([]);
      expect(elapsed).toBeLessThan(2_000);
    },
    5_000,
  );

  it("bojāts JSON ķermenis kļūst par fetch_failed piezīmi", async () => {
    const { fetchViaIrissRelay } = await import("@/lib/iriss-listings-relay");
    const r = await fetchViaIrissRelay(
      cfg,
      {
        platform: "openline",
        sourceUrl: "https://www.openlane.eu/en/findcar",
        orderId: "o2",
        orderBrandModel: "BMW",
      },
      {
        fetchImpl: async () => new Response("not-json{", { status: 200 }),
      },
    );
    expect(r.status).toBe("fetch_failed");
    expect(r.note.length).toBeGreaterThan(0);
  });
});

describe("CarVertical relejs (lib/carvertical-auto.ts)", () => {
  beforeEach(() => {
    process.env.CARVERTICAL_RELAY_URL = "https://relay.test.invalid/carvertical";
    process.env.CARVERTICAL_RELAY_TOKEN = "x".repeat(32);
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("relay fetch nosūta AbortSignal.timeout un lēna atbilde beidzas īsā laikā", async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => hangUntilAbort(init));
    vi.stubGlobal("fetch", fetchMock);

    vi.doMock("@/lib/carvertical-auto-store", () => ({
      readCarverticalBalance: async () => null,
      writeCarverticalBalance: async (b: unknown) => b,
    }));

    const { getCarverticalOverview } = await import("@/lib/carvertical-auto");
    const started = Date.now();
    const out = await getCarverticalOverview({ refresh: true });
    const elapsed = Date.now() - started;

    expect(out.relayConfigured).toBe(true);
    expect(fetchMock).toHaveBeenCalled();
    const init = (fetchMock.mock.calls[0] as [string, RequestInit])[1];
    expect(init.signal).toBeDefined();
    expect(elapsed).toBeLessThan(8_000);
  }, 12_000);
});

describe("admin paziņojumi (lib/dealer-data-alert.ts)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("Telegram kļūda netiek pārnesta uz sendDealerDataAlertIfNeeded izsaucēju", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123456:FAKE_TELEGRAM_BOT_TOKEN_FOR_TESTS");
    vi.stubEnv("TELEGRAM_CHAT_ID", "1000001");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("bad", { status: 502 })),
    );

    vi.doMock("@/lib/admin-push", () => ({ sendAdminPush: vi.fn(async () => ({ sent: 0, removed: 0 })) }));
    vi.doMock("@/lib/admin-order-draft-store", () => ({ readOrderDraft: vi.fn(async () => null) }));
    vi.doMock("@/lib/stripe-payment-adjustments-store", () => ({ readStripePaymentAdjustments: vi.fn(async () => null) }));
    vi.doMock("@/lib/email/send-transactional", () => ({
      isSmtpConfigured: () => false,
      sendAdminDealerDataAlertEmail: vi.fn(),
    }));
    vi.doMock("@/lib/notify", async (importOriginal) => {
      const actual = await importOriginal<typeof import("@/lib/notify")>();
      return { ...actual, getAdminOrderNotifyEmail: () => "" };
    });
    vi.doMock("@/lib/dealer-data-job-store", () => ({
      readDealerDataJob: vi.fn(async () => ({
        sessionId: "cs_test_session",
        vin: VIN,
        status: "failed",
        trigger: "webhook",
        attempts: 3,
        error: "upstream_down",
      })),
      upsertDealerDataJob: vi.fn(async (_id: string, patch: unknown) => ({ sessionId: "cs_test_session", vin: VIN, ...(patch as object) })),
    }));

    const { sendDealerDataAlertIfNeeded } = await import("@/lib/dealer-data-alert");
    const key = await sendDealerDataAlertIfNeeded("cs_test_session", { trigger: "webhook" });
    expect(key === null || typeof key === "string").toBe(true);
  });

  it("sendAdminTelegramAlert nosūta fetch ar AbortSignal", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123456:FAKE_TELEGRAM_BOT_TOKEN_FOR_TESTS");
    vi.stubEnv("TELEGRAM_CHAT_ID", "1000001");
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const { sendAdminTelegramAlert } = await import("@/lib/dealer-data-alert");
    await sendAdminTelegramAlert("Testa virsraksts", "Testa teksts", "https://provin.test/admin/orders/cs_test");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const dealerAlertInit = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(dealerAlertInit.signal).toBeDefined();
  });
});

describe("lib/notify.ts Telegram", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("notifyAdminTelegram fetch ir ar AbortSignal.timeout", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123456:FAKE_TELEGRAM_BOT_TOKEN_FOR_TESTS");
    vi.stubEnv("TELEGRAM_CHAT_ID", "1000001");
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const { notifyAdminTelegram } = await import("@/lib/notify");
    await notifyAdminTelegram({
      sessionId: "cs_test_session",
      customerEmail: null,
      customerPhone: null,
      customerName: "Testa",
      vin: VIN,
      listingUrl: null,
      contactMethod: null,
      notes: null,
      amountTotal: "39,99",
      currency: "EUR",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const notifyInit = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(notifyInit.signal).toBeDefined();
  });
});

describe("lib/google-contacts.ts", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("token fetch nosūta AbortSignal", async () => {
    vi.stubEnv("GOOGLE_CONTACTS_CLIENT_ID", "fake-client-id.apps.googleusercontent.com");
    vi.stubEnv("GOOGLE_CONTACTS_CLIENT_SECRET", "fake_client_secret");
    vi.stubEnv("GOOGLE_CONTACTS_REFRESH_TOKEN", "fake_refresh_token");
    vi.resetModules();

    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ access_token: "fake_access_token" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { getGoogleContactsAccessToken } = await import("@/lib/google-contacts");
    await getGoogleContactsAccessToken();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const gcontactsInit = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(gcontactsInit.signal).toBeDefined();
  });
});

describe("lib/b2b-order-notify.ts", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("Telegram fetch ir ar AbortSignal.timeout", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123456:FAKE_TELEGRAM_BOT_TOKEN_FOR_TESTS");
    vi.stubEnv("TELEGRAM_CHAT_ID", "1000001");

    vi.doMock("@/lib/admin-push", () => ({ sendAdminPush: vi.fn(async () => undefined) }));
    vi.doMock("@/lib/email/send-transactional", () => ({ isSmtpConfigured: () => false }));

    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const { notifyAdminB2bCreditOrders } = await import("@/lib/b2b-order-notify");
    await notifyAdminB2bCreditOrders({
      partnerId: "partner-test-zz999",
      companyName: "Testa SIA",
      contactName: "Testa",
      serviceLabel: "PROVIN audits",
      orders: [{ orderId: "ord-zz999", vin: "ZZ999ZZZZZZZZZZZZ9" }],
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const b2bInit = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(b2bInit.signal).toBeDefined();
  });
});