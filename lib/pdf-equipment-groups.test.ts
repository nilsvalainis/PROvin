import { describe, expect, it } from "vitest";
import {
  buildEquipmentLayout,
  EQUIPMENT_OTHER_MAX,
  isNegativeEquipmentText,
  buildGroupedEquipmentPdfHtml,
  classifyEquipmentItem,
  EQUIPMENT_HIGHLIGHTS_MAX,
  equipmentBrandOf,
  normalizeEquipmentCode,
} from "@/lib/pdf-equipment-groups";

const BMW: [string, string][] = [
  ["S337A", "M Sport package"],
  ["S402A", "Panorama glass roof"],
  ["S552A", "Adaptive LED headlights"],
  ["S5DFA", "Active Cruise Control with Stop&Go function"],
  ["S610A", "Head-Up Display"],
  ["S688A", "Harman Kardon surround sound system"],
  ["S3ACA", "Trailer tow hitch"],
  ["S3AGA", "Reversing camera"],
  ["S494A", "Seat heating driver/passenger"],
  ["S6U3A", "BMW Live Cockpit Professional"],
  ["S205A", "Automatic transmission Steptronic"],
  ["S8KAA", "Oil service interval 24 months / 30.000 km"],
  ["S9QXA", "Market launch identifier"],
];

describe("dīlera aprīkojums (03.12, variants B)", () => {
  it("BMW S-kodus normalizē un atpazīst zīmolu", () => {
    expect(normalizeEquipmentCode("S0337A", "bmw")).toBe("337");
    expect(normalizeEquipmentCode("S5DFA", "bmw")).toBe("5DF");
    expect(equipmentBrandOf("BMW 530D XDRIVE")).toBe("bmw");
    expect(equipmentBrandOf("MERCEDES BENZ VITO")).toBe("mercedes");
    expect(equipmentBrandOf("ŠKODA OCTAVIA")).toBe("vw");
  });

  it("svarīgākās opcijas augšā (ne vairāk par 6), tehniskie kodi - «Citi kodi»", () => {
    const l = buildEquipmentLayout(BMW.map(([code, description]) => ({ code, description })), "BMW 530D");
    expect(l.total).toBe(BMW.length);
    expect(l.highlights.length).toBe(EQUIPMENT_HIGHLIGHTS_MAX);
    expect(l.highlights.map((h) => h.code)).toEqual(["S337A", "S402A", "S552A", "S5DFA", "S610A", "S688A"]);
    expect(l.other.map((o) => o.code)).toEqual(["S8KAA", "S9QXA"]);
    const byGroup = Object.fromEntries(l.groups.map((g) => [g.id, g.items.map((i) => i.code)]));
    expect(byGroup.safety).toContain("S3AGA");
    expect(byGroup.comfort).toContain("S494A");
    expect(byGroup.media).toContain("S6U3A");
    expect(byGroup.drive).toEqual(expect.arrayContaining(["S205A", "S3ACA"]));
  });

  it("nezināms zīmols - grupē pēc apraksta (arī LV / DE)", () => {
    expect(classifyEquipmentItem({ code: "", description: "Panorāmas stikla jumts" }, "other").feature).toBe("roof");
    expect(classifyEquipmentItem({ code: "X1", description: "Sitzheizung vorne" }, "other").group).toBe("comfort");
    expect(classifyEquipmentItem({ code: "X2", description: "Blind spot assist" }, "other").group).toBe("safety");
    expect(classifyEquipmentItem({ code: "X3", description: "Vehicle class differentiation 5XD" }, "other").group).toBe("other");
  });

  it("HTML: kods pelēkā tekstā, grupu virsraksti, bez krāsaina koda teksta", () => {
    const html = buildGroupedEquipmentPdfHtml(BMW.map(([code, description]) => ({ code, description })), { makeModel: "BMW 530D" });
    expect(html).toContain('data-eq-layout="grouped"');
    expect(html).toContain("Svarīgākais aprīkojums");
    expect(html).toContain("Drošība un asistenti");
    expect(html).toContain('<span class="pdf-eqx-code">S337A</span>');
    expect(html).toContain("Citi kodi");
    // 03.12: galvenē tikai reālais aprīkojums (bez 2 tehniskajiem kodiem).
    expect(html).toContain("11 opcijas");
    expect(html).toContain("2 tehniski ražošanas kodi");
  });

  it("maz opciju - vienkāršas pilītes; EN valodā grupu teksti angliski", () => {
    const flat = buildGroupedEquipmentPdfHtml([{ code: "S403A", description: "Panorāmas stikla jumts" }]);
    expect(flat).toContain('data-eq-layout="flat"');
    expect(flat).not.toContain("Svarīgākais");
    const en = buildGroupedEquipmentPdfHtml(BMW.map(([code, description]) => ({ code, description })), { makeModel: "BMW", lang: "en" });
    expect(en).toContain("Key equipment");
    expect(en).toContain("Other codes");
    expect(en).not.toContain("Drošība");
  });
});

