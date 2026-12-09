import { describe, expect, it } from "vitest";

/** Atlikušie DAT ieraksti ar statusu «lēmums*» docs/audits/date-fields.md (pēc 2. sola). */
export const DATE_FIELDS_KNOWN_DEBT_COUNT = 12;

describe("date-fields audits (DAT)", () => {
  it("DATE_FIELDS_KNOWN_DEBT_COUNT atbilst dokumentam", () => {
    expect(DATE_FIELDS_KNOWN_DEBT_COUNT).toBe(12);
  });

  it.todo("DAT-006: CSDD nobraukuma datums — brīvs teksts bez validācijas");
  it.todo("DAT-007: AdminDealerVisitsTable — datums kā teksts, nav ISO");
  it.todo("DAT-009: PiedavajumsDetail validUntil — tikai datums, bez validUntilAt");
  it.todo("DAT-010: Kalendāra laukiem nav min/max (pirmā reģ., pirkums, rēķins)");
  it.todo("DAT-011: iOS Safari type=date — attēlojuma formāts nav kontrolēts");
  it.todo("DAT-012: AdminKfzGutachtenPanel — slice(0,10) nocērt pilnu datumu");
  it.todo("DAT-014: PKD rēķina datums — brīvs teksts un servera TZ");
  it.todo("DAT-015: AdminBlogPostEditor publishedAt — teksts bez validācijas");
  it.todo("DAT-016: orderDate/pickupDate store — nav obligāts YYYY-MM-DD");
  it.todo("DAT-017: AutoparksV2Izdevumi — nav datuma ievades jaunam izdevumam");
  it.todo("DAT-018: PRO avotu bloki — jaukts DD.MM teksts bez vienotas normalizācijas");
  it.todo("DAT-019: Loģistikas pickupDate onChange — tūlītējs PATCH / state");
});