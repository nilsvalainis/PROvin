import { afterEach, describe, expect, it, vi } from "vitest";
import { publicAuditsPlanCtaUrl } from "@/lib/public-audits-cta-url";
import {
  buildDealerSendMessage,
  dealerSendWhatsappUrl,
  toggleDealerSendOption,
  type DealerSendChannel,
  type DealerSendSituation,
} from "@/lib/dealer-send-message";
import { GOOGLE_REVIEW_URL } from "@/lib/messages/shared-blocks";
import { DEALER_DATA_SOURCE_NOTE } from "@/lib/dealer-data-source-note";

const VIN = "WBAUY11040F054037";
const offer = { url: "https://www.provin.lv/lv/papildinajums/abc", priorCents: 2499, chargeCents: 7500, targetCents: 9999 };
const CHANNELS: DealerSendChannel[] = ["email", "whatsapp"];
const SITUATIONS: DealerSendSituation[] = ["ready", "no_data", "cancelled"];

describe("dealer send dialog options", () => {
  it("offer and review request are independent (Nils 22.11)", () => {
    let o = toggleDealerSendOption({ offer: false, review: false }, "offer", true);
    expect(o).toEqual({ offer: true, review: false });
    o = toggleDealerSendOption(o, "review", true);
    expect(o).toEqual({ offer: true, review: true });
    o = toggleDealerSendOption(o, "offer", false);
    expect(o).toEqual({ offer: false, review: true });
    o = toggleDealerSendOption(o, "review", false);
    expect(o).toEqual({ offer: false, review: false });
  });
});

describe("dealer send texts", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("ready e-mail with offer lists the paid amount, top-up and total and the link", () => {
    const m = buildDealerSendMessage({ channel: "email", situation: "ready", b2b: false, vin: VIN, offer });
    expect(m.subject).toBe(`PROVIN · Atskaite gatava · Oficiālā dīlera dati · ${VIN}`);
    expect(m.text).toContain(`dīlera dati auto VIN ${VIN} ir gatavi - PDF pielikumā.`);
    expect(m.text).toContain("Jau samaksāts: 24,99 €");
    expect(m.text).toContain("Piemaksa: 75,00 €");
    expect(m.text).toContain("Kopā: 99,99 €");
    expect(m.text).toContain(`Apmaksāt: ${offer.url} (saite derīga 30 dienas)`);
    expect(m.text).not.toContain(GOOGLE_REVIEW_URL);
    expect(m.text.endsWith("Ar cieņu,\nPROVIN.LV")).toBe(true);
  });

  it("ready WhatsApp with review asks for a Google review and has no offer", () => {
    const m = buildDealerSendMessage({ channel: "whatsapp", situation: "ready", b2b: false, vin: VIN, review: true });
    expect(m.subject).toBeUndefined();
    expect(m.text).toContain("PDF pievienojam zemāk.");
    expect(m.text).toContain(`atsauksmi Google: ${GOOGLE_REVIEW_URL}`);
    expect(m.text).not.toContain("Piemaksa");
    expect(m.text.endsWith("\nPROVIN.LV")).toBe(true);
  });

  it("offer and review together: offer block first, then the review request (Nils 22.11)", () => {
    for (const channel of ["email", "whatsapp"] as const) {
      const m = buildDealerSendMessage({ channel, situation: "ready", b2b: false, vin: VIN, offer, review: true });
      expect(m.text).toContain(offer.url);
      expect(m.text).toContain(GOOGLE_REVIEW_URL);
      expect(m.text.indexOf(offer.url)).toBeLessThan(m.text.indexOf(GOOGLE_REVIEW_URL));
    }
  });

  it("plain ready message has no offer, no review and no empty gaps", () => {
    const m = buildDealerSendMessage({ channel: "email", situation: "ready", b2b: false, vin: VIN });
    expect(m.text).toBe(
      [
        "Labdien!",
        "",
        `Jūsu pasūtītie oficiālā dīlera dati auto VIN ${VIN} ir gatavi - PDF pielikumā.`,
        "",
        DEALER_DATA_SOURCE_NOTE.lv,
        "",
        "Ja ir jautājumi vai pamanāt kļūdu, rakstiet mums - atbildiet uz šo e-pastu.",
        "",
        "Ar cieņu,",
        "PROVIN.LV",
      ].join("\n"),
    );
  });

  it("B2B: PROVIN brand without .LV and refund to the account balance", () => {
    const nd = buildDealerSendMessage({ channel: "email", situation: "no_data", b2b: true, vin: VIN, refundCents: 1499 });
    expect(nd.text).toContain("Summu 14,99 € atgriezām Jūsu PROVIN konta atlikumā.");
    expect(nd.text).not.toContain("uz karti");
    expect(nd.text).not.toContain("PROVIN.LV");
    expect(nd.text.endsWith("Ar cieņu,\nPROVIN")).toBe(true); // B2B bez «Nils» (Nils 25.11)
    const c = buildDealerSendMessage({ channel: "whatsapp", situation: "cancelled", b2b: true, vin: VIN, refundCents: 1499 });
    expect(c.text).toContain("atgriezām Jūsu PROVIN konta atlikumā.");
    expect(c.text.endsWith("\nPROVIN")).toBe(true);
    expect(c.text).not.toContain("Nils");
  });

  it("B2C no data: card refund with bank timing", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://www.provin.lv");
    const m = buildDealerSendMessage({ channel: "email", situation: "no_data", b2b: false, vin: VIN, refundCents: 2499 });
    expect(m.subject).toBe(`PROVIN · Dīlera dati nav pieejami, nauda atgriezta · ${VIN}`);
    expect(m.text).toContain("Maksājums (24,99 €) ir atmaksāts pilnā apmērā uz karti");
    expect(m.text).toContain("1-7 dienu laikā");
    expect(m.text).toContain(`Pasūtīt: ${publicAuditsPlanCtaUrl()}`);
  });

  it("ignores offer and review outside «Dati gatavi»", () => {
    const m = buildDealerSendMessage({ channel: "email", situation: "cancelled", b2b: false, vin: VIN, refundCents: 2499, offer, review: true });
    expect(m.text).not.toContain(offer.url);
    expect(m.text).not.toContain(GOOGLE_REVIEW_URL);
  });

  it("all texts follow the writing rules (short dash, no «eksperts», no buy/not-buy promise)", () => {
    for (const channel of CHANNELS) {
      for (const situation of SITUATIONS) {
        for (const b2b of [false, true]) {
          for (const opt of [{}, { offer }, { review: true }]) {
            const m = buildDealerSendMessage({ channel, situation, b2b, vin: VIN, refundCents: 2499, ...opt });
            const all = `${m.subject ?? ""}\n${m.text}`;
            expect(all).not.toMatch(/[—–]/);
            expect(all.toLowerCase()).not.toContain("eksperts");
            expect(all.toLowerCase()).not.toMatch(/pirkt\s*\/\s*nepirkt|ieteikumu pirkt/);
            expect(all).not.toMatch(/\n{3,}/);
            expect(all).not.toMatch(/\{\{|\}\}/);
            if (b2b) expect(all).not.toContain("PROVIN.LV");
          }
        }
      }
    }
  });
});

