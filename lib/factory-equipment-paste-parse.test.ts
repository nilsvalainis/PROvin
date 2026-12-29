import { describe, expect, it } from "vitest";
import {
  looksLikeFactoryEquipmentPaste,
  mergeFactoryEquipmentIntoCopilotActions,
  parseCarverticalFunctionList,
  parseFactoryEquipmentPaste,
} from "@/lib/factory-equipment-paste-parse";

describe("parseCarverticalFunctionList", () => {
  it("reads CarVertical Funkciju saraksts in original English and skips MI Latvian", () => {
    const text = `Funkciju saraksts
Informācija saņemta no ražotāja
Vienkāršo ar MI
513L
Belgium
9134
Rock crystal white metallic paint MB 9134
BS1
Brake callipers with Mercedes-Benz lettering
Bremžu suports ar Mercedes-Benz uzrakstu
CA1
Agility Control suspension
CL3
leather steering wheel
L
Left-hand drive
181
FUEL FILTER WITH WATER SEPARATOR
M014
DISPLACEMENT 1.4 LITER
Odometra rādījumu ieraksti
10.2025. 254 827 km`;
    const rows = parseCarverticalFunctionList(text);
    expect(rows.find((r) => r.code === "513L")?.description).toBe("Belgium");
    expect(rows.find((r) => r.code === "9134")?.description).toMatch(/Rock crystal white/i);
    expect(rows.find((r) => r.code === "BS1")?.description).toBe(
      "Brake callipers with Mercedes-Benz lettering",
    );
    expect(rows.find((r) => r.code === "BS1")?.description).not.toMatch(/Bremžu/i);
    expect(rows.find((r) => r.code === "CA1")?.description).toBe("Agility Control suspension");
    expect(rows.find((r) => r.code === "L")?.description).toBe("Left-hand drive");
    expect(rows.find((r) => r.code === "181")?.description).toMatch(/FUEL FILTER/i);
    expect(rows.find((r) => r.code === "M014")?.description).toMatch(/DISPLACEMENT/i);
    expect(rows.every((r) => !/[āēīūčģķļņšž]/i.test(r.description))).toBe(true);
  });

  it("splits glued PR code before an acronym description and joins wrapped sentences", () => {
    const text = `Funkciju saraksts
6XMMultiple matrix beam8IZLED headlights with high beam assist
7P6Emergency call, alerts help in a medical
emergency or accident
0AGFront stabilizer
Nov\u0113rt\u0113jums`;
    const rows = parseCarverticalFunctionList(text);
    const by = Object.fromEntries(rows.map((r) => [r.code, r.description]));
    expect(by["6XM"]).toBe("Multiple matrix beam");
    expect(by["8IZ"]).toBe("LED headlights with high beam assist");
    expect(by["7P6"]).toBe("Emergency call, alerts help in a medical emergency or accident");
    expect(by["0AG"]).toBe("Front stabilizer");
  });

  it("returns no CarVertical equipment when Funkciju saraksts is missing", () => {
    expect(parseCarverticalFunctionList("Odometra rādījumu ieraksti\n10.2025. 254 827 km")).toEqual([]);
  });

  it("servera PDF teksts ar salīmētām kolonnām: kods + EN apraksts, LV rindas izlaiž (VW ID.4 CarVertical 26.09.2026)", () => {
    const text = [
      "Funkciju saraksts",
      "Informācija saņemta no ražotāja",
      "0AGFront stabilizer0BCRear stabilizer",
      "Priekšējais stabilizators uzlabotai vadāmībaiIekļauts aizmugurējais stabilizators",
      "VIN numurs:WVGZZZE2ZNP090038Ģenerēšanas datums:26.09.2026Derīguma termiņšbeidzas26.10.2026",
      "0HZVehicle class differentiation 5XD0NBNameplate set in basic style",
      "0YLWeight range 11 installation control only, no requirement",
      "forecast",
      "1EXSpecial identification plate for EC for M1 passenger vehicle",
      "1KBDrum brakes in rear1LCDisk brakes in front",
      "Trumuļu bremzes aizmugurēPriekšā ir disku bremzes.",
      "3CXNet partition5F1Armrest for left front seat",
      "KK2Refrigerant R744",
      "Odometra rādījumu ieraksti",
      "9ZZShould not be read",
    ].join("\n");
    const rows = parseCarverticalFunctionList(text);
    expect(rows.map((r) => r.code)).toEqual(["0AG", "0BC", "0HZ", "0NB", "0YL", "1EX", "1KB", "1LC", "3CX", "5F1", "KK2"]);
    expect(rows.find((r) => r.code === "0HZ")?.description).toBe("Vehicle class differentiation 5XD");
    expect(rows.find((r) => r.code === "1EX")?.description).toBe("Special identification plate for EC for M1 passenger vehicle");
    expect(rows.find((r) => r.code === "KK2")?.description).toBe("Refrigerant R744");
    expect(rows.some((r) => /[āēīūčģķļņšž]/i.test(r.description))).toBe(false);
  });
});

