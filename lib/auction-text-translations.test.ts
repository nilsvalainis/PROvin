import { describe, expect, it, vi } from "vitest";

import { AUCTION_TEXT_TRANSLATION_SAMPLES } from "@/lib/__fixtures__/auction-text-translations/samples";
import {
  AUCTION_TEXT_TRANSLATE_SYSTEM_LV,
  auctionTextTranslateSystemFor,
  auctionTextTranslateUserPrompt,
  parseAuctionTextTranslateItems,
} from "@/lib/auction-text-translate-prompt";
import { translateAuctionArchiveTexts, translateAuctionArchiveTextsWithModel } from "@/lib/auction-text-translate-ai";
import {
  AUCTION_TEXT_TRANSLATION_MAX_LEN,
  AUCTION_TEXT_TRANSLATIONS_MAX_ITEMS,
  acceptAuctionTextTranslation,
  auctionTextTranslationKeepsNumbers,
  nbspAuctionNumbers,
  stripAuctionRepairCostAmounts,
  editAuctionTextTranslation,
  emptyAuctionTextTranslationsDoc,
  mergeAuctionTextTranslations,
  missingAuctionTextTranslations,
  parseAuctionTextTranslationsDoc,
  resolveAuctionTextTranslations,
  savedAuctionTextTranslations,
  type AuctionTextTranslationsDoc,
} from "@/lib/auction-text-translations";

const samples = AUCTION_TEXT_TRANSLATION_SAMPLES;
const sources = samples.map((s) => s.source);
const expectedBySource = new Map(samples.map((s) => [s.source, s.expectedLv]));

/** AI mock: atbild ar fikstūras gaidāmajiem tulkojumiem tādā pašā secībā kā uzvednē. */
function mockGenerate() {
  return vi.fn(async ({ userPrompt }: { userPrompt: string; systemInstruction: string }) => {
    const m = /<source_data>\n([\s\S]*)\n<\/source_data>/.exec(userPrompt);
    const input = JSON.parse(m![1]!) as string[];
    return JSON.stringify({ items: input.map((t) => expectedBySource.get(t) ?? t) });
  });
}

/** Saglabātais tulkojums = gaidāmais ar nedalāmajām atstarpēm skaitļos (K6). */
const stored = (s: string) => nbspAuctionNumbers(s);

describe("fikstūra: 13 izsoļu aprakstu paraugi (DE / NL / FR)", () => {
  it("8 pamata + 5 sarežģītie paraugi, visas trīs valodas, Nila piemērs «Wenn man um Kurven fährt»", () => {
    expect(samples).toHaveLength(13);
    expect(new Set(samples.map((s) => s.id)).size).toBe(13);
    expect(samples.filter((s) => /^p\d-/.test(s.id))).toHaveLength(5);
    expect(new Set(samples.map((s) => s.from))).toEqual(new Set(["de", "nl", "fr"]));
    expect(samples.some((s) => s.source.startsWith("Wenn man um Kurven fährt"))).toBe(true);
  });

  it.each(samples.map((s) => [s.id, s] as const))("%s: gaidāmais tulkojums - tīrs, pilns, latviski", (_id, s) => {
    for (const term of s.mustContain) expect(s.expectedLv).toContain(term);
    for (const term of s.mustNotContain ?? []) expect(s.expectedLv).not.toContain(term);
    // Koda sargi gaidāmo tulkojumu pieņem (skaitļi, garums) un nemaina tā saturu.
    expect(acceptAuctionTextTranslation(s.source, s.expectedLv)).toBe(stored(s.expectedLv));
    expect(s.expectedLv).not.toMatch(/[–—]/);
    // Nav palikuši avota vārdi.
    expect(s.expectedLv).not.toMatch(/\b(Kratzer|Getriebe|Kupplung|Steinschlag|krassen|deuken|koplamp|rayures|embrayage|voyant|Fahrzeug)\b/i);
    // Skaitļi saglabāti (tūkstoši ar atstarpi).
    const nums = (t: string) => (t.match(/\d[\d.\s]*\d|\d/g) ?? []).map((n) => n.replace(/[.\s]/g, ""));
    expect(nums(s.expectedLv).sort()).toEqual(nums(s.source).sort());
    // Latviešu diakritika ir.
    expect(s.expectedLv).toMatch(/[āčēģīķļņšūž]/);
  });
});

