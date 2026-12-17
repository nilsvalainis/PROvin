/**
 * 17.12.2026 KRITISKA KĻŪDA: auto pēc NUMURU SALĪDZINĀŠANAS (Latvijā vēl nav reģistrēts) e.csdd ir atrodams
 * («Reģistrācijas statuss: nav reģistrēts» + tehniskie dati + «Nobraukums ārvalstīs»), bet relejs teica «neatrada».
 * Fiksēts paraugs pēc ekrāna (Opel Vivaro 2012), bez personas datiem.
 */
import { describe, expect, it } from "vitest";
import { createDefaultSourceBlocks, emptyCsddFields } from "@/lib/admin-source-blocks";
import { buildSituationMap } from "@/lib/ai-situation-map";
import { applyCsddPasteToForm, parseCsddPaste } from "@/lib/csdd-paste-parse";
import {
  CSDD_STATUS_NOT_REGISTERED_NUMBERS_COMPARED,
  buildCsddRegistrySignalFactLines,
  parseCsddRegistrySignals,
} from "@/lib/csdd-registry-signals";
import { csddHasLatvianRegistryRecord } from "@/lib/owner-count-synthesis";
import {
  classifySnapshot,
  extractTadatiText,
  formatTadatiPanels,
} from "@/relay/provin-ecsdd/lib/ecsdd-page.mjs";

/** Lapas innerText (debug snapshot forma, viena rinda) - tieši tā, ko relejs 17.12 uzskatīja par «neatrasts». */
const SNAP_TEXT =
  " e-CSDD LV *** N Sākums Tehniskā apskate Tehniskās apskates dati Informācija Noteikumi Pakalpojuma apraksts Jautājumiem/Atsauksmēm " +
  "Latvijā reģistrēto transportlīdzekļu pēdējās tehniskās apskates rezultāti Tehniskie dati Reģistrācijas statuss: nav reģistrēts " +
  "Marka, modelis: OPEL VIVARO Izgatavošanas gads: 2012 Emisiju standarts: Euro 5 B Odometra rādījums: 266163 CO2: 202 CO2 NEDC: 202 " +
  "Degvielas veids: Dīzeļdegviela Motora maksimālā jauda (kW): 84 Motora tilpums (cm3): 1995 Pilna masa (kg): 2870 Pašmasa (kg): 2038 " +
  "Būtiski bojājumi CSNg Nobraukums ārvalstīs Transportlīdzekļa ekspluatācijas nodoklis Informācija sagatavota elektroniski " +
  "17.12.2026 11:24:24 no CSDD transportlīdzekļu un to vadītāju valsts nozīmes reģistra. Atgriezties Tehniskais atbalsts ";

/** Akordeoni, kā tos savāc `collectTadatiPanels` (arī aizvērtie). */
const PANELS = [
  {
    title: "Tehniskie dati",
    rows: [
      ["Reģistrācijas statuss:", "nav reģistrēts"],
      ["Marka, modelis:", "OPEL VIVARO"],
      ["Izgatavošanas gads:", "2012"],
      ["Emisiju standarts:", "Euro 5 B"],
      ["Odometra rādījums:", "266163"],
      ["CO2:", "202"],
      ["CO2 NEDC:", "202"],
      ["Degvielas veids:", "Dīzeļdegviela"],
      ["Motora maksimālā jauda (kW):", "84"],
      ["Motora tilpums (cm3):", "1995"],
      ["Pilna masa (kg):", "2870"],
      ["Pašmasa (kg):", "2038"],
    ],
  },
  { title: "Būtiski bojājumi CSNg", rows: [["Informācija no policijas:", "Nav"], ["Informācija no apdrošinātājiem:", "Nav"]] },
  { title: "Nobraukums ārvalstīs", rows: [["Datums", "Nobraukums", "Valsts"], ["10.04.2024", "254062", "VĀCIJA"]] },
  { title: "Transportlīdzekļa ekspluatācijas nodoklis", rows: [["Maksājums par tekošo gadu nav veikts"], ["Nodoklis:", "0.00 EUR"]] },
];
const FOOTER = "Informācija sagatavota elektroniski 17.12.2026 11:24:24 no CSDD transportlīdzekļu un to vadītāju valsts nozīmes reģistra.";