describe("dealer send WhatsApp link", () => {
  it("opens the client chat with the text", () => {
    expect(dealerSendWhatsappUrl("+371 29 000 000", "Labdien!")).toBe("https://wa.me/37129000000?text=Labdien!");
    expect(dealerSendWhatsappUrl(null, "a b")).toBe("https://wa.me/?text=a%20b");
  });
});

describe("dealer ready e-mail with few records (Nils 02.12, «A»)", () => {
  const few = "Ierakstu ir maz - tas parasti nozīmē, ka auto pēc kāda laika apkopts neatkarīgā servisā, kas šajā datubāzē ierakstus neveic. Tas nenozīmē, ka apkopes nav veiktas.";

  it("1-3 records: one calm sentence right after the data source note, no link in it", () => {
    for (const recordsCount of [1, 3]) {
      const m = buildDealerSendMessage({ channel: "email", situation: "ready", b2b: false, vin: "WAUZZZ8V2EA000000", recordsCount });
      const paras = m.text.split("\n\n");
      const at = paras.indexOf(few);
      expect(at, String(recordsCount)).toBeGreaterThan(0);
      expect(paras[at - 1]).toContain("ražotāja starptautiskās dīleru servisa datubāzes");
      expect(m.text.split(few)).toHaveLength(2);
    }
  });

  it("4+ records, unknown count, WhatsApp or no data: no sentence", () => {
    const cases = [
      { channel: "email" as const, situation: "ready" as const, recordsCount: 4 },
      { channel: "email" as const, situation: "ready" as const, recordsCount: null },
      { channel: "whatsapp" as const, situation: "ready" as const, recordsCount: 2 },
      { channel: "email" as const, situation: "no_data" as const, recordsCount: 2 },
    ];
    for (const c of cases) {
      expect(buildDealerSendMessage({ ...c, b2b: false }).text, JSON.stringify(c)).not.toContain("Ierakstu ir maz");
    }
  });

  it("client language: EN / RU / DE sentence", () => {
    expect(buildDealerSendMessage({ channel: "email", situation: "ready", b2b: false, recordsCount: 2, lang: "en" }).text).toContain(
      "There are only a few records",
    );
    expect(buildDealerSendMessage({ channel: "email", situation: "ready", b2b: false, recordsCount: 2, lang: "ru" }).text).toContain("Записей мало");
    expect(buildDealerSendMessage({ channel: "email", situation: "ready", b2b: false, recordsCount: 2, lang: "de" }).text).toContain(
      "Es gibt nur wenige Einträge",
    );
  });
});
