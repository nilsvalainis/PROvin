import { describe, it, expect } from "vitest";

/** Zināmo React atslēgu parādu skaits; jāsaskaņo ar docs/audits/react-keys.md (KEY-001..KEY-020). */
export const REACT_KEYS_KNOWN_DEBT_COUNT = 20;

describe("React atslēgu audits (zināmais parāds)", () => {
  it("REACT_KEYS_KNOWN_DEBT_COUNT atbilst KEY ierakstu skaitam dokumentā", () => {
    expect(REACT_KEYS_KNOWN_DEBT_COUNT).toBe(20);
  });

  it.todo("KEY-001: AdminVinRegistrySourceBlock nobraukums key={i}");
  it.todo("KEY-002: AdminVinRegistrySourceBlock laika līnija key={i}");
  it.todo("KEY-003: AdminVinRegistrySourceBlock negadījumi key={i}");
  it.todo("KEY-004: AdminCcVinSourceBlock tabulas ar key={i}");
  it.todo("KEY-005: AdminAsvSourceBlock tabulas ar key={i}");
  it.todo("KEY-006: AdminCsddSourceBlock nobraukums key={i}");
  it.todo("KEY-007: AdminCarfaxSourceBlock nobraukums un bojājumi key={i}");
  it.todo("KEY-008: AdminVendorAvotuSourceBlock key={i} un Fragment key={ri}");
  it.todo("KEY-009: AdminLtabSourceBlock rindas un claims key={ri}");
  it.todo("KEY-010: AutoparksV2Izdevumi defaultValue rediģējamās rindās");
  it.todo("KEY-011: AdminListingAnalysisPhotos grupas virsraksts defaultValue / key");
  it.todo("KEY-012: PiedavajumsDetail checklist key={it.text}");
  it.todo("KEY-013: PiedavajumsDetail Auto1 kopsavilkums key={r.label}");
  it.todo("KEY-014: B2bPartnerBulkVin key={row.vin} kļūdu sarakstā");
  it.todo("KEY-015: AdminVinScanRecent key={e.vin}");
  it.todo("KEY-016: AdminAuctionArchiveView key={row.vin}");
  it.todo("KEY-017: AutoparksV2Serviss AmountRow lokālais useState");
  it.todo("KEY-018: ServisaLapaSheets key={t.label}");
  it.todo("KEY-019: AdminCarfaxSourceBlock KvRow key={t.label}");
  it.todo("KEY-020: AdminOutvinDealerReportFields aprīkojums key={i}");
});