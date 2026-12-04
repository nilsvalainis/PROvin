/**
 * Audits parāds: latviešu daudzskaitlis (sk. docs/audits/plural-forms.md).
 * Katrs tests tiks aktivizēts 2. solī kopā ar labojumiem.
 */
import { describe, it } from "vitest";

/** Jāsaskan ar aktīvo `it.todo` skaitu šajā failā. */
export const PLURAL_FORMS_KNOWN_DEBT_COUNT = 70;

describe("plural-forms audit debt (docs/audits/plural-forms.md)", () => {
  it.todo("PL-ARCH-001: vairāki lvPlural/lvOne helperi bez lib/lv-plural.ts");
  it.todo("PL-ARCH-002: nav Intl.PluralRules('lv') / ICU plural messages/lv");

  it.todo("PL-001: latvia-registration-tenure lvDienaLabel tikai === 1");
  it.todo("PL-002: csdd-bloki octaShort.lv fiksētas dienas");
  it.todo("PL-003: csdd-bloki octaDaysLeft.lv fiksētas dienas");
  it.todo("PL-004: csdd-registry-signals termDays dienas");
  it.todo("PL-005: csdd-registry-signals daysLeft dienas");
  it.todo("PL-006: quick-eval-cards Pārdošanā dienas");
  it.todo("PL-007: ltab-report-extract apdrošināts dienas");
  it.todo("PL-008: AdminLtabSourceBlock apdrošināts dienas");
  it.todo("PL-009: AdminClientReportLinkControl ttlDays dienas");
  it.todo("PL-010: iriss-offer-client-link validDays dienas");

  it.todo("PL-011: termini/kalendars pēc N dienām (datīvs 21)");

  it.todo("PL-012: messages partner bulkOrderCta atskaites");
  it.todo("PL-013: messages partner bulkResultOk pasūtījumi");
  it.todo("PL-014: messages partner bulkCreditsLine kredīti");
  it.todo("PL-015: messages partner packQtyN atskaites");
  it.todo("PL-016: messages partner bulkSummary nederīgs");
  it.todo("PL-017: messages partner bulkShortfall kredītu");

  it.todo("PL-018: carvertical-auto kredīts/kredīti");
  it.todo("PL-019: autodna-auto kredīts/kredīti");
  it.todo("PL-020: carfax-report dīleris/dīleri");
  it.todo("PL-021: owner-count-synthesis dīleris/dīleri");
  it.todo("PL-022: cc-vin-report-parse countLabel === 1");
  it.todo("PL-023: copilot-vendor-pdf-agent ieraksts/ieraksti");
  it.todo("PL-024: vendor-pdf-parse-core ieraksts/ieraksti");
  it.todo("PL-025: oil-change-intervals intervāla/intervāliem");
  it.todo("PL-026: ltab-auto gadījums/gadījumi push");
  it.todo("PL-027: iriss-order-room jauni sludinājumi");
  it.todo("PL-028: admin-customer-history pasūtījumi/vērtējumi");
  it.todo("PL-029: iriss-offer-apraksti-seed rēķini/problēmas");
  it.todo("PL-030: iriss-offer-blocks bilde/bildes");
  it.todo("PL-031: iriss-logistics-cabinet dokuments/dokumenti");
  it.todo("PL-032: vin-scan/ecsdd-facts defekts/defekti");
  it.todo("PL-033: dealer-signals signāls/signāli");
  it.todo("PL-034: dealer-shadow-types iemesls/iemesli");
  it.todo("PL-035: flash-max-final-review ieteikums/ieteikumi");
  it.todo("PL-036: iriss-autoparks-v2-format lapa/rēķins");
  it.todo("PL-037: iriss-autoparks-v2-serviss-ui foto skaitlis");
  it.todo("PL-038: iriss-scan-filter-table saite/saites");
  it.todo("PL-039: order-client-marks fails/faili");
  it.todo("PL-040: AdminVinScanV4 izsole/izsoles");
  it.todo("PL-041: MenuWidgetContent maksājums/maksājumi");
  it.todo("PL-042: ServissPhone lapa/lapas");
  it.todo("PL-043: OrderDetailWorkspace fails/faili");
  it.todo("PL-044: IrissStaffAppShell sadaļa/sadaļas");
  it.todo("PL-045: IrissScanListClient avots/ieraksts");
  it.todo("PL-046: IrissOfferForm bildes ielāde");
  it.todo("PL-047: AdminThecarapiRecords izsoles");
  it.todo("PL-048: AdminOutvinDataSourcesCard kredītu+s");
  it.todo("PL-049: AdminOutvinDealerReportFields pozīcija/pozīcijas");
  it.todo("PL-050: AdminOrderCopilotPanel pielikumi/darbības");
  it.todo("PL-051: AdminDealerSendDialog failu/failiem");
  it.todo("PL-052: AdminDealerExtraMenu izvēlēta/izvēlētas");
  it.todo("PL-053: AdminCostsView avots/avoti");
  it.todo("PL-054: AdminAuditSendDialog fails/faili");
  it.todo("PL-055: AdminAtraParbaudeFacts izsoles sufikss");
  it.todo("PL-056: auction-archive-facts bojājums/bojājumi");
  it.todo("PL-057: admin-costs unitsPhrase n===1");
  it.todo("PL-058: admin-push-shared neapmaksāti pasūtījumi");

  it.todo("PL-059: fact-check-extra-facts bojājum+s/i");

  it.todo("PL-EN-001: auction-archive EN n===1 auctions/photos");
  it.todo("PL-EN-002: auction-archive-email-i18n EN plurals");
  it.todo("PL-EN-003: client-report-i18n EN owners");
  it.todo("PL-EN-004: latvia-registration-tenure EN/DE day units");

  it.todo("PL-060: email html-templates 24 stundas fiksēts");
  it.todo("PL-061: AdminAuditSlaWarningBanner atlikušas + h/min");
  it.todo("PL-062: dealer-review-score decimāls gadi");
  it.todo("PL-063: admin-ai-mileage-forensics dienas");
  it.todo("PL-064: nulles forma 0 pasūtījumu(lēmums)");
});