import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Zināmo feature-flag parāda uzskaite (atbilst `docs/audits/feature-flags.md` FF-001 … FF-018).
 * Implementācijas testi - 2. solī pēc `lib/env-boolean.ts` vai konkrētu labojumu.
 */
export const FEATURE_FLAGS_KNOWN_DEBT_COUNT = 18;

const AUDIT_DOC = path.join(process.cwd(), "docs/audits/feature-flags.md");

describe("feature flags audit registry", () => {
  it("audit document exists and lists all known debt IDs", () => {
    const text = readFileSync(AUDIT_DOC, "utf8");
    for (let i = 1; i <= FEATURE_FLAGS_KNOWN_DEBT_COUNT; i += 1) {
      const id = `FF-${String(i).padStart(3, "0")}`;
      expect(text, `missing ${id} in ${AUDIT_DOC}`).toContain(id);
    }
  });

  it.todo("FF-001: marketplace loads/auto default-on dokumentēts un (pēc lēmuma) safe-by-default produkcijā");
  it.todo("FF-002: marketplaceAutoEnabled komentārs atbilst faktiskajai uzvedībai");
  it.todo("FF-003: MARKETPLACE_RADAR_LOADS_ENABLED hardcoded vs env slēdzis radaram");
  it.todo("FF-004: NEXT_PUBLIC_PROVIN_SELECT_PUBLIC dokumentācija vai isProvinSelectPublic() saskaņota");
  it.todo("FF-005: THECARAPI_*_ENABLED parsē tikai true (vienot ar citiem slēdžiem vai dokumentēt)");
  it.todo("FF-006: ADMIN_GOOGLE_LOGIN_ENABLED parsē tikai 1");
  it.todo("FF-007: TECH_RISK_V2 / PROVIN_AUTO_SOURCES_COMPARISON === 1 un TECH_RISK_V2_ENABLED build-time");
  it.todo("FF-008: TRAINING_V2 un NEXT_PUBLIC_TRAINING_V2 server/client šķērsošana");
  it.todo("FF-009: AI_HISTORICAL_REPORTS noklusējums ieslēgts");
  it.todo("FF-010: NEXT_PUBLIC_TIKTOK_PIXEL_ID iebūvēts noklusējums bez env");
  it.todo("FF-011: NEXT_PUBLIC_DEALER_COVERAGE_HINT tikai === 1");
  it.todo("FF-012: IRISS_LISTINGS_STORE_RAW tukšs = ieslēgts");
  it.todo("FF-013: IRISS_LISTINGS_VIN_OCR noklusējums ieslēgts");
  it.todo("FF-014: kopīga parseEnvBoolean utilīta un parsēšanas matrica");
  it.todo("FF-015: hardcoded AI_EXTRACT_DISABLED / PROVIN_KB_EUR_ACTIVE / SHOW_* - lēmums dzēst vai env");
  it.todo("FF-016: REVIEW_ASK_AUTO_DISABLED un IRISS_WAYBILL_AUTO tikai === 1");
  it.todo("FF-017: testu pārklājums abiem slēdža zariem kritiskajiem env");
  it.todo("FF-018: CSDD_PAID_AUTO_B2B_ENABLED opt-out dokumentēts operātoram");
});