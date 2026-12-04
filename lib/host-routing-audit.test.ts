import { describe, expect, it } from "vitest";

/**
 * Reģistrs zināmajai host maršrutēšanas parādniekam (docs/audits/host-routing.md).
 * Katrs `it.todo` = viens HOST-00x; implementācijas solī aizstāt ar uzvedības testu.
 */
export const HOST_ROUTING_KNOWN_DEBT_COUNT = 18;

describe("host routing audit debt (docs/audits/host-routing.md)", () => {
  it("reģistrs satur visus HOST-ID", () => {
    expect(HOST_ROUTING_KNOWN_DEBT_COUNT).toBe(18);
  });

  it.todo("HOST-001: www/preview nedrīkst kalpot /b2b-demo, ja zīmols tikai demo.provin.lv");
  it.todo("HOST-002: demo.provin.lv bloķē PROVIN / admin / checkout maršrutus (regresijas tests)");
  it.todo("HOST-003: middleware host avots konsekvents ar uzticamu x-forwarded-host politiku");
  it.todo("HOST-004: demo.provin.lv nevar CSRF POST uz www /api/admin");
  it.todo("HOST-005: provin.lv apex 308 uz www kanonisko ceļu");
  it.todo("HOST-006: getPublicSiteOrigin normalizē apex env uz https://www.provin.lv");
  it.todo("HOST-007: getSiteOrigin e-pastos sakrīt ar www kanonu");
  it.todo("HOST-008: Stripe checkout URL neizmanto VERCEL_URL production fallback");
  it.todo("HOST-009: preview *.vercel.app publiskais fronts ar noindex");
  it.todo("HOST-010: preview neservē production robots/sitemap kā indeksējamu");
  it.todo("HOST-011: isPublicSiteAnalyticsHost izslēdz .vercel.app");
  it.todo("HOST-012: sesiju sīkdatnes bez Domain=.provin.lv (host isolation)");
  it.todo("HOST-013: HSTS includeSubDomains dokumentēts infra līmenī");
  it.todo("HOST-014: admin login nerāda preview origin kā primāro bāzi");
  it.todo("HOST-015: izsoles izvēles API same-origin pārbaude saskaņota ar env origin");
  it.todo("HOST-016: Meta CAPI event_source_url bez preview vercel.app");
  it.todo("HOST-017: klientu e-pasta kājene izmanto fiksētu www saiti");
  it.todo("HOST-018: /admin uz preview aizsargāts vai apzināti atļauts tikai ar Vercel protection");
});