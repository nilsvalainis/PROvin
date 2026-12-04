import { describe, expect, it } from "vitest";
import {
  buildEquipmentLayout,
  classifyEquipmentItem,
  dealerEquipmentHighlightedLines,
  dealerEquipmentRowKind,
  equipmentBrandOf,
  equipmentT,
  isNegativeEquipmentText,
  normalizeEquipmentCode,
  type EquipmentGroupId,
} from "@/lib/pdf-equipment-groups";
import { groupOfEquipmentText } from "@/lib/equipment-group-rules";

/** Grupa pēc viltotas rindas (zīmols no modeļa nosaukuma, kā PDF). */
function g(description: string, code = "", model = ""): EquipmentGroupId | "neg" | "tech" {
  const c = classifyEquipmentItem({ code, description }, equipmentBrandOf(model));
  return c.negative ? "neg" : c.tech ? "tech" : c.group;
}

describe("aprīkojuma grupu nosaukumi (Nils 04.12)", () => {
  it("«Multivide un navigācija» un «Drošība un palīgsistēmas» visās valodās", () => {
    expect(equipmentT("media", "lv")).toBe("Multivide un navigācija");
    expect(equipmentT("media", "en")).toBe("Multimedia & navigation");
    expect(equipmentT("media", "ru")).toBe("Мультимедиа и навигация");
    expect(equipmentT("media", "de")).toBe("Multimedia & Navigation");
    expect(equipmentT("safety", "lv")).toBe("Drošība un palīgsistēmas");
    expect(equipmentT("safety", "en")).toBe("Safety & driver assistance");
    expect(equipmentT("safety", "ru")).toBe("Безопасность и системы помощи");
    expect(equipmentT("safety", "de")).toBe("Sicherheit & Assistenzsysteme");
    // citi nosaukumi nemainīti
    expect(equipmentT("comfort", "lv")).toBe("Komforts un salons");
    expect(equipmentT("drive", "lv")).toBe("Dzinējs, šasija un virsbūve");
  });
});