describe("e.csdd relejs: nereģistrēts auto (numuru salīdzināšana)", () => {
  it("«nav reģistrēts» ar tehniskajiem datiem = atrasts, nevis neatrasts", () => {
    const snap = { host: "e.csdd.lv", text: SNAP_TEXT, buttons: [], links: [{ text: "", href: "/?action=logout" }] };
    expect(classifySnapshot(snap, { submitted: true })).toBe("tadati_result");
    // Tīrs «neatrasts» paliek neatrasts.
    expect(classifySnapshot({ host: "e.csdd.lv", text: "Transportlīdzeklis nav atrasts", buttons: [{ text: "Iziet" }] }, { submitted: true })).toBe(
      "tadati_not_found",
    );
  });

  it("akordeoni -> raw: pamatdati, CSNg, ārvalstu nobraukums; ekspluatācijas nodokli neņem", () => {
    const raw = formatTadatiPanels(PANELS, FOOTER);
    expect(raw).toContain("Reģistrācijas statuss:\tnav reģistrēts");
    expect(raw).toContain("Marka, modelis:\tOPEL VIVARO");
    expect(raw).toContain("Odometra rādījums:\t266163");
    expect(raw).toContain("Nobraukums ārvalstīs\nDatums\tNobraukums\tValsts\n10.04.2024\t254062\tVĀCIJA");
    expect(raw).toContain("Informācija no policijas:\tNav");
    expect(raw).toContain("Transportlīdzekļa ekspluatācijas nodoklis");
    expect(raw).not.toMatch(/Maksājums par tekošo gadu|0\.00 EUR/);
    // Reģistrētam auto nodokļa rindas paliek.
    const reg = formatTadatiPanels(
      [{ ...PANELS[0], rows: [["Reģistrācijas statuss:", "reģistrēts"], ...PANELS[0].rows.slice(1)] }, PANELS[3]],
      FOOTER,
    );
    expect(reg).toContain("Maksājums par tekošo gadu nav veikts");
  });

  it("rezerves ceļš (innerText): «Reģistrācijas statuss» netiek nogriezts, nodokļa rindas izmestas", () => {
    const text = [
      "e-CSDD",
      "Latvijā reģistrēto transportlīdzekļu pēdējās tehniskās apskates rezultāti",
      "Tehniskie dati",
      "Reģistrācijas statuss: nav reģistrēts",
      "Marka, modelis: OPEL VIVARO",
      "Nobraukums ārvalstīs",
      "10.04.2024\t254062\tVĀCIJA",
      "Transportlīdzekļa ekspluatācijas nodoklis",
      "Maksājums par tekošo gadu nav veikts",
      "Informācija sagatavota elektroniski 17.12.2026 11:24:24",
      "",
      "Tehniskais atbalsts",
      "Darbadienās",
    ].join("\n");
    const raw = extractTadatiText(text);
    expect(raw.startsWith("Tehniskie dati\nReģistrācijas statuss: nav reģistrēts")).toBe(true);
    expect(raw).toContain("10.04.2024\t254062\tVĀCIJA");
    expect(raw).not.toContain("Maksājums par tekošo gadu");
    expect(raw).toContain("Informācija sagatavota elektroniski 17.12.2026");
  });
});

describe("CSDD bloks: nereģistrēts auto pēc numuru salīdzināšanas", () => {
  const raw = formatTadatiPanels(PANELS, FOOTER);
  const form = applyCsddPasteToForm({ ...emptyCsddFields(), roadTaxEur: "150" }, raw, parseCsddPaste(raw));

  it("pamatdati, statuss ar paskaidrojumu, odometrs; nodoklis tukšs", () => {
    expect(form).toMatchObject({
      makeModel: "OPEL VIVARO",
      modelYear: "2012",
      emissionStandard: "Euro 5 B",
      fuelType: "Dīzeļdegviela",
      enginePowerKw: "84",
      engineDisplacementCm3: "1995",
      grossMassKg: "2870",
      curbMassKg: "2038",
      registrationStatus: CSDD_STATUS_NOT_REGISTERED_NUMBERS_COMPARED,
      roadTaxEur: "",
    });
    expect(form.prevInspectionBlock.odometer).toBe("266163");
    expect(form.registrationNumber).toBe("");
  });

  it("ārvalstu nobraukums nonāk nobraukuma vēsturē ar valsti (ne Latvija)", () => {
    expect(form.mileageHistory).toEqual([{ date: "10.04.2024", odometer: "254062", country: "VĀCIJA" }]);
  });

  it("nav LV reģistra ieraksta; signāli: nav reģistrēts + numuru salīdzināšana, CSNg nav, nodoklis nav aktuāls", () => {
    expect(csddHasLatvianRegistryRecord(form)).toBe(false);
    const s = parseCsddRegistrySignals(form, Date.UTC(2026, 11, 17));
    expect(s.status.notRegistered).toBe(true);
    expect(s.roadTax.state).toBe("unknown");
    expect(s.csngPolice.state).toBe("none");
    const lines = buildCsddRegistrySignalFactLines(form, Date.UTC(2026, 11, 17)).join("\n");
    expect(lines).toMatch(/numuru salīdzināšana veikta/);
    expect(lines).not.toMatch(/nodoklis: par tekošo gadu NAV samaksāts/);
  });

  it("situācijas karte: LV nav reģistrēts, bet numuri salīdzināti; Vācija valstu ķēdē", () => {
    const b = createDefaultSourceBlocks();
    b.csdd = form;
    const map = buildSituationMap({ vin: "W0LJ7AHA0BV000001", sourceBlocks: b }, { now: new Date(Date.UTC(2026, 11, 17)) });
    expect(map.lvStatus).toBe("unregistered");
    expect(map.lvNumbersCompared).toBe(true);
    expect(map.countryChain.map((c) => c.iso)).toContain("DE");
    expect(map.text).toMatch(/LV: nav reģistrēts, bet CSDD numuru salīdzināšana veikta/);
  });
});