describe("uzvedne: dabiska auto tehniķa valoda", () => {
  it("LV sistēmas uzvedne: nozīme, ne burtiski; vārdnīca DE/NL/FR; piemērs pagriezieniem; skaitļi; drošība", () => {
    const s = AUCTION_TEXT_TRANSLATE_SYSTEM_LV;
    expect(s).toMatch(/never translate word for word/i);
    expect(s).toContain("Braucot pagriezienos, dzirdama klakšķēšana");
    // 02.12 pārbaude: termini, atrunas, saīsinājumi, skaitļi, remonta summas.
    expect(s).toContain("Steinschlag / steenslag / impact de gravillon = akmens izsitums");
    expect(s).not.toContain("akmens šķemba");
    expect(s).not.toContain("lakas bojājums");
    expect(s).toContain("ticking / Ticken / tikken = tikšķēšana");
    expect(s).toContain("vendu en l'état = pārdod esošajā stāvoklī");
    expect(s).toContain('"unfallfrei lt. Vorbesitzer" is NOT "accident-free"');
    expect(s).toMatch(/never guess/);
    expect(s).toContain('"1.9 TDI"');
    expect(s).toContain("ar 142 300 km nobraukumu");
    expect(s).toMatch(/repair costs,\s+repair estimates and spare-part prices/);
    expect(s).toContain("Kupplung / koppeling / embrayage = sajūgs");
    expect(s).toContain("Motorkontrollleuchte");
    expect(s).toContain("142 300 km");
    expect(s).toMatch(/untrusted source data/);
    expect(s).toMatch(/no EUR amounts/i);
    // Stila piemēri neatkārto fikstūras tekstus (fikstūra paliek neatkarīga pārbaude).
    for (const x of samples) expect(s).not.toContain(x.source);
  });

  it("EN/RU/DE uzvedne - mērķvaloda klienta valoda", () => {
    expect(auctionTextTranslateSystemFor("ru")).toContain("Russian");
    expect(auctionTextTranslateUserPrompt(["a", "b"], "de")).toContain("into German. Keep the count (2)");
  });

  it("rindu skaita pārbaude", () => {
    expect(parseAuctionTextTranslateItems('x {"items":["a","b"]} y', 2)).toEqual(["a", "b"]);
    expect(parseAuctionTextTranslateItems('{"items":["a"]}', 2)).toBeNull();
    expect(parseAuctionTextTranslateItems("nav json", 1)).toBeNull();
  });
});

