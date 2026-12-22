import { describe, expect, it } from "vitest";
import {
  compactName,
  learnedKey,
  matchCsddMake,
  matchCsddModel,
  matchCsddVehicle,
  parseCsddModelChoice,
  parseModelQuestion,
} from "@/scripts/iriss-ttr/csdd-models-core.mjs";

const list = (names: string[], from = 100) => names.map((name, i) => ({ id: String(from + i), name }));
type Choice = NonNullable<ReturnType<typeof parseCsddModelChoice>>;

/**
 * CSDD saraksts, salikts no modeļiem, kas redzēti izrakstītajās pavadzīmēs (26.10-22.12.2026), un mānekļiem (līdzīgi nosaukumi,
 * kādi CSDD sarakstā ir). Pret īsto sarakstu (22.12, ārpus repo) rezultāts tas pats: 29 no 31 droši un pareizi, 2 jautājums.
 */
const CATALOG: Record<string, string[]> = {
  "MERCEDES BENZ": [
    "C350", "C350 CDI", "C350 4MATIC", "E220", "E220 CDI", "E220 4MATIC", "E250", "E250 CDI", "E250 CDI 4MATIC", "E350", "E350 4MATIC",
    "ML 350", "SPRINTER", "VIANO", "VITO", "VITO 116", "V-KLASSE",
  ],
  MERCEDES: ["E350"],
  VW: ["ARTEON", "GOLF", "GOLF PLUS", "PASSAT", "PASSAT CC", "PASSAT VARIANT", "TOURAN", "T-ROC"],
  BMW: ["216D GRAN TOURER", "220", "220D GRAN TOURER", "320", "320D", "325", "325I", "325D", "525", "IX", "IX XDRIVE40", "IX XDRIVE50", "X5"],
  AUDI: ["A4", "A4 AVANT", "A6", "A6 AVANT", "Q5", "Q7"],
  VOLVO: ["S80", "V50", "V60", "V60 CROSS COUNTRY", "XC40", "XC60", "XC60 II", "XC90"],
  ŠKODA: ["KODIAQ", "OCTAVIA", "SUPERB"],
  SEAT: ["ATECA"],
  TOYOTA: ["AVENSIS", "COROLLA"],
  "LAND ROVER": ["DISCOVERY SPORT", "RANGE ROVER SPORT"],
};
const makes = list(Object.keys(CATALOG));
const models = new Map(makes.map((m, i) => [m.id, list(CATALOG[m.name], 1000 * (i + 1))]));
const modelsOf = (id: string) => models.get(id) ?? [];
const match = (text: string, more: object = {}) => matchCsddVehicle({ text, makes, modelsOf, ...more });
const nameOf = (c: Choice | null) => (c ? `${c.make} ${c.model}` : "");
const choiceOf = (full: string): Choice => {
  const make = [...makes].sort((a, b) => b.name.length - a.name.length).find((m) => full.startsWith(`${m.name} `))!;
  const model = modelsOf(make.id).find((m) => `${make.name} ${m.name}` === full)!;
  return { makeId: make.id, make: make.name, modelId: model.id, model: model.name };
};

/** Visas 31 jaunā pavadzīme 26.10-04.12.2026: ko prasīja -> ko CSDD uzrakstīja (hronoloģiski, bez VIN un numuriem). */
const HISTORY: [string, string][] = [
  ["BMW ix40", "BMW IX XDRIVE40"],
  ["Škoda Octavia", "ŠKODA OCTAVIA"],
  ["TESTS VW Golf", "VW GOLF"],
  ["AUDI A6", "AUDI A6"],
  ["Škoda Superb", "ŠKODA SUPERB"],
  ["BMW 220d Gran Tourer", "BMW 220D GRAN TOURER"],
  ["Skoda Octavia", "ŠKODA OCTAVIA"],
  ["VW TOURAN", "VW TOURAN"],
  ["Mercedes Benz E350", "MERCEDES BENZ E350"],
  ["Mercedes Vito 116", "MERCEDES BENZ VITO 116"],
  ["Mercedes-Benz C 350 CDI T Avantgarde", "MERCEDES BENZ C350 CDI"],
  ["VW Touran", "VW TOURAN"],
  ["BMW 220d Gran Tourer", "BMW 220D GRAN TOURER"],
  ["Mercedes-Benz Viano", "MERCEDES BENZ VIANO"],
  ["VOLVO S80", "VOLVO S80"],
  ["VW Arteon", "VW ARTEON"],
  ["Mercedes-Benz Sprinter", "MERCEDES BENZ SPRINTER"],
  ["MERCEDES E220", "MERCEDES BENZ E220"],
  ["Volvo v60", "VOLVO V60"],
  ["BMW 220", "BMW 220"],
  ["Volvo V60", "VOLVO V60"],
  ["VOLVO XC90", "VOLVO XC90"],
  ["Volvo V60 2.0 D4 Summum", "VOLVO V60"],
  ["Mercedes-Benz E250", "MERCEDES BENZ E250"],
  ["Mercedes-Benz C 350 CDI T Avantgarde", "MERCEDES BENZ C350 CDI"],
  ["Mercedes-Benz E250", "MERCEDES BENZ E250"],
  ["BMW IX40", "BMW IX XDRIVE40"],
  ["Seat Ateca", "SEAT ATECA"],
  ["Seat ateca", "SEAT ATECA"],
  ["Volvo XC90", "VOLVO XC90"],
  ["Mercedes-Benz E350", "MERCEDES BENZ E350"],
];

