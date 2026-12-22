import { describe, expect, it } from "vitest";
import type { IrissListingVehicle } from "@/lib/iriss-listings-types";
import {
  computeMarketFacts,
  enforceMarketNumbers,
  findMarketNumberMismatches,
  marketFactsPromptBlock,
  marketFactsToTirgusFields,
  marketTextWarnings,
} from "@/lib/market-facts";

const NOW = new Date("2026-12-22T10:00:00Z");
const row = (date: string, price: number, delta = 0) => ({ date, price, mileage: null, year: null, delta });
const tirgus = (over = {}) => ({ listedForSale: "", listingCreated: "", priceDrop: "", priceHistory: [], ...over });
const ad = (price: number, over: Partial<IrissListingVehicle> = {}) =>
  ({ platform: "mobilede", title: "Volkswagen Golf 1.5", manufacturer: "Volkswagen", year: "2019", firstRegistration: "", mileageKm: 90_000, priceBuyNow: price, priceCurrent: null, ...over }) as IrissListingVehicle;

const HISTORY = tirgus({ priceHistory: [row("12.12.2026", 13_500, -500), row("01.12.2026", 14_000, -1_000), row("22.11.2026", 15_000)] });

describe("tirgus skaitļi kodā (22.12)", () => {
  it("dienas no agrākā datuma, cenas izmaiņa = jaunākā mīnus pirmā", () => {
    const f = computeMarketFacts({ tirgus: HISTORY, now: NOW });
    expect(f).toMatchObject({ firstSeen: "22.11.2026", daysListed: 30, firstPriceEur: 15_000, currentPriceEur: 13_500, priceChangeEur: -1_500, priceChangePct: -10 });
    expect(marketFactsToTirgusFields(f)).toEqual({ listedForSale: "30", listingCreated: "22.11.2026", priceDrop: "-1 500 €" });
  });

  it("sludinājuma šodienas cena ir jaunāka par vēstures pēdējo punktu", () => {
    const f = computeMarketFacts({
      tirgus: HISTORY,
      snapshot: { ok: true, daysListed: 3, postedDateRaw: "19.12.2026", currentPriceEur: "12 900 €", priceChanges: [] },
      now: NOW,
    });
    expect(f.daysListed).toBe(30);
    expect(f.priceChangeEur).toBe(-2_100);
  });

  it("nav datu - lauki tukši (operatora vērtības paliek), AI pateikts nerakstīt", () => {
    const f = computeMarketFacts({ tirgus: tirgus(), now: NOW });
    expect(marketFactsToTirgusFields(f)).toEqual({ listedForSale: "", listingCreated: "", priceDrop: "" });
    expect(marketFactsPromptBlock(f)).toMatch(/Dienas pārdošanā: nav zināms - neraksti/);
    expect(marketFactsPromptBlock(f)).toMatch(/NERAKSTI/);
  });

  it("viena cena nav izmaiņa", () => {
    expect(computeMarketFacts({ tirgus: tirgus({ priceHistory: [row("22.11.2026", 15_000)] }), now: NOW }).priceChangeEur).toBeNull();
  });

  it("novirze no mediānas: tikai tas pats modelis, gads ±1, līdzīgs nobraukums, ne izsoles", () => {
    const base = { tirgus: HISTORY, makeModel: "VW GOLF", year: "10.05.2019", mileageKm: 95_000, now: NOW };
    const noise = [ad(5_000, { platform: "autobid" }), ad(5_000, { title: "Volkswagen Polo" }), ad(5_000, { year: "2012" }), ad(5_000, { mileageKm: 250_000 }), ad(5_000, { change: "gone" })];
    expect(computeMarketFacts({ ...base, comps: [ad(14_000), ad(15_000), ad(16_000), ...noise] }).comparison).toEqual({
      count: 3,
      medianEur: 15_000,
      deviationEur: -1_500,
      deviationPct: -10,
    });
    expect(computeMarketFacts({ ...base, comps: [ad(14_000), ad(15_000), ...noise] }).comparison).toBeNull();
  });

  it("«MERCEDES BENZ E 220»: «benz» nav modelis - visas markas mediānu nerēķina", () => {
    const comps = [1, 2, 3].map((n) => ad(n * 10_000, { title: "Mercedes Benz A 180", manufacturer: "Mercedes-Benz" }));
    expect(computeMarketFacts({ tirgus: HISTORY, makeModel: "MERCEDES BENZ E", year: "2019", mileageKm: 90_000, comps, now: NOW }).comparison).toBeNull();
  });
});

describe("tirgus teksts pret kodu", () => {
  const f = computeMarketFacts({ tirgus: HISTORY, now: NOW });

  it("kods izlabo tikai «pārdošanā N dienas»; cenas izmaiņu tikai brīdina", () => {
    const bad = "Auto ir pārdošanā 45 dienas. Cena samazināta par 2 000 €.";
    expect(findMarketNumberMismatches(bad, f).map((m) => [m.kind, m.found, m.expected])).toEqual([["days", 45, 30], ["price_change", 2_000, 1_500]]);
    expect(enforceMarketNumbers(bad, f)).toBe("Auto ir pārdošanā 30 dienas. Cena samazināta par 2 000 €.");
    expect(enforceMarketNumbers("Jau 45 dienas pārdošanā.", f)).toBe("Jau 30 dienas pārdošanā.");
    expect(marketTextWarnings(bad, f)).toHaveLength(2);
  });

  it("pareizus tekstus nemaina un par tiem nebrīdina (pārskats 22.12)", () => {
    for (const t of [
      "Auto ir pārdošanā 30 dienas, cena samazināta par 1 500 €.",
      "Cenas kritums 1 000 € novembrī un 500 € decembrī.",
      "Sludinājums atjaunots pirms 5 dienām.",
      "Sludinājumā norādīta 14 dienu garantija.",
      "Tirgū līdzīgi auto vidēji tiek pārdoti 45 dienās.",
      "Līdzīgi auto ir pārdošanā 45 dienas.",
      "Cena ietver PVN 21 % un ir tirgus līmenī.",
      "Finansējuma procenti 5 % ir zem tirgus vidējā.",
      "Cena samazināta par 10 % no sākotnējās, tirgus vidējā līmenī.",
      "Cena samazināta līdz 13 500 €.",
    ]) {
      expect(enforceMarketNumbers(t, f), t).toBe(t);
      expect(marketTextWarnings(t, f), t).toEqual([]);
    }
  });

  it("cena nokrita un atgriezās - solis ir pareizs, nekāds «0 €»", () => {
    const g = computeMarketFacts({ tirgus: tirgus({ priceHistory: [row("12.12.2026", 15_000), row("01.12.2026", 14_000), row("22.11.2026", 15_000)] }), now: NOW });
    expect(g.priceChangeEur).toBe(0);
    const t = "Cena samazināta par 1 000 €, vēlāk atjaunota.";
    expect(enforceMarketNumbers(t, g)).toBe(t);
    expect(marketTextWarnings(t, g)).toEqual([]);
  });

  it("ar roku rakstītu teikumu nemaina; tirgus lauka vērtība ir derīga", () => {
    const manual = "Auto ir pārdošanā 45 dienas.";
    expect(enforceMarketNumbers(`${manual} Jauns teksts.`, f, manual)).toBe(`${manual} Jauns teksts.`);
    expect(findMarketNumberMismatches(manual, f, { ...HISTORY, listedForSale: "45" })).toEqual([]);
  });
});
