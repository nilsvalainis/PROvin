import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { isAdminGoogleLoginEnabled } from "@/lib/admin-session-token";
import { marketplaceAutoEnabled, marketplaceLoadsEnabled } from "@/lib/marketplace/cost-caps";
import { thecarapiAdminFlag, thecarapiVinScanFlag } from "@/lib/vin-scan/thecarapi-flags";

/** Visi auditā reģistrētie atradumu ID (ar statusu dokumentā). */
export const FEATURE_FLAGS_KNOWN_DEBT_COUNT = 18;

/** Atvērtie parādi / lēmums Claude/Nils (2. solis). */
export const FEATURE_FLAGS_OPEN_DEBT_COUNT = 11;

const AUDIT_DOC = path.join(process.cwd(), "docs/audits/feature-flags.md");
const ENV_EXAMPLE = path.join(process.cwd(), ".env.example");

describe("feature flags audit registry", () => {
  it("audit document exists and lists all known debt IDs", () => {
    const text = readFileSync(AUDIT_DOC, "utf8");
    for (let i = 1; i <= FEATURE_FLAGS_KNOWN_DEBT_COUNT; i += 1) {
      const id = `FF-${String(i).padStart(3, "0")}`;
      expect(text, `missing ${id} in ${AUDIT_DOC}`).toContain(id);
    }
    expect(text).toContain(`FEATURE_FLAGS_OPEN_DEBT_COUNT = ${FEATURE_FLAGS_OPEN_DEBT_COUNT}`);
  });

  it("FF-001: marketplace tukšs env = ieslēgts (apzināts Nils 30.10.2026)", () => {
    const prevLoads = process.env.MARKETPLACE_LOADS_ENABLED;
    const prevAuto = process.env.MARKETPLACE_AUTO_ENABLED;
    try {
      delete process.env.MARKETPLACE_LOADS_ENABLED;
      delete process.env.MARKETPLACE_AUTO_ENABLED;
      expect(marketplaceLoadsEnabled()).toBe(true);
      expect(marketplaceAutoEnabled()).toBe(true);
    } finally {
      if (prevLoads == null) delete process.env.MARKETPLACE_LOADS_ENABLED;
      else process.env.MARKETPLACE_LOADS_ENABLED = prevLoads;
      if (prevAuto == null) delete process.env.MARKETPLACE_AUTO_ENABLED;
      else process.env.MARKETPLACE_AUTO_ENABLED = prevAuto;
    }
    const envExample = readFileSync(ENV_EXAMPLE, "utf8");
    const audit = readFileSync(AUDIT_DOC, "utf8");
    expect(envExample).toMatch(/FF-001/);
    expect(audit).toMatch(/apzināts.*FF-001|FF-001.*apzināts/i);
  });

  it("FF-002: cost-caps komentārs vairs neapgalvo, ka auto vienmēr izslēgts kodā", () => {
    const src = readFileSync(path.join(process.cwd(), "lib/marketplace/cost-caps.ts"), "utf8");
    expect(src).not.toMatch(/vienmēr izslēgta kodā/i);
    expect(src).toMatch(/FF-001/);
  });

  it("FF-004: .env.example vairs nenomā PROVIN SELECT env slēdzi", () => {
    const envExample = readFileSync(ENV_EXAMPLE, "utf8");
    expect(envExample).not.toMatch(/NEXT_PUBLIC_PROVIN_SELECT_PUBLIC/);
    expect(envExample).toMatch(/isProvinSelectPublic/i);
  });

  it("FF-005: TheCarApi karogi pieņem tikai `true` (bez `1`)", () => {
    expect(thecarapiVinScanFlag({ THECARAPI_VIN_SCAN_ENABLED: "true" })).toBe(true);
    expect(thecarapiVinScanFlag({ THECARAPI_VIN_SCAN_ENABLED: "1" })).toBe(false);
    expect(thecarapiAdminFlag({ THECARAPI_ADMIN_ENABLED: "True" })).toBe(false);
  });

  it("FF-006: ADMIN_GOOGLE_LOGIN_ENABLED tikai `1`", () => {
    const env = (partial: Record<string, string>) => partial as NodeJS.ProcessEnv;
    expect(isAdminGoogleLoginEnabled(env({ ADMIN_GOOGLE_LOGIN_ENABLED: "1" }))).toBe(true);
    expect(isAdminGoogleLoginEnabled(env({ ADMIN_GOOGLE_LOGIN_ENABLED: "true" }))).toBe(false);
    expect(isAdminGoogleLoginEnabled(env({}))).toBe(false);
  });

  it("FF-014: lib/env-boolean.ts eksportē parseEnvBoolean", async () => {
    const mod = await import("@/lib/env-boolean");
    expect(typeof mod.parseEnvBoolean).toBe("function");
    expect(typeof mod.parseEnvBooleanOptOut).toBe("function");
  });

  it.todo("FF-003: MARKETPLACE_RADAR_LOADS_ENABLED hardcoded vs env slēdzis radaram — lēmums Claude/Nils");
  it.todo("FF-007: TECH_RISK_V2 / TECH_RISK_V2_ENABLED build-time — lēmums Claude/Nils");
  it.todo("FF-008: TRAINING_V2 un NEXT_PUBLIC_TRAINING_V2 server/client šķērsošana — lēmums Claude/Nils");
  it.todo("FF-009: AI_HISTORICAL_REPORTS noklusējums ieslēgts — lēmums Claude/Nils");
  it.todo("FF-010: NEXT_PUBLIC_TIKTOK_PIXEL_ID iebūvēts noklusējums — lēmums Claude/Nils");
  it.todo("FF-011: NEXT_PUBLIC_DEALER_COVERAGE_HINT tikai === 1 — lēmums Claude/Nils");
  it.todo("FF-012: IRISS_LISTINGS_STORE_RAW tukšs = ieslēgts — lēmums Claude/Nils");
  it.todo("FF-013: IRISS_LISTINGS_VIN_OCR noklusējums ieslēgts — lēmums Claude/Nils");
  it.todo("FF-015: hardcoded AI_EXTRACT_DISABLED / PROVIN_KB_EUR_ACTIVE / SHOW_* — lēmums Claude/Nils");
  it.todo("FF-016: REVIEW_ASK_AUTO_DISABLED un IRISS_WAYBILL_AUTO tikai === 1 — lēmums Claude/Nils");
  it.todo("FF-017: papildu slēdžu matrica testos — lēmums Claude/Nils");
  it.todo("FF-018: CSDD_PAID_AUTO_B2B opt-out RUNBOOK — lēmums Claude/Nils");
});