describe("grupēšana: viena opcija nevar nonākt nepareizā grupā viena vārda dēļ", () => {
  it("konkrētais vārds uzvar vispārīgo: jostas / bērnu sēdeklis -> drošība, sēdekļu apsilde -> komforts", () => {
    expect(g("3-point seat belts with tensioner, front")).toBe("safety");
    expect(g("Seat belt warning for rear seats")).toBe("safety");
    expect(g("ISOFIX child seat anchors for front passenger seat")).toBe("safety");
    expect(g("Hight-adjustable head restraints for front seats")).toBe("safety");
    expect(g("Seat heater for front and rear seats separately controlled")).toBe("comfort");
    expect(g("Ventilated front seats")).toBe("comfort");
    expect(g("Sport seats for driver and front passenger")).toBe("comfort");
    expect(g("Front passenger seat with weight sensor")).toBe("safety");
  });

  it("stūre: rats / kolonna -> komforts, stūres mehānisms -> šasija, bloķētājs -> drošība", () => {
    expect(g("Electrically adjustable steering column")).toBe("comfort");
    expect(g("Heated leather steering wheel")).toBe("comfort");
    expect(g("Multifunction steering wheel with shift paddles")).toBe("comfort");
    expect(g("Servotronic speed-sensitive power steering")).toBe("drive");
    expect(g("Integral Active Steering")).toBe("drive");
    expect(g("Electronic steering column lock")).toBe("safety");
    expect(g("Steering wheel audio controls")).toBe("media");
  });

  it("spidometrs / mēraparātu panelis -> komforts un salons; digitālais panelis -> multivide", () => {
    expect(g("Instrumentu kopa ar km/h spidometru")).toBe("comfort");
    expect(g("Instrument cluster with electronic speedometer, odometer")).toBe("comfort");
    expect(g("Audi virtual cockpit plus")).toBe("media");
    expect(g("Full TFT/LCD Instrument Cluster")).toBe("media");
    expect(g("BMW Live Cockpit Professional")).toBe("media");
  });

  it("lukturi un gaismas: ārējie -> drošība, salona apgaismojums -> komforts", () => {
    expect(g("LED headlamps with variable light distribution")).toBe("safety");
    expect(g("Front fog lamps")).toBe("safety");
    expect(g("Ksenona apgaismojums")).toBe("safety");
    expect(g("Ambient interior lighting")).toBe("comfort");
    expect(g("LED light units in front footwell")).toBe("comfort");
    expect(g("Luggage compartment lamp")).toBe("comfort");
  });

  it("riteņi un riepas -> šasija (ne drošība / komforts); riepu spiediens -> drošība", () => {
    expect(g("7-hole light-alloy wheels", "642", "MERCEDES-BENZ E-CLASS")).toBe("drive");
    expect(g("BMW light-all.wheel dbl.sp.790M OG/GG/MB", "01RE", "BMW 520d")).toBe("drive");
    expect(g("Iekļautas sakausējumu riteņu apdares")).toBe("drive");
    expect(g("Summer tyres")).toBe("drive");
    expect(g("Space-saving spare wheel for temporary use")).toBe("drive");
    expect(g("Tyre pressure monitoring system")).toBe("safety");
    expect(g("Tyre pressure display", "02VB", "BMW 520d")).toBe("safety");
  });

  it("sakabe, durvis / logi, klimats", () => {
    expect(g("Trailer socket 13-pin")).toBe("drive");
    expect(g("Towbar, swivelling")).toBe("drive");
    expect(g("Power-operated boot lid")).toBe("comfort");
    expect(g("Privacy glass for rear side windows")).toBe("comfort");
    expect(g("Windscreen with grey wedge")).toBe("comfort");
    expect(g("Power door closure")).toBe("comfort");
    expect(g("4-zone deluxe automatic climate control")).toBe("comfort");
    expect(g("Auxiliary heater")).toBe("comfort");
    expect(g("Komfortabla gaisa izplūdes atvere")).toBe("comfort");
    expect(g("Air suspension")).toBe("drive");
  });

  it("ekrāni / sakari -> multivide; automātiskais apgaismojums nav multivide", () => {
    expect(g("Navigation system Professional")).toBe("media");
    expect(g("Bluetooth interface")).toBe("media");
    expect(g("Subwoofer")).toBe("media");
    expect(g("Car-Net Guide & Inform")).toBe("media");
    expect(g("DEVICE MIRRORING With device mirroring, ACP & AA")).toBe("media");
    expect(g("Interior mirror with automatic-dip")).toBe("comfort");
    expect(g("Chrome-effect electronic key")).toBe("comfort");
  });

  it("virsbūve un dzinējs: M pakete, krāsa, jumta reliņi, eļļa / degviela", () => {
    expect(g("M Sport package")).toBe("drive");
    expect(g("Black roof rails")).toBe("drive");
    expect(g("Metallic paint")).toBe("drive");
    expect(g("Rear spoiler in R style")).toBe("drive");
    expect(g("Colour matching interior")).toBe("comfort");
    expect(g("Diesel particulate filter")).toBe("drive");
    expect(g("Start-Stop system")).toBe("drive");
    expect(g("Blow-by heater")).toBe("drive");
  });

  it("negatīvie un tehniskie netiek sajaukti ar aprīkojumu", () => {
    expect(g("Without car phone preparation")).toBe("neg");
    expect(g("Roof rails. Without", "0070001", "LEXUS LM")).toBe("neg");
    expect(isNegativeEquipmentText("Non-smoker's package")).toBe(false);
    expect(g("Weight range 4 installation control only, no requirement forecast")).toBe("tech");
    expect(g("Tires without specification of tire brand")).toBe("tech");
  });
});

