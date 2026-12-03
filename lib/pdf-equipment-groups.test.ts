import { describe, expect, it } from "vitest";
import {
  buildEquipmentLayout,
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
    expect(html).toContain("13 opcijas");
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
