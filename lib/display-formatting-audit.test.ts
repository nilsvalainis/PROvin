import { describe, expect, it } from "vitest";
import { formatMoneyCentsDisplay, formatMoneyEur } from "@/lib/format-money";
import { formatKmGrouped, milesToKmGrouped, milesToKmRounded } from "@/lib/miles-to-km";
import { formatRigaIsoShort } from "@/lib/riga-datetime";
import { formatOrderTimestampSec } from "@/lib/format-order-datetime";
import { formatPromoEur } from "@/lib/promo/black-friday";
import { formatIrissEurCents, formatIrissEurWhole } from "@/lib/iriss-price-format";
import { formatLtabCentsAsEur } from "@/lib/ltab-report-extract";
import { normalizeLossAmountEurDisplay } from "@/lib/loss-amount-format";
import { carfaxUsServiceWorks, milesToKmDigits, parseCarfaxUsReportText } from "@/lib/carfax-us-report-parse";
import { CARFAX_US_SUBARU_TEXT } from "@/lib/carfax-us-report-parse.fixtures";
import { readFileSync } from "node:fs";
import path from "node:path";

import {
  bidCarsOdometerKm,
  parseBidCarsLotHtml,
  vinScanParseFromBidCarsLot,
} from "@/lib/vin-scan/parse-bidcars";
import { parseJojSearchVinFull } from "@/lib/vin-scan/parse-joj";
import { EMPTY_JOJ_NAME_DICT } from "@/lib/vin-scan/joj-labels";

/** Jāsinhronizē ar `it.todo` skaitu blokā „zināmais parāds” zemāk. */
export const FORMAT_KNOWN_DEBT_COUNT = 7;

const LV_KM_GROUPED = /^\d{1,3}(?: \d{3})*$/;

describe("display-formatting audit: kopīgie formatētāji", () => {
  it("formatMoneyEur: komats un 2 decimālzīmes LV", () => {
    expect(formatMoneyEur(3999, "EUR")).toBe("39,99 €");
    expect(formatMoneyEur(7999, "EUR")).toBe("79,99 €");
    expect(formatMoneyCentsDisplay(450, "USD")).toBe("4,50 $");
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

  it("CARFAX ASV: lietotāja tekstā tikai km", () => {
    const parsed = parseCarfaxUsReportText(CARFAX_US_SUBARU_TEXT, { now: new Date("2026-12-02T12:00:00Z") });
    expect(parsed).not.toBeNull();
    const odoRow = parsed!.report.vehicle.find((v) => v.label === "Pēdējais odometrs");
    expect(odoRow?.value).toBe(`${formatKmGrouped(Number(milesToKmDigits("62150")))} km`);
    expect(odoRow?.value).not.toMatch(/\bmi\b/i);
    const works = carfaxUsServiceWorks(parsed!.records);
    expect(works.every((w) => !/\bmi\b/i.test(w.works))).toBe(true);
  });

  it("BidCars: vinScanParse detaļā un pārdošanas rindā tikai km", () => {
    const raw = bidCarsOdometerKm("31 000 mi");
    expect(raw).toBe("49 890 km");
    const vin = "WBA5R1C0XLFH42873";
    const html = readFileSync(
      path.join(__dirname, "vin-scan/__fixtures__/bidcars", `lot-${vin}.html`),
      "utf8",
    );
    const lot = parseBidCarsLotHtml(html, vin)!;
    const p = vinScanParseFromBidCarsLot(lot, "https://bid.cars/en/lot/0-27382814/x");
    expect(p.detail).not.toMatch(/\bmi\b/i);
    expect(p.detail).toMatch(/49 890 km/);
  });

  it("JoJ: odometra rindā nav jūdžu", () => {
    const VIN = "ZZ999ZZ999ZZ99999";
    const { parse } = parseJojSearchVinFull({
      status: 200,
      vin: VIN,
      dict: EMPTY_JOJ_NAME_DICT,
      json: {
        data: {
          vin: VIN,
          lots: [
            {
              lot: "00000001",
              domain: { name: "copart_com" },
              odometer: { km: 28218, mi: 17534, status: { name: "actual" } },
            },
          ],
        },
      },
    });
    expect(parse.detail).toMatch(/28\s?218 km/);
    expect(parse.detail).not.toMatch(/\bmi\b/i);
  });
});

describe("display-formatting audit: zināmais parāds", () => {
  it.todo("lēmums Claude/Nils: vai admin pasūtījumu laiks paliek dateStyle long vai pāriet uz DD.MM.GGGG HH:MM");
  it.todo("lēmums Claude/Nils: EN cenu kārtība €24.99 vs LV 24,99 € - tikai messages vai arī dinamiskais UI");
  it.todo("vienots formatLvEurFromCents - aizstāt lib/b2b-wallet.ts un līdzīgos");
  it.todo("vienots formatLvKm - aizstāt atlikušos toLocaleString km kopējumus adminā");
  it.todo("lib/quick-eval-cards.ts: priceFmt/kmFmt uz kopīgajiem helperiem");
  it.todo("lib/iriss-listings-ai-filter.ts: EUR → € kanons");
  it.todo("PDF slānis: salāgot ar šo auditu atsevišķā darbā (kods netika mainīts)");
});