describe("palīgsistēmas visas nonāk «Drošība un palīgsistēmas»", () => {
  const assistants = [
    "Lane keep assist (LKA)",
    "Lane change assistant Side Assist",
    "Adaptive cruise control (full speed range)",
    "Active Distance Assist DISTRONIC",
    "Blind spot monitor",
    "Autonomous Emergency Braking Front Assist",
    "Pre-collision system with driver monitor camera",
    "Parking sensors front and rear",
    "Park Distance Control (PDC), rear",
    "Rear view camera",
    "360° camera",
    "Traffic sign recognition",
    "Speed limiter",
    "Driver alert system",
    "Hill start assist",
    "ESP stability control",
    "Emergency call service",
    "Joslu maiņas asistents",
    "Aklās zonas brīdinājums",
  ];
  it.each(assistants)("%s", (d) => {
    expect(g(d)).toBe("safety");
  });
});

describe("zīmolu fikstūras (viltoti dati) + kodu tabulas", () => {
  it("BMW: kodi ar nulli («0481») un bez («481») ir viens kods; 4-zīmju S-kodi", () => {
    expect(normalizeEquipmentCode("0481", "bmw")).toBe("481");
    expect(normalizeEquipmentCode("02VB", "bmw")).toBe("2VB");
    expect(normalizeEquipmentCode("S0337A", "bmw")).toBe("337");
    expect(normalizeEquipmentCode("S5DFA", "bmw")).toBe("5DF");
  });

  it("zīmols no modeļa nosaukuma bez marķas", () => {
    expect(equipmentBrandOf("Tiguan")).toBe("vw");
    expect(equipmentBrandOf("Passat Variant Nr.4 2.0 110kW")).toBe("vw");
    expect(equipmentBrandOf("GLK 220 CDI 4MATIC")).toBe("mercedes");
    expect(equipmentBrandOf("Vito")).toBe("mercedes");
    expect(equipmentBrandOf("530")).toBe("bmw");
    expect(equipmentBrandOf("540i")).toBe("bmw");
    expect(equipmentBrandOf("VOLVO V70")).toBe("other");
    expect(equipmentBrandOf("Opel Vivaro")).toBe("other");
  });

  it("BMW fikstūra", () => {
    const m = "BMW 530d xDrive";
    expect(g("Seat heating, rear", "0496", m)).toBe("comfort");
    expect(g("Alarm system", "0302", m)).toBe("safety");
    expect(g("Steptronic transmission", "205", m)).toBe("drive");
    expect(g("Radio BMW Professional", "S650A", m)).toBe("media");
    expect(g("Sporta sēdekļi", "0481", m)).toBe("comfort");
    expect(g("Xenon Light", "0522", m)).toBe("safety");
    expect(g("Fine wood trim ash grain", "04BN", m)).toBe("comfort");
  });

  it("VW / Audi / Škoda fikstūra", () => {
    const m = "VW Tiguan";
    expect(g("Rear seat bench/backrest, split folding", "5KC", m)).toBe("comfort");
    expect(g("Riepu spiediena kontroles sistēma", "7K1", m)).toBe("safety");
    expect(g("Vējstikla tīrītāju vadība ar gaismas/lietus sensoru", "8N6", m)).toBe("safety");
    expect(g("Apsildāms aizmugurējais logs", "4GF", m)).toBe("comfort");
    expect(g("Instrumentu panelis ar km/h spidometru, pulksteni, tahometru", "U1A", m)).toBe("comfort");
    expect(g("Uzstādīta mainīga stūres pastiprinātāja sistēma (Servotronic)", "1N3", m)).toBe("drive");
    expect(g("19 collu vieglmetāla diski", "C5E", m)).toBe("drive");
  });

  it("Mercedes fikstūra: kods nepārraksta skaidru aprakstu", () => {
    const m = "MERCEDES-BENZ GLK 350 CDI";
    expect(g("Automatic climate control", "581", m)).toBe("comfort");
    expect(g("7-hole light-alloy wheels", "642", m)).toBe("drive");
    expect(g("Headlight assistant", "LA2", m)).toBe("safety");
    expect(g("Self-levelling suspension", "489", m)).toBe("drive");
    expect(g("DRIVE PILOT", "233", m)).toBe("safety");
  });

  it("Toyota / Lexus OneAuto build sheet fikstūra", () => {
    const m = "LEXUS LM 350h";
    expect(g("Panoramic view monitor. Pvm", "0085009", m)).toBe("safety");
    expect(g("Seat heater. D&p & rr1(w/ a/r&o/m)", "0178002", m)).toBe("comfort");
    expect(g("Navigation. With", "0070001", m)).toBe("media");
    expect(g("Roof rails. Without", "0070002", m)).toBe("neg");
    expect(g("Lane keep assist (lka). Without", "0069024", m)).toBe("neg");
    expect(g("License plate frame. Without", "0073001", m)).toBe("neg");
    expect(g("Speedometer. Km/h", "0074001", m)).toBe("tech");
    expect(g("Key plate. Smart (fob)2", "0075001", m)).toBe("tech");
  });

  it("CarVertical aprīkojums (bez koda, EN apraksts) tiek grupēts pēc apraksta", () => {
    expect(g("Heated front seats")).toBe("comfort");
    expect(g("Front fog lights")).toBe("safety");
    expect(g("Apple CarPlay / Android Auto")).toBe("media");
    expect(g("Sports suspension")).toBe("drive");
    expect(g("Cruise control")).toBe("safety");
  });
});