describe("parseCarverticalFunctionList: 28.12 salīmētās VW/Audi kolonnas (Passat 177/196, A3 167/174, Multivan 186/202)", () => {
  /** pdf-parse izvades forma: pirms kodiem latviskā grupu sadaļa ar to pašu virsrakstu; VIN izdomāts. */
  const text = [
    "Funkciju saraksts",
    "Drošība",
    "ESPImobilaizers",
    "Vadītāja drošības spilvensPriekšējā pasažiera drošības spilvens",
    "Citi",
    "Start-stop sistēma",
    "Funkciju saraksts",
    "Mēs pievienojām īsus mākslīgā intelekta (MI) ģenerētus aprakstus, lai vienkāršiem vārdiem izskaidrotu katru ražotāja funkciju.",
    "0A25 doors0ADFront stabilizer bar",
    "5-durvju versija ērtākai iekāpšanaiAprīkots ar priekšējo stabilizatoru",
    "VIN numurs:WVWZZZ00ZZZ000001Ģenerēšanas datums:01.12.2026Derīguma termiņšbeidzas31.12.2026",
    "1KDDisc brakes in rear1N3servotronic",
    "D384-cyl. turbo dies. eng. 1.6 l/77 kW (4V), TDI, common rail",
    "NY0Standard battery/alternator capacityPNBNavigation system plus (RNS-E) with MMI operating logic",
    "TF34-cylinder diesel engine 1.6 l unit 03L.1U2AInstrument cluster with km/h display, radio-controlled",
    "UG3ESP with electronic limited slip differentialV0ATires without specification of tire brand",
    "VG6Without special tire fittingWFKPro Line for the Netherlands",
    "4A0Without seat heater4C22 swivel seats with armrests, movable, in 2nd row of",
    "8GVAlternator 180 A8ITLED headlamps with LED separate daytime running light",
    "8Q3Automatic headlight range control8QJ2 remote control folding keys",
    "7B312-V outlet(s)",
    "7RESD card (Western Europe)",
    "3A0ISOFIX anchorage points for mounting 2 child seats on",
    "PA5Ambient lightingPI4\"Nivelles\" 7J x 17, Black, diamond-turned surface,",
    "QV3Digital radio reception DAB+RCBLarge navigation system M&I (Media & Internet package)",
    "DE54-cylinder diesel engine 2.0 l TDI, 140 kWE0ANo special edition",
    "SA0Model update, week 45TR14-cylinder diesel engine 2.0 l",
    "PXFLED headlamps for vehicles with rear wing doorsQA11 child seat (integrated into the seat and folding), in 2nd",
    "X4CEquipment options subset for ItalyYOSPreparation for We Connect and We Connect Plus",
    "Odometra rādījumu ieraksti",
  ].join("\n");
  const rows = parseCarverticalFunctionList(text);
  const by = Object.fromEntries(rows.map((r) => [r.code, r.description]));

  it("nolasa visus kodus, arī ar aprakstu no cipara, mazā burta, pēdiņām, akronīma un kodus bez cipara", () => {
    expect(rows.map((r) => r.code)).toEqual([
      "0A2", "0AD", "1KD", "1N3", "D38", "NY0", "PNB", "TF3", "U2A", "UG3", "V0A", "VG6", "WFK", "4A0", "4C2",
      "8GV", "8IT", "8Q3", "8QJ", "7B3", "7RE", "3A0", "PA5", "PI4", "QV3", "RCB", "DE5", "E0A", "SA0", "TR1",
      "PXF", "QA1", "X4C", "YOS",
    ]);
  });

  it("apraksti nav nobīdīti par zīmi un nesatur blakus kolonnu", () => {
    expect(by["0A2"]).toBe("5 doors");
    expect(by["1N3"]).toBe("servotronic");
    expect(by["D38"]).toBe("4-cyl. turbo dies. eng. 1.6 l/77 kW (4V), TDI, common rail");
    expect(by["PNB"]).toBe("Navigation system plus (RNS-E) with MMI operating logic");
    expect(by["TF3"]).toBe("4-cylinder diesel engine 1.6 l unit 03L.1");
    expect(by["U2A"]).toBe("Instrument cluster with km/h display, radio-controlled");
    expect(by["UG3"]).toBe("ESP with electronic limited slip differential");
    expect(by["WFK"]).toBe("Pro Line for the Netherlands");
    expect(by["4C2"]).toBe("2 swivel seats with armrests, movable, in 2nd row of");
    expect(by["8GV"]).toBe("Alternator 180 A");
    expect(by["8IT"]).toBe("LED headlamps with LED separate daytime running light");
    expect(by["8QJ"]).toBe("2 remote control folding keys");
    expect(by["7B3"]).toBe("12-V outlet(s)");
    expect(by["7RE"]).toBe("SD card (Western Europe)");
    expect(by["PI4"]).toBe('"Nivelles" 7J x 17, Black, diamond-turned surface,');
    expect(by["RCB"]).toBe("Large navigation system M&I (Media & Internet package)");
    expect(by["DE5"]).toBe("4-cylinder diesel engine 2.0 l TDI, 140 kW");
    expect(by["E0A"]).toBe("No special edition");
    expect(by["SA0"]).toBe("Model update, week 45");
    expect(by["TR1"]).toBe("4-cylinder diesel engine 2.0 l");
    expect(by["PXF"]).toBe("LED headlamps for vehicles with rear wing doors");
    expect(by["QA1"]).toBe("1 child seat (integrated into the seat and folding), in 2nd");
    expect(by["YOS"]).toBe("Preparation for We Connect and We Connect Plus");
  });

  it("latviskās grupu sadaļas rindas («ESPImobilaizers») nekļūst par kodiem", () => {
    expect(by["ESP"]).toBeUndefined();
    expect(by["WE0"]).toBeUndefined();
    const quattro = parseCarverticalFunctionList(["Funkciju saraksts", "1X2Audi A4QUATTRO drive"].join("\n"));
    expect(quattro.map((r) => `${r.code} ${r.description}`)).toEqual(["1X2 Audi A4QUATTRO drive"]);
    expect(rows.some((r) => /[āēīūčģķļņšž]/i.test(r.description))).toBe(false);
  });
});