/** Viltoti VW grupas PR kodi (Touran tipa sastāvs) - 03.12 «te kaut kas nav labi». */
const VW: [string, string][] = [
  ["1D0", "Without trailer hitch"],
  ["7Q0", "Without navigation device"],
  ["7QA", "Without CD/DVD for navigation"],
  ["7X0", "Without park distance control"],
  ["3K0", "Without safety head restraint system"],
  ["7K0", "Without tire pressure monitoring system"],
  ["0NA", "Deletion of nameplates for model and engine designation"],
  ["0ES", "Installation differentiation for transmission DQ250 --"],
  ["J0N", "Battery 330 A (61 Ah)"],
  ["8GU", "Alternator 140 A"],
  ["NY0", "Standard battery/alternator capacity"],
  ["1G8", "Tire Mobility Set with 12-volt compressor and tire sealant"],
  ["2G5", "Filler neck module 1 without insert"],
  ["8Z5", "Not hot country"],
  ["9AK", "Air conditioning Climatronic"],
  ["PH2", "Air conditioning Climatronic"],
  ["4A3", "Heated front seats"],
  ["8T2", "Cruise control"],
  ["3TF", "Comfort seats, front"],
  ["4X3", "Curtain air bag system for front and rear passengers"],
  ["8WD", "Front fog lamps"],
  ["4R4", "Power windows, front and rear"],
  ["8AG", 'Radio "RCD 300", 2 x 20 Watt, incl. MP3 player function'],
  ["1ZE", "Ventilated disc brakes, front"],
  ["6R0", "Gearshift boot for automatic transmission"],
  ["9FB", "Automatic transmission indicator light"],
];