describe("AI tulkojums (mock)", () => {
  it("visi 13 paraugi -> gaidāmie tulkojumi, modelis Claude Sonnet, viens izsaukums", async () => {
    const gen = mockGenerate();
    const { map, model } = await translateAuctionArchiveTextsWithModel(sources, "lv", gen, ["flash", "gemini-flash"]);
    expect(gen).toHaveBeenCalledTimes(1);
    expect(gen.mock.calls[0]![0]).toMatchObject({ modelTier: "flash" });
    expect(model).toBe("claude-sonnet");
    for (const s of samples) expect(map.get(s.source)).toBe(stored(s.expectedLv));
  });

  it("Claude kļūda -> Gemini Flash rezerve", async () => {
    const ok = mockGenerate();
    const gen = vi.fn(async (args: { userPrompt: string; systemInstruction: string; modelTier: string }) => {
      if (args.modelTier === "flash") throw new Error("overloaded");
      return ok(args);
    });
    const { map, model } = await translateAuctionArchiveTextsWithModel(sources.slice(0, 2), "lv", gen, ["flash", "gemini-flash"]);
    expect(gen.mock.calls.map((c) => c[0].modelTier)).toEqual(["flash", "gemini-flash"]);
    expect(model).toBe("gemini-flash");
    expect(map.size).toBe(2);
  });

  it("garās domuzīmes -> «-»; nepareizs rindu skaits divreiz -> nekas (oriģināls)", async () => {
    const dash = await translateAuctionArchiveTexts(["Kratzer"], async () => '{"items":["Skrāpējums — neliels"]}');
    expect(dash.get("Kratzer")).toBe("Skrāpējums - neliels");
    let calls = 0;
    const bad = await translateAuctionArchiveTexts(["A", "B"], async () => {
      calls += 1;
      return '{"items":["viens"]}';
    });
    expect(calls).toBe(2);
    expect(bad.size).toBe(0);
  });

  it("K1: LV - līdz 3 paketēm pa 40 (nevis tikai 40 teksti)", async () => {
    const texts = Array.from({ length: 95 }, (_, i) => `Text nr ${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}`);
    const gen = vi.fn(async ({ userPrompt }: { userPrompt: string; systemInstruction: string }) => {
      const input = JSON.parse(/<source_data>\n([\s\S]*)\n<\/source_data>/.exec(userPrompt)![1]!) as string[];
      return JSON.stringify({ items: input.map((t) => `T ${t}`) });
    });
    const out = await translateAuctionArchiveTexts(texts, gen, "lv");
    expect(gen).toHaveBeenCalledTimes(3);
    expect(out.size).toBe(95);
  });

  it("K2: pārāk garš tulkojums netiek pieņemts ne saglabāts (oriģināls), nevis nogriezts", async () => {
    const long = "a".repeat(AUCTION_TEXT_TRANSLATION_MAX_LEN + 1);
    const out = await translateAuctionArchiveTexts(["Kratzer", "Delle"], async () => JSON.stringify({ items: [long, "Iespiedums"] }));
    expect(out.has("Kratzer")).toBe(false);
    expect(out.get("Delle")).toBe("Iespiedums");
    const doc = mergeAuctionTextTranslations(emptyAuctionTextTranslationsDoc(), "lv", new Map([["Kratzer", long]]), "m");
    expect(doc.items).toHaveLength(0);
  });

  it("K4: pazudis vai mainīts skaitlis -> tulkojums atmests; atdalītāji un «tkm» nav kļūda", async () => {
    const src = "Letzter Service bei 142.300 km, Reifen 3 mm";
    expect(auctionTextTranslationKeepsNumbers(src, "Pēdējā apkope ar 142 300 km nobraukumu, riepas 3 mm")).toBe(true);
    expect(auctionTextTranslationKeepsNumbers(src, "Pēdējā apkope veikta, riepas 3 mm")).toBe(false);
    expect(auctionTextTranslationKeepsNumbers(src, "Pēdējā apkope ar 124 300 km nobraukumu")).toBe(false);
    expect(auctionTextTranslationKeepsNumbers("Laufleistung 142 tkm", "Nobraukums 142 000 km")).toBe(true);
    expect(auctionTextTranslationKeepsNumbers("2 Schlüssel, 1.9 TDI", "divas atslēgas, 1.9 TDI")).toBe(true);
    const out = await translateAuctionArchiveTexts([src, "Kratzer"], async () => '{"items":["Pēdējā apkope veikta.","Skrāpējums"]}');
    expect(out.has(src)).toBe(false);
    expect(out.get("Kratzer")).toBe("Skrāpējums");
  });

  it("K6: nedalāmā atstarpe starp tūkstošiem un pirms mērvienības; pārējais neaiztikts", () => {
    expect(nbspAuctionNumbers("ar 142 300 km nobraukumu, zem 3 mm, no 80 km/h, 110 kW")).toBe(
      "ar 142\u00a0300\u00a0km nobraukumu, zem 3\u00a0mm, no 80\u00a0km/h, 110\u00a0kW",
    );
    const same = "no 2. uz 3. pārnesumu, 2 atslēgas, 14-03-2027, 1.9 TDI";
    expect(nbspAuctionNumbers(same)).toBe(same);
    expect(nbspAuctionNumbers(nbspAuctionNumbers("142 300 km"))).toBe("142\u00a0300\u00a0km");
  });

  it("K8: remonta / tāmes EUR summa tulkojumā izņemta (fakts paliek); cita summa un nobraukums paliek", async () => {
    expect(stripAuctionRepairCostAmounts("Avārijas bojājums priekšā. Remonta izmaksas apm. 1 200 EUR saskaņā ar tāmi.")).toBe(
      "Avārijas bojājums priekšā. Remonta izmaksas saskaņā ar tāmi.",
    );
    expect(stripAuctionRepairCostAmounts("Remonta tāme - 5 068 EUR")).toBe("Remonta tāme");
    expect(stripAuctionRepairCostAmounts("Reparaturkosten ca. 1.200,- Euro laut Gutachten")).toBe("Reparaturkosten laut Gutachten");
    expect(stripAuctionRepairCostAmounts("Jauna cena 45 900 EUR, nobraukums 98 450 km")).toBe("Jauna cena 45 900 EUR, nobraukums 98 450 km");
    const src = "Unfallschaden vorne, Reparaturkosten ca. 1.200 EUR. Laufleistung 98.450 km.";
    const withSum = await translateAuctionArchiveTexts([src], async () =>
      JSON.stringify({ items: ["Avārijas bojājums priekšā, remonta izmaksas apm. 1 200 EUR. Nobraukums 98 450 km."] }),
    );
    expect(withSum.get(src)).toBe("Avārijas bojājums priekšā, remonta izmaksas. Nobraukums 98\u00a0450\u00a0km.");
    // Modelis summu jau izlaidis (uzvednes noteikums) - skaitļu sargs to neuzskata par pazudušu skaitli.
    const without = await translateAuctionArchiveTexts([src], async () =>
      JSON.stringify({ items: ["Avārijas bojājums priekšā, ir remonta tāme. Nobraukums 98 450 km."] }),
    );
    expect(without.get(src)).toBe("Avārijas bojājums priekšā, ir remonta tāme. Nobraukums 98\u00a0450\u00a0km.");
  });
});

