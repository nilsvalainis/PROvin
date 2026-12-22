/** Dīlera aprīkojuma tulkojums PDF (22.12.2026): kešs pēc nosaukuma, AI tikai trūkstošajiem, kļūda = oriģināls. AI - mock. */
import { describe, expect, it, vi } from "vitest";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { dealerEquipmentNames, fetchEquipmentTranslations } from "@/lib/equipment-translate-client";
import { translateEquipmentNamesWithAi } from "@/lib/equipment-translate-ai";
import { equipmentNamesToTranslate, mergeEquipmentTranslations, parseEquipmentTranslationsDoc, resolveEquipmentTranslations } from "@/lib/equipment-translations";
import { emptyOutvinDealerReport } from "@/lib/outvin-dealer-types";
import { buildGroupedEquipmentPdfHtml } from "@/lib/pdf-equipment-groups";

const item = (description: string, code = "") => ({ code, description });
const doc = (...pairs: [string, string][]) => ({ v: 1 as const, items: pairs.map(([name, text]) => ({ name, text })) });

describe("kuri nosaukumi jātulko", () => {
  it("tikai redzamās opcijas mērķvalodā; bez «Without», dublikātiem un tikai kodiem", () => {
    const names = equipmentNamesToTranslate(
      [item("Seat heating front"), item("seat  heating front"), item("Without tow bar"), item("Sēdekļu apsilde aizmugurē"), item("LED"), item("Parking sensors rear")],
      "VW GOLF",
      "lv",
    );
    expect(names.sort()).toEqual(["Parking sensors rear", "Seat heating front"]);
  });

  it("no dīlera bloka ņem tās pašas rindas, ko PDF", () => {
    const b = createDefaultSourceBlocks().auto_records;
    const block = { ...b, outvinReport: { ...emptyOutvinDealerReport(), equipment: [item("Seat heating front", "4A3")] } } as unknown as typeof b;
    expect(dealerEquipmentNames(block, "VW GOLF", "lv")).toEqual(["Seat heating front"]);
    expect(dealerEquipmentNames(null, "", "lv")).toEqual([]);
  });
});

describe("kešs pēc nosaukuma", () => {
  it("viss kešā (arī cits reģistrs) - AI un atļauju pārbaudi nesauc", async () => {
    const translate = vi.fn();
    const canTranslate = vi.fn();
    const save = vi.fn();
    const r = await resolveEquipmentTranslations(["SEAT HEATING  front"], { load: async () => doc(["Seat heating front", "Priekšējo sēdekļu apsilde"]), translate, save, canTranslate });
    expect(r).toEqual({ translations: { "SEAT HEATING  front": "Priekšējo sēdekļu apsilde" }, generated: 0 });
    expect(translate).not.toHaveBeenCalled();
    expect(canTranslate).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it("AI saņem tikai trūkstošos, tie nonāk kešā", async () => {
    const translate = vi.fn(async () => new Map([["Tow bar", "Sakabes āķis"]]));
    const save = vi.fn(async () => true);
    const r = await resolveEquipmentTranslations(["Seat heating", "Tow bar"], { load: async () => doc(["Seat heating", "Sēdekļu apsilde"]), translate, save });
    expect(translate).toHaveBeenCalledWith(["Tow bar"]);
    expect(save).toHaveBeenCalledWith(new Map([["Tow bar", "Sakabes āķis"]]));
    expect(r.translations).toEqual({ "Seat heating": "Sēdekļu apsilde", "Tow bar": "Sakabes āķis" });
  });

  it("AI kļūda, aizliegts AI vai bojāts kešs - oriģināls, bez kļūdas", async () => {
    const load = async () => doc();
    const save = vi.fn(async () => true);
    expect((await resolveEquipmentTranslations(["Tow bar"], { load, save, translate: async () => { throw new Error("x"); } })).translations).toEqual({});
    const translate = vi.fn();
    expect((await resolveEquipmentTranslations(["Tow bar"], { load: async () => { throw new Error("x"); }, save, translate, canTranslate: async () => false })).translations).toEqual({});
    expect(translate).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(parseEquipmentTranslationsDoc({ items: [{ name: "A" }, null, { name: "B", text: "C" }] }).items).toEqual([{ name: "B", text: "C" }]);
  });

  it("apvienošana esošu tulkojumu nepārraksta", () => {
    const m = mergeEquipmentTranslations(doc(["Tow bar", "Sakabes āķis"]), new Map([["TOW BAR", "Āķis"], ["Sunroof", "Lūka"]]));
    expect(m.items).toEqual([{ name: "Tow bar", text: "Sakabes āķis" }, { name: "Sunroof", text: "Lūka" }]);
  });
});

describe("AI atbildes pārbaude (mock)", () => {
  const run = (items: unknown, names: string[], tiers: ("gemini-flash" | "flash")[] = ["gemini-flash"]) => {
    const generate = vi.fn(async () => JSON.stringify({ items }));
    return { generate, result: translateEquipmentNamesWithAi(names, "lv", generate, tiers) };
  };

  it("pazudis skaitlis vai izdomāts garš teksts - šis nosaukums paliek oriģinālā, pārējie tulkoti", async () => {
    const { result } = run(["Vieglmetāla diski 18\"", "Sakabes āķis", "x".repeat(200)], ['Alloy wheels 19"', "Tow bar", "Sunroof"]);
    expect([...(await result)]).toEqual([["Tow bar", "Sakabes āķis"]]);
  });

  it("nepareizs rindu skaits - otrs modelis; ja arī tas - tukšs", async () => {
    const { generate, result } = run(["viens"], ["Tow bar", "Sunroof"], ["gemini-flash", "flash"]);
    expect((await result).size).toBe(0);
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("bez AI atslēgas (nav modeļu) izsaukuma nav", async () => {
    const { generate, result } = run([], ["Tow bar"], []);
    expect((await result).size).toBe(0);
    expect(generate).not.toHaveBeenCalled();
  });
});

describe("PDF un pārlūka izsaukums", () => {
  it("PDF rāda tulkojumu, neiztulkotais paliek oriģinālā, kods un grupa nemainās", () => {
    const items = [item("Seat heating front", "4A3"), item("Tow bar", "1D4")];
    const plain = buildGroupedEquipmentPdfHtml(items, { makeModel: "VW GOLF" });
    const html = buildGroupedEquipmentPdfHtml(items, { makeModel: "VW GOLF", translations: { "Seat heating front": "Priekšējo sēdekļu apsilde" } });
    expect(html).toContain("Priekšējo sēdekļu apsilde");
    expect(html).toContain("Tow bar");
    expect(html).toBe(plain.replace("Seat heating front", "Priekšējo sēdekļu apsilde"));
  });

  it("servera kļūda vai tīkla kļūda -> null; tukšs saraksts - bez pieprasījuma", async () => {
    const input = { sessionId: "s", lang: "lv" as const, names: ["Tow bar"] };
    expect(await fetchEquipmentTranslations(input, (async () => new Response("x", { status: 502 })) as typeof fetch)).toBeNull();
    expect(await fetchEquipmentTranslations(input, (async () => { throw new Error("net"); }) as typeof fetch)).toBeNull();
    const f = vi.fn();
    expect(await fetchEquipmentTranslations({ ...input, names: [] }, f)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
});
