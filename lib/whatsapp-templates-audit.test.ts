/**
 * WhatsApp / īsziņu šablonu un wa.me audita parādnieki.
 * Skatīt docs/audits/whatsapp-templates.md.
 */
import { describe, it, expect } from "vitest";
import { buildClientLinkWhatsAppUrl } from "@/lib/client-link";
import { buildIrissCarShareWhatsAppUrl } from "@/lib/iriss-car-share";
import { buildIrissOfferClientLinkWhatsAppUrl } from "@/lib/iriss-offer-client-link";
import { irissPdClientWhatsAppHref } from "@/lib/iriss-piedavajumi";
import { dealerSendWhatsappUrl } from "@/lib/dealer-send-message";
import {
  buildWaMeUrl,
  prepareWhatsAppTextForUrl,
  WHATSAPP_WA_ME_TRUNCATION_SUFFIX,
} from "@/lib/whatsapp-wa-me-url";
import {
  whatsappPrefillForOrder,
  whatsappPrefillReportReady,
} from "@/lib/admin-whatsapp-messages";
import {
  buildIrissOfferClientLinkMessage,
  IRISS_OFFER_PUBLIC_BRAND,
} from "@/lib/iriss-offer-client-link";

/** Atlikušie atradumi bez implementācijas (it.todo). */
export const WHATSAPP_TEMPLATES_KNOWN_DEBT_COUNT = 9;

describe("whatsapp templates audit debt (docs/audits/whatsapp-templates.md)", () => {
  it("known debt count matches documented open findings", () => {
    expect(WHATSAPP_TEMPLATES_KNOWN_DEBT_COUNT).toBe(9);
  });

  it("WA-001: kanoniskais buildWaMeUrl un dealerSendWhatsappUrl", () => {
    expect(dealerSendWhatsappUrl("+371 29 000 000", "Labdien!")).toBe(
      buildWaMeUrl("+371 29 000 000", "Labdien!"),
    );
    expect(dealerSendWhatsappUrl(null, "a b")).toBe("https://wa.me/?text=a%20b");
  });

  it("WA-002: klienta apmaksas saite - ārzemju numurs bez 371", () => {
    const text = "Apmaksa: https://www.provin.lv/s/exampleToken___________";
    const wa = buildClientLinkWhatsAppUrl("+370 612 34567", text);
    expect(wa.startsWith("https://wa.me/37061234567?text=")).toBe(true);
    expect(wa).not.toContain("/371370");
  });

  it("WA-003: IRISS builderi normalizē LV 8 ciparus", () => {
    const text = "Auto https://www.provin.lv/a/tok";
    expect(buildIrissCarShareWhatsAppUrl("20000000", text).startsWith("https://wa.me/37120000000?text=")).toBe(
      true,
    );
    expect(buildIrissOfferClientLinkWhatsAppUrl("20000000", text).startsWith("https://wa.me/37120000000?text=")).toBe(
      true,
    );
    expect(
      irissPdClientWhatsAppHref({ phone: "20000000" }, text).startsWith("https://wa.me/37120000000?text="),
    ).toBe(true);
  });

  it("WA-008: garš teksts saīsināts pirms wa.me", () => {
    const long = "X".repeat(4000);
    const prepared = prepareWhatsAppTextForUrl(long);
    expect(prepared.endsWith(WHATSAPP_WA_ME_TRUNCATION_SUFFIX)).toBe(true);
    expect(encodeURIComponent(prepared).length).toBeLessThanOrEqual(2048);
    expect(dealerSendWhatsappUrl("+371 20000000", long).includes(encodeURIComponent(WHATSAPP_WA_ME_TRUNCATION_SUFFIX))).toBe(
      true,
    );
  });

  it("WA-012: kodējums LV, &, jaunas rindas", () => {
    const raw = "Rūsa & korozija?\nZZ999ZZ999ZZZZZZZ";
    const url = buildWaMeUrl("+49 1500000000", raw);
    expect(decodeURIComponent(url.split("?text=")[1]!)).toBe(raw);
  });

  it("WA-013: neaizpildīti vietturi netiek iekļauti URL tekstā", () => {
    const url = buildWaMeUrl("+371 20000000", "{{summa}} Sveiki {saite}");
    expect(decodeURIComponent(url.split("?text=")[1]!)).toBe("Sveiki");
  });

  it.todo("WA-004 (lēmums Claude/Nils): OrderDetailWorkspace sendReportWhatsappHref no šablona");

  it.todo("WA-005: buildIrissPdWhatsAppText formējums");

  it.todo("WA-006: IRISS PD WhatsApp valodas politika");

  it.todo("WA-007 (lēmums Claude/Nils): wa.listing_peek prefill ar operatora komentāru");

  it.todo("WA-009: public/p/k8n2qm4w.html wa.me no env");

  it.todo("WA-010: WhatsAppFab prefill");

  it("WA-011: PROVIN WA un IRISS piedāvājums nejauc zīmolus", () => {
    const provin = whatsappPrefillReportReady({ kind: "audits", vin: "WAUZZZF44LA062962" });
    expect(provin).toContain("PROVIN AUDITS");
    expect(provin).not.toContain("Dzintarzeme");
    expect(provin).not.toContain("IRISS");

    const irissMsg = buildIrissOfferClientLinkMessage({
      url: "https://www.provin.lv/a/exampletoken________",
      vehicle: "Volvo XC90",
    });
    expect(IRISS_OFFER_PUBLIC_BRAND).toBe("Dzintarzeme Auto");
    expect(irissMsg.text).toContain("Dzintarzeme Auto");
    expect(irissMsg.text).not.toMatch(/\bPROVIN\b/);
  });

  it.todo("WA-014: summas formāts šablonos");

  it("WA-015: kanoniskajos WA prefiliem nav Unicode garo svītru", () => {
    const samples = [
      whatsappPrefillForOrder({ checkoutLine: "dealer", vin: "WAUZZZF44LA062962" }),
      whatsappPrefillForOrder({ checkoutLine: "audits", vin: "WAUZZZF44LA062962" }),
      buildIrissOfferClientLinkMessage({ url: "https://www.provin.lv/a/t", vehicle: "BMW 320" }).text,
    ];
    for (const t of samples) {
      expect(t).not.toMatch(/—/);
      expect(t).not.toMatch(/–/);
    }
  });

  it.todo("WA-016: operatora brīvais whatsappText");

  it.todo("WA-017: daudzvalodu politika dokumentēta");
});