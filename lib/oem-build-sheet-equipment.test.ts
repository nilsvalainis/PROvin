import { describe, expect, it } from "vitest";
import { cleanBuildSheetEquipment } from "@/lib/oem-build-sheet-equipment";
import {
  buildEquipmentLayout,
  buildGroupedEquipmentPdfHtml,
  classifyEquipmentItem,
  dealerEquipmentHighlightedLines,
  dealerEquipmentItemsFromLines,
  equipmentBrandOf,
  equipmentHighlightKey,
  isNegativeEquipmentText,
} from "@/lib/pdf-equipment-groups";

/** Lexus LM 350h OE build sheet (OneAuto) - rindu izlase (03.12, Nils: «ļoti izkropļoti»). */
const LEXUS_LM: [string, string][] = [
  ["0743007", "Model name mark. With lexus hv (rr:1)"],
  ["0085009", "Back monitor. Pvm"],
  ["0444013", "Auto & easy closer door. Psd+pbd+5d closer"],
  ["0205011", "Front air conditioner. Auto a/c + auto in/out"],
  ["0128012", "Headlamp levelling. Ahs+dynamic auto leveling"],
  ["0203031", "Emv and navigation system. L2.0 emv 14inch w/navi"],
  ["0233003", "Mike & mike amp. D&p (voice recognition)"],
  ["0611009", "Parking support alt/brake. Pksb (o+v+p /fr4rr4)"],
  ["0842001", "Final destination. Without"],
  ["0069024", "Sun roof & moon roof. Fix pano nml e shd"],
  ["0083003", "Avs (tems). With"],
  ["0060006", "Headlamps. Led"],
  ["0127001", "Head up display. Without"],
  ["0038039", "Speedometer. Ais12.3 tft km/h"],
  ["0013002", "Front fog lamps. Without"],
  ["0055018", "Cruise control. Full speed range acc"],
  ["0186117", "Tire & disc wheel. 225/55r19 alm l(forge)s"],
  ["0273002", "Seat rear no 2. Without"],
  ["0118021", "Front seat. D&p"],
  ["0836001", "Drive recorder. W/o"],
  ["0756002", "Rear & rear side monitor. Bsm(long)+fhl+lca+sea"],
  ["0033026", "Seat heater. D&p & rr1(w/ a/r&o/m)"],
  ["0518014", "Seat airconditioner. With (d,p+rr1)"],
  ["0320023", "Door lock. Eldl d:1mc p:2mc rr:1st2m"],
  ["0754005", "Lane keeping system. Lta+touch+edss"],
  ["0040008", "Steering wheel. Leather with heater"],
];

const items = LEXUS_LM.map(([code, description]) => ({ code, description }));

