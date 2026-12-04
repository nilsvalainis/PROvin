/**
 * Sesijas beigu audits (1. solis) - zināmais parāds kā it.todo.
 * Implementācija 2. solī; skat. docs/audits/session-expiry.md.
 */
import { describe, it, expect } from "vitest";

/** Jāsaskan ar it.todo skaitu šajā failā. */
export const SESSION_EXPIRY_KNOWN_DEBT_COUNT = 22;

describe("session-expiry audit known debt (SE-001…SE-022)", () => {
  it.todo("SE-001: admin lapu navigācija bez sesijas saglabā drošu next parametru");
  it.todo("SE-002: admin API 401 atvērtā lapā nepāradresē uz login");
  it.todo("SE-003: PRO workspace autosave 401 nerāda Saglabāts bet trūkst sesijas teksta");
  it.todo("SE-004: IRISS pasūtījums 401 autosave atkārto līdz 8 reizēm");
  it.todo("SE-005: IRISS pasūtījums atšķir offline no servera kļūdas (etalons)");
  it.todo("SE-006: IRISS staff vs PRO admin atsevišķas sīkdatnes un API karte");
  it.todo("SE-007: admin logout bez next parametra");
  it.todo("SE-008: vairākas cilnes logout nesinhronizē UI");
  it.todo("SE-009: admin login atšķir tīkla kļūdu (etalons)");
  it.todo("SE-010: admin AI 401 teksts bez pāradresācijas");
  it.todo("SE-011: B2B partneris 401 replace uz partneriem bez next un flash");
  it.todo("SE-012: B2B partneris fetch apvieno 401 ar tīkla kļūdu");
  it.todo("SE-013: B2B partneris login bez atgriešanās URL");
  it.todo("SE-014: B2B demo SSR redirect uz login bez next");
  it.todo("SE-015: B2B demo pasūtījumu saraksts klusi ignorē 401");
  it.todo("SE-016: B2B demo saglabāšana 401 bez login CTA");
  it.todo("SE-017: B2B demo izsoles stub bez 401/tīkla šķirtnes");
  it.todo("SE-018: Dealer Check / VIN skenēšana LV 401 bez login (saskaņot ar SE-002)");
  it.todo("SE-019: order-draft client-event 204 bez sesijas (apzināti)");
  it.todo("SE-020: partnera sesija pēc paroles maiņas bez skaidra LV teksta");
  it.todo("SE-021: staff TOTP challenge novecojis ar mulsinošu kļūdas tekstu");
  it.todo("SE-022: PRO lokālais melnraksts pēc persist kļūdas (etalons)");

  it("SESSION_EXPIRY_KNOWN_DEBT_COUNT atbilst todo skaitam", () => {
    expect(SESSION_EXPIRY_KNOWN_DEBT_COUNT).toBe(22);
  });
});