describe("dīlera aprīkojums - negatīvie un tehniskie kodi (03.12)", () => {
  const items = VW.map(([code, description]) => ({ code, description }));
  const l = buildEquipmentLayout(items, "VW Touran");
  const shownCodes = [...l.highlights, ...l.groups.flatMap((g) => g.items)].map((i) => i.code);

  it("negatīvos atpazīst EN/DE/LV/RU, bet ne «Navigācija» / «Bezvadu uzlāde»", () => {
    for (const d of ["Without trailer hitch", "No special edition", "Deletion of nameplates", "Ohne Navigationssystem", "Entfall Typschild", "Bez piekabes sakabes", "Nav sēdekļu sildītāja", "Без навигации", "Model designation, deletion", "Dinamiskais ceļa zīmju displejs nav iekļauts"]) {
      expect(isNegativeEquipmentText(d), d).toBe(true);
    }
    for (const d of ["Navigācijas sistēma", "Bezvadu uzlāde", "Notebook holder", "Door pockets without insert mats", "Heated front seats"]) {
      expect(isNegativeEquipmentText(d), d).toBe(false);
    }
  });

  it("negatīvie nekad nav svarīgajā aprīkojumā un grupās; svarīgie - rindā «Nav aprīkots ar»", () => {
    for (const c of ["1D0", "7Q0", "7QA", "7X0", "3K0", "7K0", "0NA", "8Z5"]) expect(shownCodes).not.toContain(c);
    expect(l.highlights.every((h) => !/without|deletion|^not /i.test(h.description))).toBe(true);
    expect(l.missing).toEqual(["tow", "navigation", "parking"]);
  });

  it("tehniskie kodi tikai «Citi kodi»; svarīgajā tikai pozitīvas vērtīgas opcijas (bez aizpildīšanas)", () => {
    for (const c of ["0ES", "J0N", "8GU", "NY0", "1G8", "2G5", "6R0", "9FB"]) {
      expect(shownCodes).not.toContain(c);
      expect(l.other.find((o) => o.code === c)?.tech).toBe(true);
    }
    expect(l.highlights.map((h) => h.code)).toEqual(["3TF", "9AK", "4A3", "8T2"]);
    // Dublikāts PH2 «Air conditioning Climatronic» - vienreiz.
    expect(shownCodes).not.toContain("PH2");
    // Reālais aprīkojums nepazūd.
    for (const c of ["4X3", "8WD", "4R4", "8AG", "1ZE"]) expect(shownCodes).toContain(c);
    expect(l.groups.find((g) => g.id === "drive")?.items.map((i) => i.code)).toContain("1ZE");
  });

  it("HTML: «Nav aprīkots ar» pelēkā rindā, tehniskie kodi tikai skaitā, nav «Without»", () => {
    const html = buildGroupedEquipmentPdfHtml(items, { makeModel: "VW Touran" });
    expect(html).toContain('class="pdf-eqx-miss"');
    expect(html).toContain("Nav aprīkots ar:</span>sakabe, navigācija, parkošanās sensori");
    expect(html).not.toMatch(/Without|Deletion of|Not hot/);
    expect(html).not.toContain("Battery 330 A");
    expect(html).toMatch(/\d+ tehniski ražošanas kodi/);
    const en = buildGroupedEquipmentPdfHtml(items, { makeModel: "VW Touran", lang: "en" });
    expect(en).toContain("Not equipped with:</span>tow hitch, navigation, parking sensors");
    const ru = buildGroupedEquipmentPdfHtml(items, { makeModel: "VW Touran", lang: "ru" });
    expect(ru).toContain("Не оснащено:</span>фаркоп, навигация, парктроник");
    const de = buildGroupedEquipmentPdfHtml(items, { makeModel: "VW Touran", lang: "de" });
    expect(de).toContain("Nicht ausgestattet mit:</span>Anhängerkupplung, Navigation, Einparkhilfe");
  });

  it("ja opcija ir (navigācija), «Without CD/DVD for navigation» nerada «Nav aprīkots ar: navigācija»", () => {
    const l2 = buildEquipmentLayout(
      [...items.filter((i) => i.code !== "7Q0"), { code: "7T2", description: "Navigation system RNS 510" }],
      "VW Touran",
    );
    expect(l2.missing).not.toContain("navigation");
    expect(l2.highlights.map((h) => h.code)).toContain("7T2");
  });

  it("«Citi kodi» kompakti - ne vairāk par EQUIPMENT_OTHER_MAX nezināmajiem", () => {
    const many = Array.from({ length: 20 }, (_, n) => ({ code: `Z${n}`, description: `Unknown thing ${n}` }));
    const html = buildGroupedEquipmentPdfHtml([...items, ...many], { makeModel: "VW Touran" });
    const oth = html.slice(html.indexOf('class="pdf-eqx-oth"'));
    expect((oth.match(/class="pdf-eqx-oi"/g) ?? []).length).toBe(EQUIPMENT_OTHER_MAX);
    expect(oth).toContain(`+${20 - EQUIPMENT_OTHER_MAX} citi kodi`);
  });

  it("VW grupa: svarīgais pēc apraksta (DSG, Climatronic, PDC, kamera, LED, ādas salons, vieglmetāla diski, keyless)", () => {
    const vw = [
      ["G1D", "7-speed dual-clutch gearbox DSG"],
      ["9AQ", "Climatronic 3-zone"],
      ["7X2", "Park Distance Control front and rear"],
      ["KA2", "Rear view camera"],
      ["8IT", "LED headlights"],
      ["N5F", "Leather seat covers Vienna"],
      ["C4W", "Light-alloy wheels 8J x 18"],
      ["4I3", "Keyless Access locking and starting system"],
      ["1Q3", "Steering wheel leather"],
    ].map(([code, description]) => ({ code: code!, description: description! }));
    const lv = buildEquipmentLayout(vw, "SKODA SUPERB");
    expect(lv.highlights.length).toBe(EQUIPMENT_HIGHLIGHTS_MAX);
    expect(lv.highlights.map((h) => h.feature)).toEqual(["lights", "leather", "climate", "camera", "parking", "gearbox"]);
    expect(lv.highlights.map((h) => h.code)).not.toContain("1Q3");
  });

  it("BMW / Mercedes: «Deleted, model lettering», «Omission of…», «Ohne…» nav aprīkojums", () => {
    const bmw = buildEquipmentLayout(
      [...BMW.map(([code, description]) => ({ code, description })), { code: "S320A", description: "Deleted, model lettering" }, { code: "S877A", description: "Omission of non-combined operation" }],
      "BMW 530D",
    );
    expect([...bmw.highlights, ...bmw.groups.flatMap((g) => g.items)].map((i) => i.code)).not.toEqual(expect.arrayContaining(["S320A"]));
    expect(bmw.other.map((o) => o.code)).not.toContain("S877A");
    const mb = buildEquipmentLayout(
      [
        { code: "581", description: "AUTOMATIC CLIMATE CONTROL" },
        { code: "873", description: "SEAT HEATER FOR LEFT AND RIGHT FRONT SEAT" },
        { code: "550", description: "Ohne Anhängevorrichtung" },
        { code: "427", description: "AUTOMATIC TRANSMISSION 7-SPEED" },
      ],
      "MERCEDES-BENZ E 350",
    );
    expect(mb.highlights.map((h) => h.code)).toEqual(["581", "427", "873"]);
    expect(mb.missing).toEqual(["tow"]);
  });
});