describe("31 vēsturiskā jaunā pavadzīme", () => {
  it("bez iemācītā: 29 droši un pareizi, 2 («ix40») jautājums ar īsto modeli pirmo; neviena nepareiza", () => {
    let sure = 0;
    for (const [text, want] of HISTORY) {
      const m = match(text);
      if (m.status === "sure") {
        expect(nameOf(m.choice), text).toBe(want);
        sure += 1;
      } else {
        expect(m.status, text).toBe("choose");
        expect(nameOf(m.candidates[0]), text).toBe(want);
      }
    }
    expect(sure).toBe(29);
  });

  it("ar tabulu, kas mācās tikai no iepriekšējām: vienīgais jautājums ir pirmais «ix40»", () => {
    const texts: Record<string, Choice[]> = {};
    const asked: string[] = [];
    for (const [text, want] of HISTORY) {
      const m = match(text, { learned: { texts } });
      if (m.status !== "sure") asked.push(text);
      else expect(nameOf(m.choice), text).toBe(want);
      texts[learnedKey(text)] = [choiceOf(want)];
    }
    expect(asked).toEqual(["BMW ix40"]);
  });
});

describe("Nila piemēri un robežgadījumi", () => {
  it("«audi a4», «MB E350 CDI», «V60 2.0 D4 Summum», «XC90 2.4 D5 Edition», «3ER 325D»", () => {
    expect(nameOf(match("audi a4").choice)).toBe("AUDI A4");
    expect(nameOf(match("MB E350 CDI").choice)).toBe("MERCEDES BENZ E350");
    expect(nameOf(match("MB E350CDI").choice)).toBe("MERCEDES BENZ E350");
    expect(nameOf(match("Volvo V60 2.0 D4 Summum").choice)).toBe("VOLVO V60");
    expect(nameOf(match("Volvo XC90 2.4 D5 Edition").choice)).toBe("VOLVO XC90");
    expect(nameOf(match("BMW 3ER 325D").choice)).toBe("BMW 325D");
    expect(nameOf(match("3ER 325D").choice)).toBe("BMW 325D");
    expect(nameOf(match("BMW X5 xDrive30d").choice)).toBe("BMW X5");
    expect(nameOf(match("Volkswagen T Roc").choice)).toBe("VW T-ROC");
    expect(nameOf(match("Land Rover Range Rover Sport").choice)).toBe("LAND ROVER RANGE ROVER SPORT");
  });

  /** Pieprasītais -> CSDD izvēlētais no līdzšinējās roku prakses (bez VIN un numuriem). */
  it.each([
    ["VW T-Roc", "VW T-ROC"],
    ["Volkswagen Touran", "VW TOURAN"],
    ["Volkswagen Arteon", "VW ARTEON"],
    ["VW Golf Plus", "VW GOLF PLUS"],
    ["Mercedes-Benz E 350", "MERCEDES BENZ E350"],
    ["Mercedes-Benz E 220 CDI", "MERCEDES BENZ E220 CDI"],
    ["Mercedes E250", "MERCEDES BENZ E250"],
    ["Mercedes C350", "MERCEDES BENZ C350"],
    ["BMW 525", "BMW 525"],
    ["BMW 3-Series 325d", "BMW 325D"],
    ["Volvo V50", "VOLVO V50"],
    ["Volvo XC90 D5 Executive", "VOLVO XC90"],
    ["Audi Q5", "AUDI Q5"],
    ["Skoda Kodiaq", "ŠKODA KODIAQ"],
    ["Toyota Corolla", "TOYOTA COROLLA"],
  ])("%s -> %s", (text, want) => expect(nameOf(match(text).choice)).toBe(want));

  it("marka sarakstā var būt gan «ŠKODA», gan «SKODA»", () => {
    for (const listed of ["ŠKODA", "SKODA"]) for (const typed of ["Škoda Kodiaq", "Skoda Kodiaq"]) expect(matchCsddMake(list([listed]), typed).make?.name).toBe(listed);
  });

  it("nomests vārds, ar ko sarakstā ir cits modelis -> jautā, nevis izvēlas īsāko", () => {
    const m = match("Mercedes-Benz E250 4Matic");
    expect(m.status).toBe("choose");
    expect(m.candidates.map(nameOf)).toEqual(expect.arrayContaining(["MERCEDES BENZ E250", "MERCEDES BENZ E250 CDI 4MATIC"]));
    expect(match("Volvo V60 Cross Country").choice?.model).toBe("V60 CROSS COUNTRY");
  });

  it("vienīgais modelis, kura visi vārdi ir uzrakstīti -> droši; ja uzrakstīts vārds paliek citam modelim - jautā", () => {
    const MB = list(["E350", "E350 4MATIC", "E350 BLUETEC", "E350 BLUETEC 4MATIC", "E350 D 4MATIC"]);
    const text = "E 350 CDI T 4Matic Avantgarde";
    expect(matchCsddModel(MB, "MERCEDES BENZ", text)).toMatchObject({ status: "sure", model: { name: "E350 4MATIC" } });
    expect(matchCsddModel([...MB, ...list(["E350 CDI"], 200)], "MERCEDES BENZ", text).status).toBe("choose");
    expect(matchCsddModel(MB, "MERCEDES BENZ", "E 350 4Matic Kaut kas").status).toBe("choose");
    expect(matchCsddModel(list(["C450 4MATIC", "C 450 AMG 4MATIC"]), "MERCEDES BENZ", "C450 AMG 4Matic Plus")).toMatchObject({ status: "sure", model: { name: "C 450 AMG 4MATIC" } });
    expect(matchCsddModel(list(["V60", "V60 T6 TWIN ENGINE"]), "VOLVO", "V60 T6 Summum").status).toBe("choose");
    expect(matchCsddModel(list(["CS", "3.0 CS"]), "BMW", "3.0 CS Sport")).toMatchObject({ status: "sure", model: { name: "3.0 CS" } });
  });

  it("tikai saimes nosaukums («iX») -> visa saime, bez līdzīgi sauktiem citiem auto", () => {
    const m = matchCsddModel(list(["IX M60", "IX XDRIVE40", "IX XDRIVE50", "IX XDRIVE60", "IX3", "IX1 XDRIVE30"]), "BMW", "iX");
    expect(m).toMatchObject({ status: "choose", model: null });
    expect(m.candidates.map((c) => c.name)).toEqual(["IX M60", "IX XDRIVE40", "IX XDRIVE50", "IX XDRIVE60"]);
  });

  it("nezināms papildu vārds -> jautā (nav pazīstama komplektācija)", () => {
    const m = match("VW Golf Alltrack");
    expect(m).toMatchObject({ status: "choose", choice: null });
    expect(nameOf(m.candidates[0])).toBe("VW GOLF");
  });

  it("nav nekā līdzīga vai nav markas -> nav atrasts; markas zināšana paliek izvēlei", () => {
    expect(match("Volvo EX30")).toMatchObject({ status: "none", make: { name: "VOLVO" }, candidates: [] });
    expect(match("Tesla Model 3")).toMatchObject({ status: "none", make: null });
    expect(match("BMW")).toMatchObject({ status: "none" });
    expect(match("")).toMatchObject({ status: "none" });
  });

  it("ne vairāk kā 3 kandidāti", () => {
    const many = list(["E350 A", "E350 B", "E350 C", "E350 D", "E350 E"]);
    expect(matchCsddModel(many, "MERCEDES BENZ", "E350 Q").candidates).toHaveLength(3);
  });

  it("koda sarakstā nav, bet ir sērija vai klase -> jautā ar to kā kandidātu", () => {
    expect(matchCsddModel(list(["3ER", "5ER", "X6"]), "BMW", "3ER 325D")).toMatchObject({ status: "choose", candidates: [{ name: "3ER" }] });
    expect(matchCsddModel(list(["C-KLASSE", "E-KLASSE"]), "MERCEDES BENZ", "E 350 CDI")).toMatchObject({ status: "choose", candidates: [{ name: "E-KLASSE" }] });
    expect(matchCsddModel(list(["5ER"]), "BMW", "3ER 325D").status).toBe("none");
  });

  it("divi vienādi nosaukumi ar dažādiem id -> jautā", () => {
    expect(matchCsddModel(list(["330", "330"]), "BMW", "330")).toMatchObject({ status: "choose", candidates: [{ id: "100" }, { id: "101" }] });
  });
});

