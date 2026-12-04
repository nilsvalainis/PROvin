/**
 * Reģistrs API atbilžu formas parādām (API-001+).
 * Avots: docs/audits/api-response-shape.md
 * Implementācijas testi - vēlāk; šobrīd tikai zināmo parādu skaits.
 */
import { describe, expect, it } from "vitest";

export const API_RESPONSE_SHAPE_KNOWN_DEBT_COUNT = 36;

describe("api response shape audit debt", () => {
  it("KNOWN_DEBT_COUNT atbilst API-001..API-036 sarakstam docs/audits/api-response-shape.md", () => {
    expect(API_RESPONSE_SHAPE_KNOWN_DEBT_COUNT).toBe(36);
  });

  it.todo("API-001: partner/business-poga HTTP 200 ar error load_failed");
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
  it.todo("API-015: admin ai-extract extractLog klienta 502");
  it.todo("API-016: admin iriss-pasutijumi detail ar exception message");
  it.todo("API-017: admin report-pdf upload/render message klientam");
  it.todo("API-018: admin parse-pdf un joj upstream detail");
  it.todo("API-019: b2b-demo auction-sessions error e.message");
  it.todo("API-020: cron dealer-data-sweep detail atbildē");
  it.todo("API-021: checkout Stripe config kļūda HTTP 500");
  it.todo("API-022: vin-dekoders quota 503 vs rate_limited 429");
  it.todo("API-023: admin ai/fact-check 200 ar aiSkipped");
  it.todo("API-024: admin validācija 422 vs 400 nesaskaņa");
  it.todo("API-025: stripe webhook jaukta error/received forma");
  it.todo("API-026: 204 beacon route bez JSON ķermeņa");
  it.todo("API-027: B2bPartnerVerifyEmail tikai res.ok");
  it.todo("API-028: PdImportPanel ignorē res.status");
  it.todo("API-029: useVinScanTraficom res.json bez catch");
  it.todo("API-030: IrissLogistikaCabinet res.json bez catch un res.ok");
  it.todo("API-031: B2bPartnerRequisites klusa res.ok kļūda");
  it.todo("API-032: partner orderId vs sessionId nosaukumi");
  it.todo("API-033: partner bulk createdAt ISO vs unix avoti");
  it.todo("API-034: admin-bg-jobs message+detail vs ai-client-errors");
  it.todo("API-035: retryAfterSec body vs Retry-After header");
  it.todo("API-036: operator-order LV un kodi jaukts auth pattern");
});