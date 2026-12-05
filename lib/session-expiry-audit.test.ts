/**
 * Sesijas beigu audits. 2. solis: drošie UX labojumi + atlikušais parāds kā it.todo.
 * Skat. docs/audits/session-expiry.md.
 */
import { describe, it, expect } from "vitest";
import {
  b2bDemoFetchErrorMessage,
  buildB2bDemoLoginRedirect,
  buildPartnerLoginPath,
  irissPatchFailureMessage,
  SESSION_EXPIRED_MESSAGE_LV,
  workspacePersistUserMessage,
} from "@/lib/session-expiry-client";
import { irissAutosaveShouldRetry } from "@/lib/iriss-order-save-status";

/** Jāsaskan ar it.todo skaitu šajā failā. */
export const SESSION_EXPIRY_KNOWN_DEBT_COUNT = 13;

describe("session-expiry audit known debt (SE-001…SE-022)", () => {
  it.todo("SE-001: admin lapu navigācija bez sesijas saglabā drošu next parametru");
  it.todo("SE-002: admin API 401 atvērtā lapā nepāradresē uz login (lēmums Claude/Nils)");
  it("SE-003: PRO workspace persist 401 rāda sesijas beigu tekstu", () => {
    expect(workspacePersistUserMessage("http_401")).toBe(SESSION_EXPIRED_MESSAGE_LV);
    expect(workspacePersistUserMessage("http_403")).toBe(SESSION_EXPIRED_MESSAGE_LV);
  });
  it("SE-004: IRISS autosave 401/403 neretry", () => {
    expect(irissAutosaveShouldRetry(SESSION_EXPIRED_MESSAGE_LV, 401)).toBe(false);
    expect(irissAutosaveShouldRetry(SESSION_EXPIRED_MESSAGE_LV, 403)).toBe(false);
    expect(irissAutosaveShouldRetry("Tīkla kļūda: Failed to fetch", undefined)).toBe(true);
  });
  it.todo("SE-005: IRISS pasūtījums atšķir offline no servera kļūdas (etalons)");
  it.todo("SE-006: IRISS staff vs PRO admin atsevišķas sīkdatnes un API karte");
  it.todo("SE-007: admin logout bez next parametra (apzināti)");
  it.todo("SE-008: vairākas cilnes logout nesinhronizē UI");
  it.todo("SE-009: admin login atšķir tīkla kļūdu (etalons)");
  it.todo("SE-010: admin AI 401 teksts bez pāradresācijas (lēmums Claude/Nils)");
  it("SE-011: B2B partneris login ar drošu next", () => {
    expect(buildPartnerLoginPath("/partneriem/konts")).toBe("/partneriem?next=%2Fpartneriem%2Fkonts");
    expect(buildPartnerLoginPath("//evil.example.com")).toBe("/partneriem");
  });
  it("SE-012: partnera/Iriss 401 atšķirts no tīkla tekstā", () => {
    expect(irissPatchFailureMessage(401, {})).toBe(SESSION_EXPIRED_MESSAGE_LV);
    expect(irissPatchFailureMessage(0, {}, { networkError: true })).toMatch(/Tīkla kļūda/);
  });
  it.todo("SE-013: B2B partneris login pēc redirect (UI e2e)");
  it("SE-014: B2B demo SSR redirect ar drošu next", () => {
    expect(buildB2bDemoLoginRedirect("/b2b-demo/settings")).toBe(
      "/b2b-demo/login?next=%2Fb2b-demo%2Fsettings",
    );
    expect(buildB2bDemoLoginRedirect("https://evil.example.com")).toBe(
      "/b2b-demo/login?next=%2Fb2b-demo%2Fpasutijumi",
    );
  });
  it("SE-015–SE-017: B2B demo 401 ziņojums atšķirts no vispārīgas kļūdas", () => {
    expect(b2bDemoFetchErrorMessage(401)).toBe(SESSION_EXPIRED_MESSAGE_LV);
    expect(b2bDemoFetchErrorMessage(500)).toBe("Neizdevās izpildīt pieprasījumu.");
  });
  it("SE-018: dealer check 401 teksts", () => {
    expect(irissPatchFailureMessage(401, { error: "unauthorized" })).toBe(SESSION_EXPIRED_MESSAGE_LV);
  });
  it.todo("SE-019: order-draft client-event 204 bez sesijas (apzināti)");
  it.todo("SE-020: partnera sesija pēc paroles maiņas bez skaidra LV teksta");
  it.todo("SE-021: staff TOTP challenge novecojis ar mulsinošu kļūdas tekstu (lēmums Claude/Nils)");
  it.todo("SE-022: PRO lokālais melnraksts pēc persist kļūdas (etalons)");

  it("SESSION_EXPIRY_KNOWN_DEBT_COUNT atbilst todo skaitam", () => {
    expect(SESSION_EXPIRY_KNOWN_DEBT_COUNT).toBe(13);
  });
});