describe("marka", () => {
  it("VW / Volkswagen un MB / Mercedes; abas VW rakstības sarakstā -> neviennozīmīga", () => {
    for (const t of ["VW Golf", "Volkswagen Golf"]) expect(matchCsddMake(makes, t)).toMatchObject({ make: { name: "VW" }, rest: "GOLF" });
    for (const t of ["MB E350", "Mercedes E350", "Mercedes-Benz E350", "MERCEDES BENZ E350"]) {
      expect(matchCsddMake(makes, t)).toMatchObject({ make: { name: "MERCEDES BENZ" }, rest: "E350" });
    }
    expect(matchCsddMake(list(["MERCEDES"]), "MB E350").make?.name).toBe("MERCEDES");
    expect(matchCsddMake(list(["VOLKSWAGEN", "VW"]), "VW Golf")).toMatchObject({ make: null, ambiguous: "VW" });
  });
});

describe("iemācītā tabula, VIN un reģistrs", () => {
  const texts = { [learnedKey("BMW ix40")]: [choiceOf("BMW IX XDRIVE40")] };
  it("cilvēka izvēle vai izdota pavadzīme -> nākamreiz droši", () => {
    expect(match("BMW IX 40", { learned: { texts } })).toMatchObject({ status: "sure", how: "learned", choice: { model: "IX XDRIVE40" } });
  });
  it("viens teksts, divi dažādi auto (E350 / E350 4MATIC) -> vienmēr jautā, bet pēc VIN zina", () => {
    const text = "Mercedes-Benz E 350 CDI T 4Matic Avantgarde";
    const learned = {
      texts: { [learnedKey(text)]: [choiceOf("MERCEDES BENZ E350"), choiceOf("MERCEDES BENZ E350 4MATIC")] },
      vins: { WDD00000000000001: choiceOf("MERCEDES BENZ E350") },
    };
    expect(match(text, { learned }).status).toBe("choose");
    expect(match(text, { learned, vin: "WDD00000000000001" })).toMatchObject({ status: "sure", how: "vin", choice: { model: "E350" } });
    // Šim auto zināms E350, bet uzrakstīts precīzi cits modelis -> jautā.
    expect(match("MB E350 4Matic", { learned, vin: "WDD00000000000001" })).toMatchObject({ status: "choose", candidates: [{ model: "E350 4MATIC" }, { model: "E350" }] });
  });
  it("precīzu nosaukumu iemācītais nepārraksta; ieraksts, kura CSDD sarakstā vairs nav, neder", () => {
    expect(match("BMW 220", { learned: { texts: { BMW220: [choiceOf("BMW 220D GRAN TOURER")] } } }).choice?.model).toBe("220");
    const gone = { ...choiceOf("BMW IX XDRIVE40"), model: "IX M60" };
    expect(match("BMW ix40", { learned: { texts: { [learnedKey("BMW ix40")]: [gone] } } }).status).toBe("choose");
  });
  it("tā paša VIN pieraksts reģistrā der tikai kā precīzs nosaukums", () => {
    expect(match("BMW ix40", { registryText: "BMW IX XDRIVE40" })).toMatchObject({ status: "sure", how: "registry" });
    expect(match("BMW ix40", { registryText: "BMW IX M" }).status).toBe("choose");
  });
});

describe("izvēles pārbaude", () => {
  it("tikai pilna izvēle ar skaitļu id; jautājumā ne vairāk kā 8 kandidāti", () => {
    const c = choiceOf("AUDI A4");
    expect(parseCsddModelChoice(c)).toEqual(c);
    for (const bad of [null, "x", { ...c, modelId: "a=1" }, { ...c, model: "" }, { ...c, make: "<b>" }]) expect(parseCsddModelChoice(bad)).toBeNull();
    expect(parseModelQuestion({ kind: "model", make: { id: "1", name: "AUDI" }, candidates: [...Array(10).fill(c), { bad: 1 }] })?.candidates).toHaveLength(8);
    expect(parseModelQuestion({ kind: "x" })).toBeNull();
    expect(compactName("ŠKODA T-Roc")).toBe("SKODATROC");
  });
});
