import { renderToStaticMarkup } from "react-dom/server";
import { createTranslator } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ retrieve: vi.fn(), jar: new Map<string, string>() }));

vi.mock("@/lib/stripe", () => ({ getStripe: () => ({ checkout: { sessions: { retrieve: h.retrieve } } }) }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (h.jar.has(k) ? { value: h.jar.get(k) } : undefined),
    set: (k: string, v: string) => void h.jar.set(k, v),
  }),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async ({ locale, namespace }: { locale: string; namespace: string }) => {
    const file = namespace.toLowerCase();
    const messages = (await import(`../messages/${locale}/${file}.json`)).default;
    return createTranslator({ locale, messages, namespace });
  },
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("@/components/Footer", () => ({ Footer: () => null }));
vi.mock("@/components/ThanksSessionUrlCleanup", () => ({ ThanksSessionUrlCleanup: () => null }));
vi.mock("@/components/GoogleAdsPurchaseConversion", () => ({ GoogleAdsPurchaseConversion: () => null }));
vi.mock("@/components/MetaPurchaseConversion", () => ({ MetaPurchaseConversion: () => null }));

import ThanksPage from "@/app/[locale]/paldies/page";
import { thanksOrderFromSession, thanksTurnaround } from "@/lib/thanks-order";
import { URGENT_PRICE_CENTS, urgentQuote, urgentStripeMetadata } from "@/lib/urgent-order";
import { getUrgentCopy } from "@/lib/urgent-order-copy";

// Izdomāti dati.
const VIN = "WBAZZZTEST1234567";
const SID = "cs_test_abcdefgh12345678";
const LOCALES = ["lv", "en", "ru", "de"] as const;
const T_24_72 = { lv: "24-72 h", en: "24-72 h", ru: "24-72 ч", de: "24-72 Std." } as const;
const DEALER = {
  lv: ["līdz 24 h", "Dīlera dati tavā e-pastā"],
  en: ["within 24 h", "Dealer data in your inbox"],
  ru: ["до 24 ч", "Данные дилера на вашей почте"],
  de: ["bis 24 h", "Händlerdaten in Ihrem Postfach"],
} as const;
const AUDIT = { lv: "Audits tavā e-pastā", en: "Audit in your inbox", ru: "Аудит на вашей почте", de: "Audit in Ihrem Postfach" } as const;

function paid(metadata: Record<string, string>, over: object = {}) {
  h.retrieve.mockResolvedValue({
    id: SID,
    payment_status: "paid",
    status: "complete",
    amount_total: 2499,
    created: Math.floor(Date.now() / 1000),
    metadata,
    ...over,
  });
}

