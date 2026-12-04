/**
 * WhatsApp / īsziņu šablonu un wa.me audita parādnieki.
 * Katrs it.todo atbilst vienam ID docs/audits/whatsapp-templates.md.
 * 2. solī: implementēt un noņemt todo.
 */
import { describe, it, expect } from "vitest";

/** Jāsaskan ar WA-xxx ierakstu skaitu audita dokumentā. */
export const WHATSAPP_TEMPLATES_KNOWN_DEBT_COUNT = 17;

describe("whatsapp templates audit debt (docs/audits/whatsapp-templates.md)", () => {
  it("known debt count matches documented findings", () => {
    expect(WHATSAPP_TEMPLATES_KNOWN_DEBT_COUNT).toBe(17);
  });

  it.todo("WA-001: vienots buildWaMeUrl visiem ceļiem (ne fragmentēti builderi)");

  it.todo("WA-002: buildClientLinkWhatsAppUrl ārzemju numuriem nepiestiprina 371");

  it.todo("WA-003: IRISS car-share / offer / PD lieto normalizeWhatsAppPhoneDigits");

  it.todo("WA-004: OrderDetailWorkspace sendReportWhatsappHref no šablona un derīga VIN");

  it.todo("WA-005: buildIrissPdWhatsAppText saglabā lasāmu formējumu (rindas pirms saites)");

  it.todo("WA-006: IRISS PD WhatsApp valodas politika (vai tikai LV)");

  it.todo("WA-007: wa.listing_peek prefill iekļauj operatora komentāru");

  it.todo("WA-008: dealer send ready WA encoded URL garums zem praktiskā griesta");

  it.todo("WA-009: public/p/k8n2qm4w.html wa.me no env vai atzīmēts kā demo");

  it.todo("WA-010: WhatsAppFab / kontakti - vai vajag hero tipa prefill");

  it.todo("WA-011: PROVIN vs IRISS brendings šablonos paliek šķirts");

  it.todo("WA-012: encodeURIComponent / URLSearchParams regression (LV, &, #, emoji, jaunas rindas)");

  it.todo("WA-013: neaizpildīti {{mainīgie}} un {vietturi} bloķē atvēršanu");

  it.todo("WA-014: summas formāts NN,NN € WhatsApp tekstos no šabloniem");

  it.todo("WA-015: nav Unicode garo svītru klienta WhatsApp izvadā");

  it.todo("WA-016: operatora brīvais whatsappText drošs ievietošanai (upsell, IRISS share)");

  it.todo("WA-017: PROVIN daudzvalodu WA vs IRISS LV dokumentēts un konsekvents");
});