describe("OEM build sheet «Kategorija. Vērtība» (Toyota / Lexus, 03.12)", () => {
  it("negatīvie «X. Without / W/o» - nekad aprīkojums (jebkurš zīmols)", () => {
    for (const d of ["Head up display. Without", "Front fog lamps. Without", "Drive recorder. W/o", "Seat rear no 2. Without", "Rear spoiler. Without (back door shape)", "Sunroof. None", "Heated seats. Not equipped"]) {
      expect(isNegativeEquipmentText(d), d).toBe(true);
    }
    expect(isNegativeEquipmentText("Emergency brake lights. Hazard w/o rr sequential")).toBe(false);
    expect(isNegativeEquipmentText("Starting system. Push without smart entry")).toBe(false);
    expect(classifyEquipmentItem({ code: "0127001", description: "Head up display. Without" }, "other").negative).toBe(true);
  });

  it("tīri nosaukumi no saīsinājumiem", () => {
    const t = (d: string) => cleanBuildSheetEquipment(d, { toyota: true, hasCode: true })?.label;
    expect(t("Sun roof & moon roof. Fix pano nml e shd")).toBe("Panoramic glass roof with power shade");
    expect(t("Seat heater. D&p & rr1(w/ a/r&o/m)")).toBe("Heated seats (front + 2nd row)");
    expect(t("Seat airconditioner. With (d,p+rr1)")).toBe("Ventilated seats (front + 2nd row)");
    expect(t("Emv and navigation system. L2.0 emv 14inch w/navi")).toBe('14" multimedia display with navigation');
    expect(t("Auto & easy closer door. Psd+pbd+5d closer")).toBe("Power sliding doors, power tailgate, soft-close doors");
    expect(t("Mike & mike amp. D&p (voice recognition)")).toBe("Voice control");
    expect(t("Cruise control. Full speed range acc")).toBe("Adaptive cruise control (full speed range)");
    expect(t("Tire & disc wheel. 225/55r19 alm l(forge)s")).toBe('19" forged alloy wheels (225/55 R19)');
    expect(t("Back monitor. Pvm")).toBe("Panoramic view monitor (360° camera)");
    // «Vērtība kategorija» formāts (cits Lexus avots) + pielipis pseido kods.
    expect(cleanBuildSheetEquipment("With (all range acc) cruise control", { toyota: true })?.label).toBe("Adaptive cruise control (full speed range)");
    expect(cleanBuildSheetEquipment("dnrvmnh41 Day & night (auto) inside rear view mirror", { toyota: true })?.label).toBe("Auto-dimming rear view mirror");
  });

  it("vērtība bez jēgas - tehnisks («Front seat. D&p», «Door lock. Eldl…»)", () => {
    expect(classifyEquipmentItem({ code: "0118021", description: "Front seat. D&p" }, "toyota").tech).toBe(true);
    expect(classifyEquipmentItem({ code: "0320023", description: "Door lock. Eldl d:1mc p:2mc rr:1st2m" }, "toyota").tech).toBe(true);
    expect(classifyEquipmentItem({ code: "0743007", description: "Model name mark. With lexus hv (rr:1)" }, "toyota").tech).toBe(true);
  });

  it("Lexus LM: svarīgākais - tikai manuāli izceltās (05.12), HUD nav (jo «Without»)", () => {
    expect(equipmentBrandOf("LEXUS LM 350H")).toBe("toyota");
    // Bez manuālas izcelšanas svarīgākā bloka nav.
    expect(buildEquipmentLayout(items, "LEXUS LM 350H").highlights).toEqual([]);
    const map = { [equipmentHighlightKey(items[9]!.code, items[9]!.description)]: "on" as const };
    const L = buildEquipmentLayout(dealerEquipmentItemsFromLines(items, map), "LEXUS LM 350H");
    expect(L.highlights.map((i) => i.label)).toEqual(["Panoramic glass roof with power shade"]);
    const shown = [...L.highlights, ...L.groups.flatMap((g) => g.items)];
    expect(shown.some((i) => /head up|without|w\/o/i.test(i.label ?? i.description))).toBe(false);
  });

  it("PDF rāda tīro nosaukumu, oriģināls paliek datos (adminam)", () => {
    const html = buildGroupedEquipmentPdfHtml(items, { makeModel: "LEXUS LM 350H" });
    expect(html).toContain("Heated seats (front + 2nd row)");
    expect(html).not.toContain("Fix pano nml e shd");
    expect(html).not.toContain("Head up display");
    expect(html).not.toContain("D&amp;p");
    const c = classifyEquipmentItem(items[9]!, "toyota");
    expect(c.description).toBe("Sun roof & moon roof. Fix pano nml e shd");
    // Admina zvaigznes - pēc oriģinālajām rindām; automātiski nekas neizceļas.
    expect(dealerEquipmentHighlightedLines(items, "LEXUS LM 350H").size).toBe(0);
    const map = { [equipmentHighlightKey(items[9]!.code, items[9]!.description)]: "on" as const };
    const lines = dealerEquipmentHighlightedLines(items, "LEXUS LM 350H", map);
    expect(lines.has(9)).toBe(true);
    expect(lines.has(12)).toBe(false);
  });

  it("citiem zīmoliem nezināmas «X. Y» rindas nemaina", () => {
    expect(cleanBuildSheetEquipment("M Sport package. Includes aero", { toyota: false })).toBeNull();
    expect(classifyEquipmentItem({ code: "S337A", description: "M Sport package" }, "bmw").label).toBeUndefined();
  });
});