async function page(locale: string, sp: Record<string, string> = { session_id: SID }): Promise<string> {
  const html = renderToStaticMarkup(await ThanksPage({ searchParams: Promise.resolve(sp), params: Promise.resolve({ locale }) }));
  return html.replace(/&#x27;/g, "'");
}

beforeEach(() => {
  h.retrieve.mockReset();
  h.jar.clear();
  vi.stubEnv("THANKS_SESSION_SECRET", "izdomats-testa-noslepums-0123");
});

describe("paldies lapa pēc pasūtītā produkta", () => {
  it.each(LOCALES)("%s: AUDITS - 24-72 h; dīlera dati - checkout solītais termiņš, nevis audits", async (lang) => {
    paid({ checkout_line: "premium", vin: VIN });
    const audits = await page(lang);
    expect(audits).toContain(`>${T_24_72[lang]}<`);
    expect(audits).toContain(AUDIT[lang]);

    paid({ checkout_line: "dealer", vin: VIN });
    const dealer = await page(lang);
    expect(dealer).toContain(`>${DEALER[lang][0]}<`);
    expect(dealer).toContain(DEALER[lang][1]);
    expect(dealer).not.toContain(T_24_72[lang]);
    expect(dealer).not.toContain(AUDIT[lang]);
    expect(DEALER[lang][0]).toBe(getUrgentCopy(lang).standardTurnaround.dealer);
  });

  it("nezināms produkts (operatora saite, vecā sesija) - kā līdz šim", async () => {
    for (const meta of [{}, { checkout_line: "audit", fulfillment: "client_link" }, { checkout_line: "business" }]) {
      paid(meta as Record<string, string>);
      const html = await page("lv");
      expect(html).toContain("24-72 h");
      expect(html).toContain("Audits tavā e-pastā");
    }
  });

  it("«Steidzami»: tas pats termiņš, ko rādīja checkout", async () => {
    const now = Date.now();
    for (const [line, product] of [["premium", "audits"], ["dealer", "dealer"]] as const) {
      const q = urgentQuote(product, now, { cutoff: "18:00" });
      paid({ checkout_line: line, vin: VIN, ...urgentStripeMetadata(q) }, { created: Math.floor(now / 1000) });
      const html = (await page("lv")).toLowerCase();
      expect(html).toContain(`>${getUrgentCopy("lv").head[product][q.phase].toLowerCase()}<`);
      expect(html).not.toContain("24-72 h");
    }
  });
});

describe("steidzamais termiņš laikā", () => {
  const order = (product: "audits" | "dealer", atIso: string) => {
    const at = Date.parse(atIso);
    const q = urgentQuote(product, at, { cutoff: "18:00" });
    return thanksOrderFromSession({
      created: at / 1000,
      custom_fields: [],
      metadata: { checkout_line: product === "audits" ? "premium" : "dealer", ...urgentStripeMetadata(q) },
    });
  };

  it("pasūtījuma dienā «šodien» / «rīt», nākamajās dienās - datums (relatīvs vārds būtu nepatiess)", () => {
    const early = order("audits", "2026-12-23T10:00:00Z");
    expect(early.urgent).toMatchObject({ phase: "early" });
    expect(thanksTurnaround(early, "lv", Date.parse("2026-12-23T12:00:00Z"))).toBe("šodien līdz 24:00");
    expect(thanksTurnaround(early, "lv", Date.parse("2026-12-24T07:00:00Z"))).toBe("23.12.2026 24:00");
    const late = order("audits", "2026-12-23T17:00:00Z");
    expect(thanksTurnaround(late, "lv", Date.parse("2026-12-23T17:01:00Z"))).toBe("rīt līdz 12:00");
    expect(thanksTurnaround(late, "lv", Date.parse("2026-12-24T07:00:00Z"))).toBe("24.12.2026 12:00");
    expect(thanksTurnaround(late, "de", Date.parse("2026-12-23T17:01:00Z"))).toBe("morgen bis 12:00");
  });

  it("dīlera «1-6 h laikā» no dienas nav atkarīgs", () => {
    const o = order("dealer", "2026-12-23T10:00:00Z");
    expect(thanksTurnaround(o, "lv", Date.parse("2026-12-24T07:00:00Z"))).toBe("1-6 h laikā");
    expect(URGENT_PRICE_CENTS.dealer).toBeGreaterThan(0);
  });
});

describe("VIN sesijas ID vietā - tikai pašam pircējam", () => {
  it("rāda VIN vai numurzīmi, sesijas ID klientam vairs nav", async () => {
    paid({ checkout_line: "premium", vin: VIN });
    const vin = await page("lv");
    expect(vin).toContain(`VIN: ${VIN}`);
    expect(vin).not.toContain(SID);
    paid({ checkout_line: "premium", vin: "AB1234" });
    expect(await page("lv")).toContain("Numurzīme: AB1234");
    paid({ checkout_line: "premium" });
    const none = await page("lv");
    expect(none).not.toMatch(/VIN:|Numurzīme:/);
    expect(none).not.toContain(SID);
  });

  it("VIN nāk tikai no Stripe sesijas: VIN adresē tiek ignorēts, nederīga vērtība netiek rādīta", async () => {
    paid({ checkout_line: "premium", vin: "<b>nav vin</b>" });
    const html = await page("lv", { session_id: SID, vin: VIN });
    expect(html).not.toContain(VIN);
    expect(html).not.toContain("nav vin");
  });

  it("neapmaksāta sesija, bez sesijas vai viltota sīkdatne - VIN neredz", async () => {
    h.retrieve.mockResolvedValue({ payment_status: "unpaid", status: "open", metadata: { checkout_line: "premium", vin: VIN } });
    expect(await page("lv")).not.toContain(VIN);

    h.jar.clear();
    paid({ checkout_line: "premium", vin: VIN });
    h.retrieve.mockClear();
    expect(await page("lv", {})).not.toContain(VIN);
    h.jar.set("provin_thanks_session", `${Buffer.from(JSON.stringify({ typ: "thanks", sid: SID, exp: Date.now() + 1e6 })).toString("base64url")}.${"0".repeat(64)}`);
    expect(await page("lv", {})).not.toContain(VIN);
    expect(h.retrieve).not.toHaveBeenCalled();
  });

  it("pats pircējs ar parakstīto sīkdatni (pēc pārlādes bez session_id) VIN redz", async () => {
    paid({ checkout_line: "premium", vin: VIN });
    await page("lv");
    expect(await page("lv", {})).toContain(VIN);
  });
});

describe("«Maksājumu šeit neredzam» un pogas", () => {
  it.each(LOCALES)("%s: saites uz e-pastu un WhatsApp; apmaksātā lapā to nav", async (lang) => {
    h.retrieve.mockResolvedValue({ payment_status: "unpaid", status: "open" });
    const html = await page(lang);
    expect(html).toContain('href="mailto:info@provin.lv"');
    expect(html).toContain('href="https://wa.me/37129502039"');
    expect(html).not.toContain("/api/invoice/download");
    paid({ checkout_line: "premium" });
    const ok = await page(lang);
    expect(ok).toContain("/api/invoice/download");
    expect(ok).not.toContain("mailto:");
  });

  it("poga «Lejupielādēt» (ne «Lejuplādēt»)", async () => {
    paid({ checkout_line: "premium" });
    const html = await page("lv");
    expect(html).toContain("Lejupielādēt rēķinu (PDF)");
    expect(html).not.toMatch(/lejuplād/i);
  });
});
