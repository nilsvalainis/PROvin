import { describe, expect, it } from "vitest";
import { cleanCarinfoEventText, formatCarinfoNumbers, splitCarinfoWrappedEvent } from "@/lib/vin-sources/carinfo-event-text";
import { translateStoredCarinfoEvent } from "@/lib/vin-sources/carinfo-parse";

describe("car.info klienta teksti (04.12)", () => {
  it("skaitļi un cenas latviešu formātā", () => {
    expect(cleanCarinfoEventText("Tirgotāja sludinājums, 76,750 EUR / 181,820 km")).toBe("Tirgotāja sludinājums, 76 750 € / 181 820 km");
    expect(formatCarinfoNumbers("Privāts sludinājums, 103,000 SEK / 300,000 - 349,990 km, noņemts 21.06.2021")).toBe(
      "Privāts sludinājums, 103 000 SEK / 300 000 - 349 990 km, noņemts 21.06.2021",
    );
    expect(formatCarinfoNumbers("Lietots 1,5 l")).toBe("Lietots 1,5 l");
  });

  it("lietošanas veids, remonts un apskates defekti latviski (tā pati vārdnīca kā CARFAX)", () => {
    expect(translateStoredCarinfoEvent("Vehicle repaired")).toBe("Veikts remonts");
    expect(translateStoredCarinfoEvent("Used as a personal vehicle")).toBe("Lietots kā personīgais auto");
    expect(translateStoredCarinfoEvent("Low beam incorrectly adjusted")).toBe("Apskates piezīme: tuvās gaismas nepareizi noregulētas");
    expect(translateStoredCarinfoEvent("Tire pressure not at correct value")).toBe("Apskates piezīme: riepu spiediens neatbilst normai");
    expect(translateStoredCarinfoEvent("Dealer advertisement")).toBe("Tirgotāja sludinājums");
  });

  it("nezināma frāze: vispārīgs virsraksts, īss oriģināls iekavās, bez avota nosaukuma", () => {
    expect(translateStoredCarinfoEvent("Something new happened")).toBe("Ieraksts reģistrā (Something new happened)");
    const long = "A very long unknown registry sentence that goes on and on and on past sixty characters total";
    expect(cleanCarinfoEventText(`Reģistra ieraksts (car.info: "${long}")`)).toBe("Ieraksts reģistrā");
    expect(cleanCarinfoEventText('Reģistra ieraksts (car.info: "Show classified")')).not.toMatch(/car\.info/);
    expect(splitCarinfoWrappedEvent('Reģistra ieraksts (car.info: "Foo bar")')).toEqual({ title: "Ieraksts reģistrā", body: "(Foo bar)" });
  });
});
