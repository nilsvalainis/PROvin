import { describe, expect, it } from "vitest";

import {
  applyRegistryForeignTranslations,
  collectRegistryForeignTexts,
  collectRegistryForeignTextsDeep,
  looksUntranslatedFaultText,
  mapStringsDeep,
} from "@/lib/registry-foreign-text";
import { translateRegistryForeignTextsForPdf } from "@/lib/registry-foreign-text-client";

/** Viltoti dati - nav īstu klientu. */
const DA = `Tehniskā apskate: Neizturēta · Testa stacija A/S · Trūkumi: Šasija vai rāmis (da: "Bagbro, tæret, for kraftig tæring - Væsentlig fejl")`;
const BARE = `Tehniskā apskate: Neizturēta · Trūkumi: da: "Lygter defekt, venstre side"`;
const FI = `Tehniskā apskate: Hylätty · Trūkumi: Jarrulevyt kuluneet, takavalo ei toimi`;
const LV_OK = `Tehniskā apskate: Neizturēta · Trūkumi: Asis un balstiekārta: atsperes detaļa ir bojāta, būtisks trūkums`;

describe("registry-foreign-text", () => {
  it("atrod dāņu oriģinālus iekavās, bez iekavām un nepārtulkotu somu asti", () => {
    expect(collectRegistryForeignTexts(DA)).toEqual(["Bagbro, tæret, for kraftig tæring - Væsentlig fejl"]);
    expect(collectRegistryForeignTexts(BARE)).toEqual(["Lygter defekt, venstre side"]);
    expect(collectRegistryForeignTexts(FI)).toEqual(["Jarrulevyt kuluneet, takavalo ei toimi"]);
    expect(collectRegistryForeignTexts(LV_OK)).toEqual([]);
    expect(looksUntranslatedFaultText("Asis un balstiekārta: bojāta")).toBe(false);
  });

  it("aizstāj ar tulkojumu un oriģinālu iekavās katrā valodā", () => {
    const m = { "Bagbro, tæret, for kraftig tæring - Væsentlig fejl": "Aizmugurējais tilts, korodējis, būtisks trūkums" };
    expect(applyRegistryForeignTranslations(DA, m, "lv")).toBe(
      `Tehniskā apskate: Neizturēta · Testa stacija A/S · Trūkumi: Šasija vai rāmis: Aizmugurējais tilts, korodējis, būtisks trūkums (oriģināls: Bagbro, tæret, for kraftig tæring - Væsentlig fejl)`,
    );
    expect(applyRegistryForeignTranslations(DA, { "Bagbro, tæret, for kraftig tæring - Væsentlig fejl": "Rear bridge, corroded" }, "en")).toContain(
      "(original: Bagbro",
    );
    expect(applyRegistryForeignTranslations(DA, m, "ru")).toContain("(оригинал:");
    expect(applyRegistryForeignTranslations(DA, m, "de")).toContain("(Original:");
    expect(applyRegistryForeignTranslations(BARE, { "Lygter defekt, venstre side": "Lukturis bojāts, kreisā puse" }, "lv")).toBe(
      `Tehniskā apskate: Neizturēta · Trūkumi: Lukturis bojāts, kreisā puse (oriģināls: Lygter defekt, venstre side)`,
    );
  });

  it("bez tulkojuma teksts paliek nemainīts", () => {
    expect(applyRegistryForeignTranslations(DA, {}, "lv")).toBe(DA);
  });

  it("dziļā savākšana un aizstāšana strādā uz koka", () => {
    const tree = { a: [{ event: DA }, { event: LV_OK }], b: { x: FI } };
    expect(collectRegistryForeignTextsDeep(tree).sort()).toEqual(
      ["Bagbro, tæret, for kraftig tæring - Væsentlig fejl", "Jarrulevyt kuluneet, takavalo ei toimi"].sort(),
    );
    const out = mapStringsDeep(tree, (s) => applyRegistryForeignTranslations(s, { "Jarrulevyt kuluneet, takavalo ei toimi": "Bremžu diski nodilusi" }, "lv"));
    expect(out.b.x).toContain("Bremžu diski nodilusi (oriģināls: Jarrulevyt");
    expect(out.a[1]).toBe(tree.a[1]);
  });

  it("klienta palīgs: izsauc API un pielieto tulkojumu; kļūdas gadījumā atstāj oriģinālu", async () => {
    const payload = { manualVendorBlocks: [{ title: "x", mileageRows: [], incidentRows: [], comments: DA }] } as never;
    const ok = (async () =>
      ({ ok: true, json: async () => ({ translations: { "Bagbro, tæret, for kraftig tæring - Væsentlig fejl": "Tilts korodējis" } }) }) as Response) as typeof fetch;
    const out = (await translateRegistryForeignTextsForPdf(payload, "s1", "lv", ok)) as { manualVendorBlocks: { comments: string }[] };
    expect(out.manualVendorBlocks[0]!.comments).toContain("Tilts korodējis (oriģināls: Bagbro");
    const bad = (async () => {
      throw new Error("net");
    }) as unknown as typeof fetch;
    expect(await translateRegistryForeignTextsForPdf(payload, "s1", "lv", bad)).toBe(payload);
  });
});

describe("igauņu reģistra teksti (Lexus, 03.12)", () => {
  it("vārdnīca tulko zināmos mnt.ee tekstus bez AI", () => {
    const ev = "Reģistrācija Eestis, Tellitud numbrimärk väljastatud";
    expect(collectRegistryForeignTexts(ev)).toEqual([]);
    expect(applyRegistryForeignTranslations(ev, {}, "lv")).toBe("Reģistrācija Igaunijā, Pasūtītā numurzīme izsniegta");
    expect(applyRegistryForeignTranslations("Tehniskā apskate (Korraline): Tehniski kārtībā, Transpordiamet", {}, "lv")).toBe(
      "Tehniskā apskate (periodiskā): Tehniski kārtībā, Transpordiamet",
    );
    expect(applyRegistryForeignTranslations("Registreerimiseelne nõuete kontroll", {}, "lv")).toBe("Pirmsreģistrācijas prasību pārbaude");
    expect(
      applyRegistryForeignTranslations("Registreerimistasu: Tasutakse registreerimisel/järgmisel omanikuvahetusel", {}, "lv"),
    ).toBe("Reģistrācijas nodeva: Tiks samaksāta reģistrējot / nākamās īpašnieka maiņas brīdī");
  });

  it("nezināmu igauņu gabalu nosūta AI un pielieto tulkojumu", () => {
    const t = "Tehniskā apskate: Sõiduki märkus puudub";
    expect(collectRegistryForeignTexts(t)).toEqual(["Sõiduki märkus puudub"]);
    expect(applyRegistryForeignTranslations(t, { "Sõiduki märkus puudub": "Transportlīdzekļa piezīmes nav" }, "lv")).toBe("Tehniskā apskate: Transportlīdzekļa piezīmes nav");
  });

  it("latviskais teksts netiek aiztikts", () => {
    const t = "Pēdējā tehniskā apskate: 16.12.2024 (tehniski kārtībā), derīga līdz 12.2028";
    expect(collectRegistryForeignTexts(t)).toEqual([]);
    expect(applyRegistryForeignTranslations(t, {}, "lv")).toBe(t);
  });
});