describe("parseFactoryEquipmentPaste", () => {
  it("reads VW PR codes with English then Latvian lines", () => {
    const text = `Funkciju saraksts
Informācija saņemta no ražotāja

0D1
Cab doors
Kabīnes durvis
0E1
Short wheelbase
Īsa riteņu bāze
DS2
4-cyl. diesel engine 2.0 l/55 kW TDI
Dzinēja tips: Četru cilindru 2,0 l dīzeļdzinējs
G0C
5-speed manual transmission
5 pakāpju manuālā pārnesumkārba
HN5
All-season tires 205/55 R16 94T
Transportlīdzeklis ir aprīkots ar visu sezonu riepām
X10
Equipment options subset for Central Europe
Centrāleiropai pielāgota aprīkojuma iespēju apakškopa`;
    const rows = parseFactoryEquipmentPaste(text);
    expect(rows.length).toBeGreaterThanOrEqual(6);
    expect(rows.find((r) => r.code === "0D1")?.description).toMatch(/Kabīnes durvis/i);
    expect(rows.find((r) => r.code === "DS2")?.description).toMatch(/dīzeļ/i);
    expect(rows.find((r) => r.code === "G0C")?.description).toMatch(/manuāl/i);
  });

  it("reads LastVIN Mercedes Code/Description table", () => {
    const text = `LastVIN.com
Mercedes-Benz VIN Decoder
FIN	WDD2042011F567789
Model	C 200 CDI

Code	Description
000A	FABRIC
423	5-SPEED AUTOMATIC TRANSMISSION
440	TEMPOMAT (CRUISE CONTROL)
873	SEAT HEATER FOR LEFT AND RIGHT FRONT SEATS
L	LEFT-HAND STEERING
M651	R4-DIESEL ENGINE M651`;
    const rows = parseFactoryEquipmentPaste(text);
    expect(rows.find((r) => r.code === "000A")?.description).toMatch(/FABRIC/i);
    expect(rows.find((r) => r.code === "423")?.description).toMatch(/AUTOMATIC/i);
    expect(rows.find((r) => r.code === "M651")?.description).toMatch(/DIESEL/i);
    expect(looksLikeFactoryEquipmentPaste(text)).toBe(false);
  });

  it("reads BMW glued OEMNAVIGATIONS option codes", () => {
    const text = `Optional Equipment (Ex Works)
01CASelection of COP-relevant vehicles
0205Automatic transmission
0255Sports leather steering wheel
02W1BMW LA wheel, multi spoke 454
0402Panorama glass roof
0508Park Distance Control (PDC)
0609Navigation system Professional`;
    const rows = parseFactoryEquipmentPaste(text);
    expect(rows.find((r) => r.code === "0205")?.description).toMatch(/Automatic transmission/i);
    expect(rows.find((r) => r.code === "0402")?.description).toMatch(/Panorama/i);
    expect(rows.find((r) => r.code === "02W1")?.description).toMatch(/multi spoke/i);
  });

  it("reads BMW S-code equipment lists", () => {
    const text = `Comfort and interior equipment
S402	Panorama glass roof
S418	Luggage compartment package
S494	Seat heating driver/passenger
S609	Navigation system Professional
SA105	105 Ah AGM battery
S7A2	Innovation pack II`;
    const rows = parseFactoryEquipmentPaste(text);
    expect(rows.find((r) => r.code === "S402")?.description).toMatch(/Panorama/i);
    expect(rows.find((r) => r.code === "SA105")?.description).toMatch(/AGM/i);
    expect(rows.find((r) => r.code === "S7A2")?.description).toMatch(/Innovation/i);
  });

  it("merges parsed equipment into Copilot actions when the model skipped the table", () => {
    const message = `Optional Equipment (Ex Works)
0205Automatic transmission
0402Panorama glass roof
0508Park Distance Control (PDC)
0609Navigation system Professional
0255Sports leather steering wheel
0322Comfort access
0494Seat heating driver/passenger
0552Adaptive LED headlight`;
    const merged = mergeFactoryEquipmentIntoCopilotActions(
      [
        {
          type: "append_raw",
          source: "auto_records",
          text: "ignorē šo",
          confidence: "low",
        },
      ],
      message,
    );
    const dealer = merged.find((a) => a.type === "set_dealer_vehicle_info");
    expect(dealer?.type).toBe("set_dealer_vehicle_info");
    if (dealer?.type === "set_dealer_vehicle_info") {
      expect(dealer.equipment?.length).toBeGreaterThanOrEqual(8);
      expect(dealer.override).toBe(true);
    }
  });
});
