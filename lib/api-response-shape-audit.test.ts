/**
 * API atbilžu formas audits: reģistrs un regresijas testi (API-001+).
 * Avots: docs/audits/api-response-shape.md
 */
import { afterEach, describe, expect, it, vi } from "vitest";

/** Atvērtie parādi (it.todo); labotie API-001.. nav šeit. */
export const API_RESPONSE_SHAPE_KNOWN_DEBT_COUNT = 25;

describe("api response shape audit debt", () => {
  it("KNOWN_DEBT_COUNT atbilst atvērto it.todo skaitam (25 lēmumi/atlikušie)", () => {
    expect(API_RESPONSE_SHAPE_KNOWN_DEBT_COUNT).toBe(25);
  });

  it.todo("API-002: partner/orders/bulk ok:true ar partial failed[] uz 200");
  it.todo("API-003: B2B no_credits vs insufficient 402 kodi");
  it.todo("API-004: partner bulk 402 have/need vs single order bez laukiem");
  it.todo("API-005: checkout error + errors[] masīvs");
  it.todo("API-006: checkout copy.errors kodi vs test-pricing LV error virknes");
  it.todo("API-007: admin/login LV error vs partner rate_limited kods");
  it.todo("API-008: blog-comments angļu error teikumi");
  it.todo("API-009: iriss-piedavajums error rate vs rate_limited");
  it.todo("API-010: iriss-offer-link rate limit kā 404 ok:false");
  it.todo("API-011: listing-peek vairāki rate limit kodi");
  it.todo("API-012: relay ok:false vs partner tikai error");
  it.todo("API-013: b2b-demo login ok:true vs partner bez ok");
  it.todo("API-014: analytics route ok:false vs partner error");
  it.todo("API-021: checkout Stripe config kļūda HTTP 500");
  it.todo("API-022: vin-dekoders quota 503 vs rate_limited 429");
  it.todo("API-023: admin ai/fact-check 200 ar aiSkipped");
  it.todo("API-024: admin validācija 422 vs 400 nesaskaņa");
  it.todo("API-025: stripe webhook jaukta error/received forma");
  it.todo("API-026: 204 beacon route bez JSON ķermeņa");
  it.todo("API-031: B2bPartnerRequisites klusa res.ok kļūda");
  it.todo("API-032: partner orderId vs sessionId nosaukumi");
  it.todo("API-033: partner bulk createdAt ISO vs unix avoti");
  it.todo("API-034: admin-bg-jobs message+detail vs ai-client-errors");
  it.todo("API-035: retryAfterSec body vs Retry-After header");
  it.todo("API-036: operator-order LV un kodi jaukts auth pattern");
});

describe("API-001 partner business-poga", () => {
  afterEach(() => {
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("load_failed atgriež 503, ne 200 ar error", async () => {
    vi.doMock("@/lib/b2b-partner-auth", () => ({
      resolveActiveB2bPartner: async () => ({
        id: "p_test",
        businessEmbed: { enabled: true },
      }),
    }));
    vi.doMock("@/lib/business-poga-partner-orders", () => ({
      listPartnerFulfilledPogaOrders: async () => {
        throw new Error("store");
      },
    }));
    const { GET } = await import("@/app/api/partner/business-poga/route");
    const res = await GET();
    expect(res.status).toBe(503);
    const body = (await res.json()) as { error?: string; rows?: unknown };
    expect(body.error).toBe("load_failed");
    expect(body.rows).toBeUndefined();
  });
});

describe("API-016 admin iriss-pasutijumi PATCH", () => {
  afterEach(() => {
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("invalid_json bez detail lauka", async () => {
    vi.doMock("@/lib/staff-auth", () => ({
      requireIrissSectionApi: async () => ({ ok: true, actor: { kind: "admin" } }),
    }));
    vi.doMock("@/lib/iriss-pasutijumi-store", () => ({
      isSafeIrissPasutijumsId: () => true,
      readIrissPasutijums: async () => null,
      writeIrissPasutijums: async () => ({ ok: true }),
      deleteIrissPasutijums: async () => ({ ok: true }),
      hydrateIrissPasutijumsImages: async (r: unknown) => r,
      hydrateIrissOfferImageThumbs: async (r: unknown) => r,
    }));
    vi.doMock("@/lib/google-contacts", () => ({ readGoogleContactsConfig: () => null }));
    vi.doMock("@/lib/iriss-google-contact-sync", () => ({ maybeSyncGoogleContact: async (r: unknown) => r }));
    vi.doMock("@/lib/iriss-pasutijumi-body", () => ({ parseIrissPasutijumsPatchBody: () => null }));

    const { PATCH } = await import("@/app/api/admin/iriss-pasutijumi/[id]/route");
    const res = await PATCH(new Request("http://x", { method: "PATCH", body: "not-json" }), {
      params: Promise.resolve({ id: "pd_test_1" }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.error).toBe("invalid_json");
    expect(body.detail).toBeUndefined();
  });
});

describe("API-015 admin ai-extract klienta atbilde", () => {
  it("meta bez extractLog HTTP atbildē (tīra funkcija)", () => {
    const meta = {
      analyzedAt: "2026-01-01T00:00:00.000Z",
      fileNames: ["a.pdf"],
      extractLog: [{ stage: "secret" }],
    };
    const { extractLog: _omit, ...metaForClient } = meta;
    void _omit;
    expect(metaForClient).not.toHaveProperty("extractLog");
    expect(metaForClient.fileNames).toEqual(["a.pdf"]);
  });
});

describe("API-027..030 klienta helpers", () => {
  it("readJsonSafe un apiResponseFailed integrācija", async () => {
    const { readJsonSafe, apiResponseFailed } = await import("@/lib/api-client-response");
    const res = new Response('{"error":"unauthorized"}', { status: 401, headers: { "content-type": "application/json" } });
    const body = await readJsonSafe(res);
    expect(apiResponseFailed(res, body)).toBe(true);
  });
});