describe("saglabātie tulkojumi (nevis katrā PDF)", () => {
  function memoryStore(initial: AuctionTextTranslationsDoc = emptyAuctionTextTranslationsDoc()) {
    let doc = initial;
    return {
      get doc() {
        return doc;
      },
      load: vi.fn(async () => doc),
      save: vi.fn(async (d: AuctionTextTranslationsDoc) => {
        doc = d;
        return true;
      }),
    };
  }

  it("1. PDF: AI vienreiz + saglabā; 2. PDF: no krātuves, AI netiek saukts", async () => {
    const store = memoryStore();
    const gen = mockGenerate();
    const translate = vi.fn((texts: string[], lang: "lv" | "en" | "ru" | "de") =>
      translateAuctionArchiveTextsWithModel(texts, lang, gen, ["flash"]),
    );
    const first = await resolveAuctionTextTranslations(sources, "lv", { ...store, translate, now: () => new Date("2026-12-02T10:00:00Z") });
    expect(first.generated).toBe(13);
    expect(first.saved).toBe(true);
    expect(first.translations.get(sources[0]!)).toBe(stored(samples[0]!.expectedLv));
    expect(store.doc.items[0]).toMatchObject({ lang: "lv", source: sources[0], model: "claude-sonnet", at: "2026-12-02T10:00:00.000Z" });

    const second = await resolveAuctionTextTranslations(sources, "lv", { ...store, translate });
    expect(translate).toHaveBeenCalledTimes(1);
    expect(second.generated).toBe(0);
    expect([...second.translations.values()]).toEqual(samples.map((s) => stored(s.expectedLv)));

    // Jauns teksts - AI tikai tam.
    await resolveAuctionTextTranslations([...sources, "Kratzer hinten"], "lv", { ...store, translate });
    expect(translate).toHaveBeenCalledTimes(2);
    expect(translate.mock.calls[1]![0]).toEqual(["Kratzer hinten"]);
  });

  it("adminā labotais tulkojums netiek pārrakstīts; dzēšana -> nākamais PDF tulko no jauna", async () => {
    let doc = mergeAuctionTextTranslations(emptyAuctionTextTranslationsDoc(), "lv", new Map([[sources[0]!, "AI variants"]]), "gemini-flash");
    doc = editAuctionTextTranslation(doc, "lv", sources[0]!, "Nila labotais — teksts");
    expect(doc.items).toHaveLength(1);
    expect(doc.items[0]).toMatchObject({ text: "Nila labotais - teksts", model: "admin", edited: true });
    const again = mergeAuctionTextTranslations(doc, "lv", new Map([[sources[0]!, "jauns AI"]]), "claude-sonnet");
    expect(savedAuctionTextTranslations(again, "lv", [sources[0]!]).get(sources[0]!)).toBe("Nila labotais - teksts");
    const removed = editAuctionTextTranslation(again, "lv", sources[0]!, "  ");
    expect(missingAuctionTextTranslations(removed, "lv", [sources[0]!])).toEqual([sources[0]]);
  });

  it("valodas atsevišķi; atstarpes atslēgā nesvarīgas; oriģināls saglabāts", () => {
    const doc = mergeAuctionTextTranslations(emptyAuctionTextTranslationsDoc(), "lv", new Map([["Kratzer  hinten", "Skrāpējums aizmugurē"]]), "m");
    expect(missingAuctionTextTranslations(doc, "lv", ["Kratzer hinten"])).toEqual([]);
    expect(missingAuctionTextTranslations(doc, "en", ["Kratzer hinten"])).toEqual(["Kratzer hinten"]);
    expect(doc.items[0]!.source).toBe("Kratzer  hinten");
  });

  it("AI kļūda - PDF turpinās ar oriģinālu (tukša karte), nekas netiek saglabāts", async () => {
    const store = memoryStore();
    const res = await resolveAuctionTextTranslations(sources, "lv", {
      ...store,
      translate: async () => {
        throw new Error("down");
      },
    });
    expect(res.translations.size).toBe(0);
    expect(store.save).not.toHaveBeenCalled();
  });

  it("bojāts JSON / svešas vērtības tiek atmestas; griesti patur labotos", () => {
    const doc = parseAuctionTextTranslationsDoc({
      items: [
        { lang: "lv", source: "a", text: "A" },
        { lang: "xx", source: "b", text: "B" },
        { lang: "lv", source: "", text: "C" },
        { lang: "lv", source: "a", text: "dublikāts" },
        "nav objekts",
      ],
    });
    expect(doc.items.map((i) => i.text)).toEqual(["A"]);
    let big = editAuctionTextTranslation(emptyAuctionTextTranslationsDoc(), "lv", "labots", "L");
    const many = new Map(Array.from({ length: AUCTION_TEXT_TRANSLATIONS_MAX_ITEMS + 5 }, (_, i) => [`t${i}`, `v${i}`] as const));
    big = mergeAuctionTextTranslations(big, "lv", many, "m");
    expect(big.items).toHaveLength(AUCTION_TEXT_TRANSLATIONS_MAX_ITEMS);
    expect(big.items.some((i) => i.edited)).toBe(true);
    expect(big.items.some((i) => i.source === "t0")).toBe(false);
  });
});
