import { describe, it, expect } from "vitest";

/**
 * 1. solis: dokumentēts parāds `docs/audits/error-messages.md`.
 * Katrs `it.todo` = viena ERR rinda, ko nākamais PR pārvērš uzvedības testā vai labojumā.
 */
export const ERROR_MESSAGES_KNOWN_DEBT_COUNT = 34;

describe("lietotājam redzamo kļūdu tekstu audits (parāds)", () => {
  it("ERROR_MESSAGES_KNOWN_DEBT_COUNT atbilst ERR tabulas labojamajām rindām", () => {
    expect(ERROR_MESSAGES_KNOWN_DEBT_COUNT).toBe(34);
  });

  it.todo("ERR-001: order.errors.stripeConfig atklāj STRIPE_SECRET_KEY klientam (messages + /api/checkout)");
  it.todo("ERR-002: test-pricing checkout rate limit vienmēr latviski neatkarīgi no locale");
  it.todo("ERR-003: test-pricing checkout cietie LV 4xx/5xx bez locale");
  it.todo("ERR-004: checkout prepare failed - atšķirīgs fallback tp5 uiCopy vs Order.errors");
  it.todo("ERR-005: Mēģini vs Mēģiniet - B2C/B2B/formu saskaņošana");
  it.todo("ERR-006: session_failed/network/stripe_config dublēti BusinessLink + client-link-i18n");
  it.todo("ERR-007: describeDealerDataJob failed rāda Kļūda: iekšējo kodu");
  it.todo("ERR-008: useDealerDataJobControls - nemapotēts body.error");
  it.todo("ERR-009: useWaybillStop rāda json.error kodu");
  it.todo("ERR-010: AdminVinRegistrySourceBlock HTTP/e.message/data.error UI");
  it.todo("ERR-011: AdminOutvinDataSourcesCard HTTP/Type tehniskais pirkuma feedback");
  it.todo("ERR-012: AdminQuickEvalDetail Kļūda: r.j.error");
  it.todo("ERR-013: AdminOrderAiKnowledgeUsed HTTP un data.error");
  it.todo("ERR-014: LoginForm rāda neapstrādātu data.error");
  it.todo("ERR-015: B2B demo komponentes rāda data.error");
  it.todo("ERR-016: IrissStaffUsersClient rāda data.error");
  it.todo("ERR-017: OrderDetailWorkspace e.message/data.error PDF un sūtīšanā");
  it.todo("ERR-018: MobileDealerOrderPanel e.message PDF kļūdā");
  it.todo("ERR-019: IrissPasutijumsEditor Tīkla kļūda: e.message");
  it.todo("ERR-020: IrissSludinajumiListClient data.error/status/e.message sync");
  it.todo("ERR-021: quick-eval-cards captcha atslēga un nezināms part UI");
  it.todo("ERR-022: AdminCostsView save_failed kods UI");
  it.todo("ERR-023: OneAutoAPI vs One Auto API + piegādātāja nosaukums kļūdās");
  it.todo("ERR-024: dealer-check-delivery pārāk vispārīgs Neizdevās.");
  it.todo("ERR-025: Autoparks Scanner Neizdevās bez darbības");
  it.todo("ERR-026: AdminVinScanV4 izlaists/lasa anglicismi");
  it.todo("ERR-027: VinDecoderTool remote.message bez sanitizācijas");
  it.todo("ERR-028: AdminMessageTemplatesPage data.details/data.error");
  it.todo("ERR-029: AdminDealerRefundDialog body.error pēc e-pasta kļūmes");
  it.todo("ERR-030: AdminOrdersExportButton e.message/String(e)");
  it.todo("ERR-031: AdminIrissOrdersExportButton e.message/String(e)");
  it.todo("ERR-032: IrissWaybillSavePdfButton mēģini stila konsistence");
  it.todo("ERR-033: IRISS publiskais jūs vs admin tu dokumentācija/paritāte");
  it.todo("ERR-034: izsoļu izvēles lapa PROVIN vs PROVIN.LV zīmols");
});