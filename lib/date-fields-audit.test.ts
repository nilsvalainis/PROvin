import { describe, it, expect } from "vitest";

/** Skaits DAT ierakstiem ar statusu «lēmums*» docs/audits/date-fields.md (bez «droši»). */
export const DATE_FIELDS_KNOWN_DEBT_COUNT = 18;

describe("date-fields audits (DAT) — 1. solis, tikai TODO", () => {
  it("DATE_FIELDS_KNOWN_DEBT_COUNT atbilst dokumentam", () => {
    expect(DATE_FIELDS_KNOWN_DEBT_COUNT).toBe(18);
  });

  it.todo("DAT-001: AdminOrdersTable ManualOrderDateCell — datetime-local neizmanto Europe/Riga");
  it.todo("DAT-002: emptyIrissPasutijums orderDate — UTC slice, ne Rīgas ymd");
  it.todo("DAT-003: B2B demo orderDate — UTC slice noklusējums");
  it.todo("DAT-004: Loģistikas kabinets createdAt.slice(0,10) — bez Rīgas kalendāra");
  it.todo("DAT-005: AdminCsddSourceBlock type=date — vecais DD.MM.GGGG nesaderīgs ar input");
  it.todo("DAT-006: CSDD nobraukuma datums — brīvs teksts bez validācijas");
  it.todo("DAT-007: AdminDealerVisitsTable — datums kā teksts, nav ISO");
  it.todo("DAT-008: IrissOfferDeadlineField — regression: Rīgas datums+laiks → UTC ISO");
  it.todo("DAT-009: PiedavajumsDetail validUntil — tikai datums, bez validUntilAt");
  it.todo("DAT-010: Kalendāra laukiem nav min/max (pirmā reģ., pirkums, rēķins)");
  it.todo("DAT-011: iOS Safari type=date — attēlojuma formāts nav kontrolēts");
  it.todo("DAT-012: AdminKfzGutachtenPanel — slice(0,10) nocērt pilnu datumu");
  it.todo("DAT-013: IrissLogistikaClient šodiena — UTC iso slice");
  it.todo("DAT-014: PKD rēķina datums — brīvs teksts un servera TZ");
  it.todo("DAT-015: AdminBlogPostEditor publishedAt — teksts bez validācijas");
  it.todo("DAT-016: orderDate/pickupDate store — nav obligāts YYYY-MM-DD");
  it.todo("DAT-017: AutoparksV2Izdevumi — nav datuma ievades jaunam izdevumam");
  it.todo("DAT-018: PRO avotu bloki — jaukts DD.MM teksts bez vienotas normalizācijas");
  it.todo("DAT-019: Loģistikas pickupDate onChange — tūlītējs PATCH / state");
  it.todo("DAT-020: B2B arhīva dateFrom/dateTo — regression native date");
  it.todo("DAT-021: Autoparks v2 API invalid_date — regression ISO");
  it.todo("DAT-022: formatYmdLv / formatLogisticsDate — regression DD.MM.GGGG");
  it.todo("DAT-023: iriss-advance rigaTodayYmd — regression Europe/Riga");
});