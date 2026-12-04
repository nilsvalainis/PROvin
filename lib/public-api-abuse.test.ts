/**
 * Publisko API endpointu ļaunprātības aizsardzība (vitest, viss mock).
 * Nemāca produkcijas kodu; trūkumi - `PUBLIC_API_KNOWN_GAPS` + it.todo.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PUBLIC_API_KNOWN_GAPS,
  type PublicApiKnownGap,
} from "@/lib/public-api-route-inventory";
import {
  assertHttpResponseNoLeak,
  assertResponseBodyNoLeak,
  jsonRequest,
} from "@/lib/public-api-abuse-helpers";

const VIN = "WBAFF41030L065449";
const LISTING = "https://www.piemers.lv/sludinajums/12345";

const rlState = vi.hoisted(() => ({ ok: true, retryAfterSec: 60 }));
const stripeCreate = vi.hoisted(() => vi.fn());

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ ok: rlState.ok, retryAfterSec: rlState.retryAfterSec })),
}));

vi.mock("@/lib/rate-limit-memory", () => ({
  checkRateLimit: vi.fn((_key: string, max: number) => {
    if (!rlState.ok) return { ok: false as const, retryAfterSec: rlState.retryAfterSec };
    return { ok: true as const, retryAfterSec: 0 };
  }),
}));

describe("zināmi aizsardzības trūkumi (dokumentācija, bez koda labojumiem)", () => {
  it.each(PUBLIC_API_KNOWN_GAPS.map((g) => [g.route, g.priority, g.issue] as const))(
    "%s [%s]",
    (route, priority, issue) => {
      expect(route.length).toBeGreaterThan(0);
      expect(["P1", "P2"]).toContain(priority);
      expect(issue.length).toBeGreaterThan(10);
    },
  );

  for (const gap of PUBLIC_API_KNOWN_GAPS as readonly PublicApiKnownGap[]) {
    it.todo(`[${gap.priority}] ${gap.route}: ${gap.issue}`);
  }
});

vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    checkout: {
      sessions: {
        create: (...a: unknown[]) => stripeCreate(...a),
      },
    },
  }),
}));
vi.mock("@/lib/meta-capi", () => ({
  checkoutMetaClientFields: () => ({}),
  notifyMetaInitiateCheckout: async () => undefined,
  resolveInitiateCheckoutValueEur: () => 99.99,
  stripeMetaCapiMetadataFromRequest: () => ({}),
}));

import { POST as checkoutPOST } from "@/app/api/checkout/route";

describe("POST /api/checkout (legacy AUDITS)", () => {
  beforeEach(() => {
    rlState.ok = true;
    stripeCreate.mockReset();
    stripeCreate.mockResolvedValue({ id: "cs_test_mock", url: "https://checkout.stripe.test/x", amount_total: 9999 });
  });

  function post(body: unknown, ip = "203.0.113.10") {
    return checkoutPOST(
      jsonRequest("https://www.provin.lv/api/checkout", body, {
        headers: { "x-forwarded-for": ip },
      }),
    );
  }

  it("nederīgs JSON un validācija -> 400, Stripe netiek izsaukts", async () => {
    const badJson = await checkoutPOST(
      new Request("https://www.provin.lv/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.11" },
        body: "{",
      }),
    );
    expect(badJson.status).toBe(400);
    await assertHttpResponseNoLeak(badJson);

    const res = await post({
      vin: "ABC",
      email: "nav-epasts",
      phone: "1",
      withdrawalConsent: true,
    });
    expect(res.status).toBe(400);
    expect(stripeCreate).not.toHaveBeenCalled();
    await assertHttpResponseNoLeak(res);
  });

  it("rate limit -> 429", async () => {
    rlState.ok = false;
    const res = await post({
      vin: VIN,
      email: "klients@piemers.lv",
      phone: "+37120000001",
      withdrawalConsent: true,
    });
    expect(res.status).toBe(429);
    expect(stripeCreate).not.toHaveBeenCalled();
    await assertHttpResponseNoLeak(res);
  });

  it("pārāk gari notes netraucē (apgriezts), atbilde bez noplūdes", async () => {
    const res = await post({
      vin: VIN,
      email: "klients@piemers.lv",
      phone: "+37120000001",
      withdrawalConsent: true,
      notes: "n".repeat(900),
    });
    expect(res.status).toBe(200);
    await assertHttpResponseNoLeak(res);
    expect(stripeCreate).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/listing-peek (kontaktforma / ātrais vērtējums)", () => {
  const createPeek = vi.fn();
  const quickEval = vi.fn();
  const csdd = vi.fn();
  const groq = vi.fn();

  beforeEach(() => {
    rlState.ok = true;
    createPeek.mockReset();
    quickEval.mockReset();
    csdd.mockReset();
    groq.mockReset();
    createPeek.mockResolvedValue({
      ok: true,
      entry: {
        id: "peek_mock_1",
        email: "klients@piemers.lv",
        phone: "+37120000001",
        listingUrl: LISTING,
        vin: VIN,
        heardAbout: "google",
      },
    });
    vi.resetModules();
    vi.doMock("@/lib/listing-peek-store", () => ({
      createListingPeek: (...a: unknown[]) => createPeek(...a),
      isListingPeekRateLimitExempt: () => false,
    }));
    vi.doMock("@/lib/admin-auth", () => ({ getAdminSession: async () => null }));
    vi.doMock("@/lib/quick-eval-auto", () => ({ runQuickEvalAuto: (...a: unknown[]) => quickEval(...a) }));
    vi.doMock("@/lib/admin-push", () => ({ sendAdminPush: async () => undefined }));
    vi.doMock("@/lib/email/send-transactional", () => ({
      isSmtpConfigured: () => false,
      sendListingPeekLeadEmail: async () => undefined,
    }));
    vi.doMock("@/lib/csdd-tech-data-counted", () => ({ fetchCsddTechDataCounted: (...a: unknown[]) => csdd(...a) }));
    vi.doMock("@/lib/admin-ai-polish-lv", () => ({
      analyzeListingPasteForSalesContextWithGroq: (...a: unknown[]) => groq(...a),
      getGroqApiKeyFromEnv: () => null,
    }));
    vi.doMock("next/server", async (importOriginal) => {
      const mod = await importOriginal<typeof import("next/server")>();
      return { ...mod, after: (fn: () => unknown) => void fn() };
    });
  });

  afterEach(() => {
    vi.resetModules();
  });

  async function post(body: unknown) {
    const { POST } = await import("@/app/api/listing-peek/route");
    return POST(
      jsonRequest("https://www.provin.lv/api/listing-peek", body, {
        headers: { "x-forwarded-for": "203.0.113.20" },
      }),
    );
  }

  const valid = {
    email: "klients@piemers.lv",
    phone: "+37120000001",
    listingUrl: LISTING,
    vin: VIN,
    heardAbout: "google",
  };

  it("invalid_json un lauki -> 400", async () => {
    const bad = await post(null);
    expect(bad.status).toBe(400);
    const email = await post({ ...valid, email: "bogus" });
    expect(email.status).toBe(400);
    expect(createPeek).not.toHaveBeenCalled();
    await assertHttpResponseNoLeak(email);
  });

  it("rate limit -> 429, bez krātuves", async () => {
    rlState.ok = false;
    expect((await post(valid)).status).toBe(429);
    expect(createPeek).not.toHaveBeenCalled();
  });

  it("veiksmīgs pieprasījums neizsauc CSDD/AI tieši maršrutā", async () => {
    const res = await post(valid);
    expect(res.status).toBe(200);
    expect(createPeek).toHaveBeenCalledTimes(1);
    expect(csdd).not.toHaveBeenCalled();
    expect(groq).not.toHaveBeenCalled();
    await assertHttpResponseNoLeak(res);
  });
});

describe("publiskie skaitītāji un blogi", () => {
  beforeEach(() => {
    rlState.ok = true;
    vi.resetModules();
  });

  it("POST /api/sample-report-click: rate limit un bez ķermeņa", async () => {
    vi.doMock("@/lib/sample-report-click-store", () => ({
      incrementSampleReportClick: async () => ({ total: 1 }),
    }));
    const { POST } = await import("@/app/api/sample-report-click/route");
    rlState.ok = false;
    expect((await POST(jsonRequest("https://www.provin.lv/api/sample-report-click", {}, { headers: { "x-forwarded-for": "1.1.1.1" } }))).status).toBe(
      429,
    );
    rlState.ok = true;
    const ok = await POST(jsonRequest("https://www.provin.lv/api/sample-report-click", {}, { headers: { "x-forwarded-for": "1.1.1.2" } }));
    expect(ok.status).toBe(200);
    await assertHttpResponseNoLeak(ok);
  });

  it("POST /api/blog-views: invalid_body un 404", async () => {
    const { POST } = await import("@/app/api/blog-views/route");
    expect((await POST(jsonRequest("https://www.provin.lv/api/blog-views", "not-json", { headers: { "x-forwarded-for": "2.2.2.2" } }))).status).toBe(400);
    const missing = await POST(jsonRequest("https://www.provin.lv/api/blog-views", { slug: "neeksiste" }, { headers: { "x-forwarded-for": "2.2.2.3" } }));
    expect(missing.status).toBe(404);
    await assertHttpResponseNoLeak(missing);
  });

  it("POST /api/ad-visit: invalid JSON -> 400", async () => {
    vi.doMock("@/lib/admin-ad-visit-store", () => ({ incrementAdVisit: async () => undefined }));
    const { POST } = await import("@/app/api/ad-visit/route");
    const res = await POST(
      new Request("https://www.provin.lv/api/ad-visit", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "3.3.3.3" },
        body: "{",
      }),
    );
    expect(res.status).toBe(400);
    await assertHttpResponseNoLeak(res);
  });

  it("POST /api/vin-dekoders/event: invalid JSON -> 204, bez noplūdes", async () => {
    vi.doMock("@/lib/vin-check-stats-store", () => ({ recordVinCheckEvent: async () => undefined }));
    const { POST } = await import("@/app/api/vin-dekoders/event/route");
    const res = await POST(
      new Request("https://www.provin.lv/api/vin-dekoders/event", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "4.4.4.4" },
        body: "{",
      }),
    );
    expect(res.status).toBe(204);
    rlState.ok = false;
    expect((await POST(jsonRequest("https://www.provin.lv/api/vin-dekoders/event", { cta: "order" }, { headers: { "x-forwarded-for": "4.4.4.5" } }))).status).toBe(204);
  });
});

describe("POST /api/csp-report", () => {
  beforeEach(() => {
    rlState.ok = true;
    vi.resetModules();
    vi.doMock("@/lib/csp-report-store", () => ({ recordCspReport: async () => undefined }));
  });

  afterEach(() => {
    vi.resetModules();
  });

  it("IP rate limit pārsniegts -> 429 bez iekšējām detaļām", async () => {
    rlState.ok = false;
    rlState.retryAfterSec = 120;
    const { POST } = await import("@/app/api/csp-report/route");
    const res = await POST(
      new Request("https://www.provin.lv/api/csp-report", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.10.10.10" },
        body: JSON.stringify({ "csp-report": { "violated-directive": "script-src-elem" } }),
      }),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("120");
    await assertHttpResponseNoLeak(res);
  });

  it("nederīgs JSON un pārāk liels ķermenis -> 204, bez stack", async () => {
    const { POST } = await import("@/app/api/csp-report/route");
    const huge = await POST(
      new Request("https://www.provin.lv/api/csp-report", {
        method: "POST",
        headers: { "content-length": String(20_000) },
        body: "x",
      }),
    );
    expect(huge.status).toBe(204);
    const bad = await POST(
      new Request("https://www.provin.lv/api/csp-report", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "not-json",
      }),
    );
    expect(bad.status).toBe(204);
  });
});

describe("POST /api/checkout/mini-csdd", () => {
  const csdd = vi.fn();

  beforeEach(() => {
    rlState.ok = true;
    csdd.mockReset();
    vi.resetModules();
    vi.doMock("@/lib/csdd-tech-data-counted", () => ({ fetchCsddTechDataCounted: (...a: unknown[]) => csdd(...a) }));
  });

  afterEach(() => {
    vi.resetModules();
  });

  it("nederīgs JSON un VIN -> normal bez CSDD", async () => {
    const { POST } = await import("@/app/api/checkout/mini-csdd/route");
    expect(
      (
        await POST(
          new Request("https://www.provin.lv/api/checkout/mini-csdd", {
            method: "POST",
            headers: { "content-type": "application/json", "x-forwarded-for": "5.5.5.5" },
            body: "{",
          }),
        )
      ).status,
    ).toBe(200);
    const res = await POST(jsonRequest("https://www.provin.lv/api/checkout/mini-csdd", { vin: "x" }, { headers: { "x-forwarded-for": "5.5.5.6" } }));
    expect((await res.json()).variant).toBe("normal");
    expect(csdd).not.toHaveBeenCalled();
  });

  it("derīgs VIN -> izsauc CSDD (mock), atbilde bez noplūdes", async () => {
    csdd.mockResolvedValue({ found: false, message: "nav" });
    const { POST } = await import("@/app/api/checkout/mini-csdd/route");
    const res = await POST(jsonRequest("https://www.provin.lv/api/checkout/mini-csdd", { vin: VIN }, { headers: { "x-forwarded-for": "5.5.5.7" } }));
    expect(res.status).toBe(200);
    expect(csdd).toHaveBeenCalled();
    await assertHttpResponseNoLeak(res);
  });
});

describe("POST /api/operator-order", () => {
  beforeEach(() => {
    rlState.ok = true;
    vi.stubEnv("OPERATOR_ORDER_SECRET", "test-operator-secret-32chars-min");
    vi.resetModules();
    vi.doMock("@/lib/create-operator-order", () => ({ createOperatorOrderWithFields: async () => ({ ok: true, sessionId: "cs_op_mock" }) }));
    vi.doMock("@/lib/order-dropbox", () => ({ ensureOrderDropboxFolderSafe: async () => undefined }));
    vi.doMock("@/lib/order-vin-scan-run", () => ({ runOrderFreeVinScan: async () => undefined }));
    vi.doMock("@/lib/order-plate-vin-resolve", () => ({ resolveOrderVinFromPlate: async () => null }));
    vi.doMock("next/server", async (importOriginal) => {
      const mod = await importOriginal<typeof import("next/server")>();
      return { ...mod, after: (fn: () => unknown) => undefined };
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("bez atslēgas -> 401; nederīgi lauki -> 400", async () => {
    const { POST } = await import("@/app/api/operator-order/route");
    expect((await POST(jsonRequest("https://www.provin.lv/api/operator-order", { vin: VIN }))).status).toBe(401);
    const res = await POST(
      jsonRequest(
        "https://www.provin.lv/api/operator-order",
        { operatorKey: "test-operator-secret-32chars-min", vin: "x", email: "bad", phone: "1" },
        { headers: { "x-forwarded-for": "6.6.6.6" } },
      ),
    );
    expect(res.status).toBe(400);
    await assertHttpResponseNoLeak(res);
  });
});

describe("token inbox: carfax / carvertical", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.stubEnv("CSDD_PDF_INBOX_TOKEN", "");
    vi.resetModules();
    vi.doMock("@/lib/carfax-inbox", () => ({
      verifyPdfInboxToken: () => false,
      receiveCarfaxInboxChunk: async () => ({ status: "attached" }),
    }));
    vi.doMock("@/lib/carvertical-auto", () => ({ submitCarverticalEmailCode: async () => ({ outcome: "accepted", httpStatus: 200 }) }));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("POST /api/carfax/pdf-inbox bez tokena -> 401", async () => {
    const { POST } = await import("@/app/api/carfax/pdf-inbox/route");
    const res = await POST(jsonRequest("https://www.provin.lv/api/carfax/pdf-inbox", {}));
    expect(res.status).toBe(401);
    await assertHttpResponseNoLeak(res);
  });

  it("POST /api/carvertical/login-code bez tokena -> 401", async () => {
    const { POST } = await import("@/app/api/carvertical/login-code/route");
    const res = await POST(jsonRequest("https://www.provin.lv/api/carvertical/login-code", { code: "123456" }));
    expect(res.status).toBe(401);
    await assertHttpResponseNoLeak(res);
  });
});

describe("POST /api/ai/analyze", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.doMock("@/lib/admin-auth", () => ({ getAdminSession: async () => null }));
    vi.doMock("@/lib/admin-ai-polish-lv", () => ({
      getGroqApiKeyFromEnv: () => "fake",
      analyzeListingPasteForSalesContextWithGroq: async () => "text",
    }));
  });

  it("bez admin sesijas -> 401, AI netiek izsaukts", async () => {
    const groq = vi.fn();
    vi.doMock("@/lib/admin-ai-polish-lv", () => ({
      getGroqApiKeyFromEnv: () => "fake",
      analyzeListingPasteForSalesContextWithGroq: groq,
    }));
    const { POST } = await import("@/app/api/ai/analyze/route");
    const res = await POST(jsonRequest("https://www.provin.lv/api/ai/analyze", { text: "slud" }));
    expect(res.status).toBe(401);
    expect(groq).not.toHaveBeenCalled();
    await assertHttpResponseNoLeak(res);
  });
});

describe("POST /api/blog-comments", () => {
  beforeEach(() => {
    rlState.ok = true;
    vi.resetModules();
    vi.doMock("@/lib/blog/posts", () => ({
      getBlogPost: async (slug: string) => (slug === "zina-i-parbaudi" ? { slug } : null),
    }));
    vi.doMock("@/lib/blog/comment-store", () => ({
      listPublicBlogComments: async () => [],
      appendBlogComment: async (x: unknown) => x,
    }));
  });

  it("invalid JSON un pārāk garš komentārs -> 400", async () => {
    const { POST } = await import("@/app/api/blog-comments/route");
    const bad = await POST(
      new Request("https://www.provin.lv/api/blog-comments", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "7.7.7.7" },
        body: "{",
      }),
    );
    expect(bad.status).toBe(400);
    const long = await POST(
      jsonRequest(
        "https://www.provin.lv/api/blog-comments",
        { slug: "zina-i-parbaudi", authorName: "Ana", body: "x".repeat(5000) },
        { headers: { "x-forwarded-for": "7.7.7.8" } },
      ),
    );
    expect(long.status).toBe(400);
    const body = await long.text();
    assertResponseBodyNoLeak(body);
  });
});

describe("POST /api/client-link/checkout", () => {
  beforeEach(() => {
    rlState.ok = true;
    vi.resetModules();
    vi.doMock("@/lib/client-link-store", () => ({
      readClientLinkByToken: async () => null,
    }));
    vi.doMock("@/lib/stripe", () => ({ getStripe: () => ({ checkout: { sessions: { create: vi.fn() } } }) }));
    vi.doMock("@/lib/meta-capi", () => ({
      checkoutMetaClientFields: () => ({}),
      notifyMetaInitiateCheckout: async () => undefined,
      resolveInitiateCheckoutValueEur: () => 1,
      stripeMetaCapiMetadataFromRequest: () => ({}),
    }));
  });

  it("nederīgs tokens -> 404 bez datu", async () => {
    const { POST } = await import("@/app/api/client-link/checkout/route");
    const res = await POST(
      jsonRequest("https://www.provin.lv/api/client-link/checkout", { token: "!!!" }, { headers: { "x-forwarded-for": "8.8.8.8" } }),
    );
    expect(res.status).toBe(404);
    await assertHttpResponseNoLeak(res);
  });
});

describe("POST /api/provin-select-consultation", () => {
  beforeEach(() => {
    rlState.ok = true;
    vi.resetModules();
    vi.doMock("@/lib/provin-select-flags", () => ({ isProvinSelectPublic: () => true }));
    vi.doMock("@/lib/email/send-transactional", () => ({
      isSmtpConfigured: () => true,
      sendProvinSelectConsultationLeadEmail: async () => undefined,
    }));
    vi.doMock("@/lib/notify", () => ({ getAdminOrderNotifyEmail: () => "admin@piemers.lv" }));
  });

  it("nederīgs e-pasts -> 400", async () => {
    const { POST } = await import("@/app/api/provin-select-consultation/route");
    const res = await POST(
      jsonRequest(
        "https://www.provin.lv/api/provin-select-consultation",
        { name: "Ana Bērziņa", email: "nav", phone: "+37120000001", message: "x".repeat(30) },
        { headers: { "x-forwarded-for": "9.9.9.9" } },
      ),
    );
    expect(res.status).toBe(400);
    await assertHttpResponseNoLeak(res);
  });

  it("sūtīšanas kļūda -> 500 tikai ar send_failed, bez detail", async () => {
    vi.resetModules();
    vi.doMock("@/lib/email/send-transactional", () => ({
      isSmtpConfigured: () => true,
      sendProvinSelectConsultationLeadEmail: async () => {
        throw new Error("SMTP secret internal-path /agent/repos/PROvin/lib/email.ts:99");
      },
    }));
    const { POST } = await import("@/app/api/provin-select-consultation/route");
    const res = await POST(
      jsonRequest(
        "https://www.provin.lv/api/provin-select-consultation",
        {
          name: "Ana Bērziņa",
          email: "ana@piemers.lv",
          phone: "+37120000001",
          message: "Vēlos konsultāciju par auto izvēli.".padEnd(30, "."),
        },
        { headers: { "x-forwarded-for": "9.9.9.10" } },
      ),
    );
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body).toEqual({ error: "send_failed" });
    expect(body).not.toHaveProperty("detail");
    await assertHttpResponseNoLeak(res);
  });
});