describe("grupēšanas noteikumu prioritāte", () => {
  it("noteikuma id: konkrētais pirms vispārīgā", () => {
    expect(groupOfEquipmentText("Seat belt")?.rule).toBe("safety-belt");
    expect(groupOfEquipmentText("Seat heater")?.group).toBe("comfort");
    expect(groupOfEquipmentText("Light alloy wheels")?.rule).toBe("drive-wheels");
    expect(groupOfEquipmentText("Ambient lighting")?.rule).toBe("comfort-interior-light");
    expect(groupOfEquipmentText("zzz")).toBeNull();
  });
});

describe("negatīvās / tehniskās rindas - admina klasifikācija = PDF", () => {
  const lines = [
    { code: "0069024", description: "Lane keep assist (lka). Without" },
    { code: "0070001", description: "Roof rails. Without" },
    { code: "0071001", description: "Cold area package. Without" },
    { code: "0072001", description: "Package option 2. Without" },
    { code: "0073001", description: "License plate frame. Without" },
    { code: "0074001", description: "Speedometer. Km/h" },
    { code: "0075001", description: "Key plate. Smart (fob)2" },
    { code: "0076001", description: "Starting system. Rotary (mechanical)" },
    { code: "0078001", description: "Leather steering wheel. With" },
  ];
  it("rindas veids: negatīvās un tehniskās atdalītas no aprīkojuma", () => {
    expect(lines.map((l) => dealerEquipmentRowKind(l, "LEXUS LM 350h"))).toEqual([
      "negative",
      "negative",
      "negative",
      "negative",
      "negative",
      "tech",
      "tech",
      "tech",
      "normal",
    ]);
  });
  it("negatīvā rinda nekad nav izcelta - arī ar vecu manuālu «on»", () => {
    const hl = { "69024|lane keep assist (lka). without": "on" as const };
    const set = dealerEquipmentHighlightedLines(lines, "LEXUS LM 350h", hl);
    expect(set.has(0)).toBe(false);
    const layout = buildEquipmentLayout(
      lines.map((l) => ({ code: l.code, description: l.description, highlight: "on" as const })),
      "LEXUS LM 350h",
    );
    expect(layout.highlights.every((h) => !h.negative)).toBe(true);
    expect(layout.negativeCount).toBe(5);
  });
});
