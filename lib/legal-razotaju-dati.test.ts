/** Noteikumu 8.4. (klienti) un 7.4. (partneri): ražotāju / piegādātāju datu ierobežojums visās 4 valodās. */
import { describe, expect, it } from "vitest";
import de from "@/messages/de/legal.json";
import en from "@/messages/en/legal.json";
import lv from "@/messages/lv/legal.json";
import ru from "@/messages/ru/legal.json";

type Section = { title: string; body?: string };
const para = (sections: readonly Section[], no: string) =>
  sections.flatMap((s) => (s.body ?? "").split("\n\n")).filter((p) => p.startsWith(`${no}. `));

const LOCALES = {
  lv: { d: lv, must: [/izvilkt/, /trešajām personām/, /datubāzes/, /mākslīgā intelekta/, /Krievijas Federācijā vai Baltkrievijā/] },
  en: { d: en, must: [/extract/, /third parties/, /database/, /artificial intelligence/, /Russian Federation or Belarus/] },
  ru: { d: ru, must: [/извлекать/, /третьим лицам/, /баз[ыу] данных/, /искусственного интеллекта/, /Российской Федерации или Беларуси/] },
  de: { d: de, must: [/extrahier/, /Dritte/, /Datenbank/, /künstlicher Intelligenz/, /Russischen Föderation oder in Belarus/] },
} as const;

describe.each(Object.entries(LOCALES))("noteikumi %s", (_l, { d, must }) => {
  it("klientu 8.4. punkts ir 8. sadaļas beigās", () => {
    const section = (d.Legal.termsSections as Section[]).find((s) => s.title.startsWith("8."))!;
    const last = section.body!.split("\n\n").at(-1)!;
    expect(last).toMatch(/^8\.4\. /);
    for (const re of must) expect(last).toMatch(re);
  });

  it("partneru 7.4. punkts papildina 7.2. un neatceļ 7.1. atļauto nodošanu savam klientam", () => {
    const [p, ...rest] = para(d.Legal.partnerTermsSections as Section[], "7.4");
    expect(rest).toEqual([]);
    for (const re of must.filter((r) => !/datub|database|баз|Datenbank/.test(r.source))) expect(p).toMatch(re);
    expect(p).toContain("7.1");
  });
});

it("LV 8.4. ir tieši apstiprinātais teksts", () => {
  expect(para(lv.Legal.termsSections as Section[], "8.4")).toEqual([
    "8.4. Atskaitē iekļautos ražotāju un datu piegādātāju datus (piemēram, servisa vēsturi, apkopju grafikus, aprīkojumu) aizliegts izvilkt un izmantot atsevišķi no Atskaites, nodot trešajām personām, izmantot datubāzes veidošanai vai mākslīgā intelekta modeļu apmācībai, kā arī sniegt vai darīt pieejamus Krievijas Federācijā vai Baltkrievijā.",
  ]);
});
