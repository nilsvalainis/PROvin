import { describe, expect, it } from "vitest";
import { formatMoneyEur } from "@/lib/format-money";
import { formatKmGrouped, milesToKmGrouped, milesToKmRounded } from "@/lib/miles-to-km";
import { formatRigaIsoShort } from "@/lib/riga-datetime";
import { formatOrderTimestampSec } from "@/lib/format-order-datetime";
import { formatPromoEur } from "@/lib/promo/black-friday";
import { formatIrissEurCents, formatIrissEurWhole } from "@/lib/iriss-price-format";
import { formatLtabCentsAsEur } from "@/lib/ltab-report-extract";
import { normalizeLossAmountEurDisplay } from "@/lib/loss-amount-format";

/** Jāsinhronizē ar `it.todo` skaitu blokā „zināmais parāds” zemāk. */
export const FORMAT_KNOWN_DEBT_COUNT = 14;

const LV_EUR_CENTS = /^\d{1,3}(?:[\s\u00a0]\d{3})*,\d{2}\s?€$/;
const LV_KM_GROUPED = /^\d{1,3}(?: \d{3})*$/;

describe("display-formatting audit: kopīgie formatētāji", () => {
  it("formatMoneyEur: komats un 2 decimālzīmes LV", () => {
    expect(formatMoneyEur(3999, "EUR")).toMatch(LV_EUR_CENTS);
    expect(formatMoneyEur(7999, "EUR")).toMatch(/79,99/);
    expect(formatMoneyEur(null, "EUR")).toBe("-");
  });

  it("formatKmGrouped / milesToKmGrouped: tūkstoši ar atstarpi, tikai km skaits", () => {
    expect(formatKmGrouped(128_748)).toBe("128 748");
    expect(formatKmGrouped(128_748)).toMatch(LV_KM_GROUPED);
    expect(milesToKmRounded(10)).toBe(Math.round(10 * 1.609344));
    expect(milesToKmGrouped(62_150)).toMatch(/^\d{1,3}(?: \d{3})*$/);
  });

  it("formatRigaIsoShort: DD.MM.GGGG HH:MM Europe/Riga", () => {
    const s = formatRigaIsoShort("2024-03-15T10:30:00.000Z");
    expect(s).toMatch(/^\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}$/);
    expect(s).toBe("15.03.2024 12:30");
  });

  it("formatPromoEur: LV komats, EN punkts un simbols priekšā", () => {
    expect(formatPromoEur(2499, "lv")).toBe("24,99 €");
    expect(formatPromoEur(2499, "en")).toBe("€24.99");
  });

  it("formatIrissEurCents / Whole: komats un €", () => {
    expect(formatIrissEurCents(39.99)).toBe("39,99 €");
    expect(formatIrissEurWhole(5500)).toMatch(/5[\s\u00a0]500 €/);
  });

  it("LTAB un zaudējumu summas: komata decimālis", () => {
    expect(formatLtabCentsAsEur(437_722)).toBe("4 377,22 €");
    expect(normalizeLossAmountEurDisplay("2 930.00 €")).toBe("2 930,00 €");
  });

  it("formatOrderTimestampSec: derīgs admin timestamps (nav '-')", () => {
    const s = formatOrderTimestampSec(1_700_000_000);
    expect(s).not.toBe("-");
    expect(s.length).toBeGreaterThan(8);
  });
});

describe("display-formatting audit: zināmais parāds", () => {
  it.todo("lēmums Claude/Nils: vai admin pasūtījumu laiks paliek dateStyle long vai pāriet uz DD.MM.GGGG HH:MM");
  it.todo("lēmums Claude/Nils: naudas atstarpe - nedalāmā (Intl) vai parasta atstarpe kā messages/");
  it.todo("lēmums Claude/Nils: vai admin CARFAX/JoJ drīkst rādīt oriģinālo mi iekavās");
  it.todo("lēmums Claude/Nils: EN cenu kārtība €24.99 vs LV 24,99 € - tikai messages vai arī dinamiskais UI");
  it.todo("vienots formatLvEurFromCents - aizstāt lib/b2b-wallet.ts un līdzīgos");
  it.todo("vienots formatLvKm - aizstāt toLocaleString lv-LV km kopējumus adminā");
  it.todo("Europe/Riga visiem admin toLocaleString datumiem bez timeZone");
  it.todo("ClientHydrationGate vai deterministisks naudas formatējums visā AdminOrdersTable");
  it.todo("lib/oneauto-catalog.ts formatOneautoCostEur → kopīgs formatētājs");
  it.todo("lib/carfax-us-report-parse.ts: lietotāja teksts bez atsevišķa mi");
  it.todo("lib/vin-scan/parse-joj.ts: līnija bez mi segmenta");
  it.todo("lib/quick-eval-cards.ts: priceFmt/kmFmt uz kopīgajiem helperiem");
  it.todo("lib/iriss-listings-ai-filter.ts: EUR → € kanons");
  it.todo("PDF slānis: salāgot ar šo auditu atsevišķā darbā (kods netika mainīts)");
});