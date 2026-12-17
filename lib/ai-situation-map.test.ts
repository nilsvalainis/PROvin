/**
 * SITUĀCIJAS KARTE (17.12.2026, 2. daļa): deterministiska kopaina no pasūtījuma datiem.
 * Fiksēti reāla tipa konteksti bez personas datiem; nekādu AI izsaukumu.
 */
import { describe, expect, it } from "vitest";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import {
  SITUATION_MAP_HEADER,
  SITUATION_MAP_MAX_CHARS,
  buildSituationMap,
} from "@/lib/ai-situation-map";

const NOW = new Date(Date.UTC(2026, 11, 17));

/** Opel Vivaro: SI 2011 -> DE servisi 2014-2018 -> LV neregistrēts, pārdod autoplacis. */
function vivaroBlocks() {
  const b = createDefaultSourceBlocks();
  b.csdd = {
    ...b.csdd,
    makeModel: "OPEL VIVARO",
    modelYear: "2011",
    comments: "Nav piemērojams - auto nav reģistrēts LV.",
  };
  b.carvertical = {
    ...b.carvertical,
    comments: "Pirmā reģistrācija Slovēnijā 2011. gadā.",
    serviceHistory: [{ date: "14.06.2011", odometer: "20", country: "Slovēnija" }],
  };
  b.auto_records = {
    ...b.auto_records,
    serviceHistory: [
      { date: "12.03.2014", odometer: "98 000", country: "Vācija" },
      { date: "20.04.2016", odometer: "151 000", country: "Vācija" },
      { date: "05.09.2018", odometer: "204 000", country: "Vācija" },
    ],
  };
  b.listing_analysis = {
    ...b.listing_analysis,
    extraSellerName: "Autoplacis (Rīga)",
    listingPasteRaw: "Pārdod autoplacis. Opel Vivaro 2.0 CDTI, tikko ievests no Vācijas, nav reģistrēts LV.",
  };
  return b;
}

/** BMW 530d: LV reģistrēts 2015 kopš jauna, privātpersona. */
function bmwBlocks() {
  const b = createDefaultSourceBlocks();
  b.csdd = {
    ...b.csdd,
    makeModel: "BMW 530D",
    modelYear: "2015",
    registrationNumber: "AB1234",
    firstRegistration: "2015-04-10",
    ownerCountLatvia: "1",
    registrationStatus: "Reģistrēts",
    ownerRegistrationEvents: [{ date: "10.04.2015", label: "Pirmā reģistrācija Latvijā" }],
    mileageHistory: [
      { date: "10.04.2017", odometer: "61000", country: "Latvija" },
      { date: "12.04.2019", odometer: "118000", country: "Latvija" },
      { date: "15.04.2021", odometer: "171000", country: "Latvija" },
      { date: "20.04.2023", odometer: "220000", country: "Latvija" },
      { date: "22.04.2025", odometer: "262000", country: "Latvija" },
    ],
  };
  b.listing_analysis = {
    ...b.listing_analysis,
    listingPasteRaw: "Pārdod privātpersona, pirmais īpašnieks, auto pirkts jauns Latvijā.",
  };
  return b;
}

/** Jauns auto ar garantiju (1. reģ. 2025, LV kopš jauna, salons). */
function newCarBlocks() {
  const b = createDefaultSourceBlocks();
  b.csdd = {
    ...b.csdd,
    makeModel: "SKODA OCTAVIA",
    modelYear: "2025",
    registrationNumber: "NX7777",
    firstRegistration: "2025-06-02",
    ownerCountLatvia: "1",
    registrationStatus: "Reģistrēts",
    ownerRegistrationEvents: [{ date: "02.06.2025", label: "Pirmā reģistrācija Latvijā" }],
    mileageHistory: [{ date: "02.06.2025", odometer: "15", country: "Latvija" }],
  };
  return b;
}

describe("buildSituationMap", () => {
  it("Opel Vivaro: valstu ķēde SI -> DE, LV neregistrēts, autoplacis = starpnieku ķēde", () => {
    const map = buildSituationMap({ vin: "W0LJ7AHA0BV000001", sourceBlocks: vivaroBlocks() }, { now: NOW });
    expect(map.countryChain.map((s) => s.iso)).toEqual(["SI", "DE"]);
    expect(map.countryChain[1]).toMatchObject({ fromYear: 2014, toYear: 2018 });
    expect(map.lvStatus).toBe("unregistered");
    expect(map.sellerType).toBe("dealer");
    expect(map.intermediaryImport).toBe(true);
    expect(map.clientKind).toBe("private");
    expect(map.warranty).toBe("not_relevant");
    expect(map.gaps).toContainEqual({ fromYear: 2018, toYear: null });
    expect(map.text).toContain(SITUATION_MAP_HEADER);
    expect(map.text).toMatch(/Slovēnija 2011.*->.*Vācija 2014-2018 \(serviss\)/);
    expect(map.text).toContain("LV: nav reģistrēts");
    expect(map.text).toMatch(/starpnieku ķēde: JĀ/);
    expect(map.text).toMatch(/pārdevējam par to nejautāt/);
    expect(map.text).toMatch(/2011-2014 bez ierakstiem; pēc 2018 ierakstu nav/);
    expect(map.text.length).toBeLessThanOrEqual(SITUATION_MAP_MAX_CHARS);
  });

  it("BMW 530d: LV kopš jauna 2015, privātpersona - nav starpnieku ķēdes", () => {
    const map = buildSituationMap({ vin: "WBAJA00000G000001", sourceBlocks: bmwBlocks() }, { now: NOW });
    expect(map.lvStatus).toBe("registered");
    expect(map.lvSinceNew).toBe(true);
    expect(map.sellerType).toBe("private");
    expect(map.intermediaryImport).toBe(false);
    expect(map.countryChain.map((s) => s.iso)).toEqual(["LV"]);
    expect(map.firstRegYear).toBe(2015);
    expect(map.warranty).toBe("not_relevant");
    expect(map.text).toMatch(/LV: reģistrēts kopš jauna/);
    expect(map.text).toMatch(/var zināt vēsturi kopš jauna/);
    expect(map.text).not.toMatch(/starpnieku ķēde: JĀ/);
    // Ik pēc 2 gadiem (TA ritms) nav datu robs.
    expect(map.gaps).toEqual([]);
    expect(map.text.length).toBeLessThanOrEqual(SITUATION_MAP_MAX_CHARS);
  });

  it("jauns auto: garantija tikai «iespējama - pārbaudīt dokumentos», bez apgalvojuma «spēkā»", () => {
    const map = buildSituationMap({ vin: "TMBJJ0000S0000001", sourceBlocks: newCarBlocks() }, { now: NOW });
    expect(map.ageMonths).toBeLessThan(24);
    expect(map.warranty).toBe("possible");
    expect(map.text).toMatch(/garantija iespējama - pārbaudīt dokumentos/);
    expect(map.text).not.toMatch(/spēkā/);
    expect(map.intermediaryImport).toBe(false);
    expect(map.sellerType).toBe("unknown");
    expect(map.text).toMatch(/nepieņemt, ka pārdevējs zina vēsturi/);
  });

  it("B2B pasūtījums: klients ir partneris; B2B uzņēmuma nosaukums nepadara pārdevēju par tirgotāju", () => {
    const map = buildSituationMap(
      {
        vin: "WBAJA00000G000001",
        notes: "B2B dealer · partner_id=p_test · partner_company=SIA Testa Auto · lot=L1 · checkout_line=dealer",
        sourceBlocks: bmwBlocks(),
      },
      { now: NOW },
    );
    expect(map.clientKind).toBe("b2b");
    expect(map.text).toMatch(/Klients: B2B partneris/);
    expect(map.sellerType).toBe("private");
    expect(map.text).not.toContain("Testa Auto");
  });

  it("tirdzniecības reģistrā ievietots auto = tirgotājs", () => {
    const b = bmwBlocks();
    b.listing_analysis = { ...b.listing_analysis, listingPasteRaw: "" };
    b.csdd = { ...b.csdd, rawUnprocessedData: "Tirdzniecības reģistra statuss: Ir ievietots" };
    const map = buildSituationMap({ vin: null, sourceBlocks: b }, { now: NOW });
    expect(map.sellerType).toBe("dealer");
    expect(map.intermediaryImport).toBe(false);
  });

  it("prod forma (Vivaro): SI tikai CarVertical laikposmā, CSDD tukšs, sludinājumā «Latvijā nav ekspl.»", () => {
    const b = createDefaultSourceBlocks();
    b.carvertical = {
      ...b.carvertical,
      vehicleHistoryTimeline: [
        { date: "01.09.2011", country: "", description: "Ražots" },
        { date: "01.12.2011", country: "Slovēnija", description: "Pirmā reģistrācija" },
      ],
    };
    b.auto_records = {
      ...b.auto_records,
      serviceHistory: [
        { date: "14.03.2014", odometer: "98 000", country: "Vācija" },
        { date: "08.08.2018", odometer: "204 000", country: "Vācija" },
      ],
    };
    b.listing_analysis = {
      ...b.listing_analysis,
      listingPasteRaw: "Latvijā nav ekspl. Iespējams līzings un maiņa. Paņemsim Jūsu veco automašīnu kā pirmo iemaksu.",
      aiContextRaw: "CSDD reģistrā šis VIN nav atrasts. Pārdevējs piedāvā līzingu un maiņu (visticamāk tirgotājs).",
    };
    const map = buildSituationMap({ vin: null, sourceBlocks: b }, { now: NOW });
    expect(map.countryChain.map((s) => s.iso)).toEqual(["SI", "DE"]);
    expect(map.countryChain[0]!.kinds).toContain("1. reģ.");
    expect(map.firstRegYear).toBe(2011);
    expect(map.lvStatus).toBe("unregistered");
    expect(map.sellerType).toBe("dealer");
    expect(map.intermediaryImport).toBe(true);
  });

  it("negadījuma datums (LTAB) ir datēts ieraksts - robs līdz tam, ne «pēc 2015 ierakstu nav»", () => {
    const b = newCarBlocks();
    b.csdd = { ...b.csdd, firstRegistration: "2015-10-09", mileageHistory: [] };
    b.ltab = { ...b.ltab, rows: [{ incidentNo: "Latvija", csngDate: "08.07.2024", lossAmount: "" }] };
    const map = buildSituationMap({ vin: null, sourceBlocks: b }, { now: NOW });
    expect(map.text).toMatch(/2015-2024 bez ierakstiem/);
    expect(map.text).not.toMatch(/pēc 2015 ierakstu nav/);
  });

  it("regresija (prod BMW 530d): CSDD 1. reģ. + ārvalstu ieraksti -> NAV «kopš jauna», ievests no DE ~2023", () => {
    const b = createDefaultSourceBlocks();
    b.csdd = {
      ...b.csdd,
      makeModel: "BMW 530D",
      registrationNumber: "AB1234",
      firstRegistration: "2015-10-09",
      registrationStatus: "Reģistrēts",
    };
    // Oficiālā dīlera (OE Service History) ieraksti ar valsti.
    b.auto_records = {
      ...b.auto_records,
      serviceHistory: [
        { date: "02.11.2016", odometer: "41 000", country: "Vācija" },
        { date: "25.06.2020", odometer: "194 181", country: "Vācija" },
        { date: "02.06.2022", odometer: "204 063", country: "" },
      ],
    };
    b.carvertical = {
      ...b.carvertical,
      serviceHistory: [
        { date: "01.05.2023", odometer: "230 000", country: "Vācija" },
        { date: "01.08.2023", odometer: "215 078", country: "Latvija" },
        { date: "01.09.2024", odometer: "244 636", country: "Latvija" },
      ],
    };
    const map = buildSituationMap({ vin: null, sourceBlocks: b }, { now: NOW });
    expect(map.lvSinceNew).toBe(false);
    expect(map.countryChain.map((s) => s.iso)).toEqual(["DE", "LV"]);
    expect(map.countryChain[0]).toMatchObject({ fromYear: 2016, toYear: 2023 });
    expect(map.importedFromLv).toBe("Vācija");
    expect(map.lvFirstRegDate).toBe("08.2023");
    expect(map.text).toMatch(/LV: reģistrēts; ievests no Vācijas ~2023 \(pirmais LV ieraksts 08\.2023\)/);
    expect(map.text).not.toMatch(/kopš jauna/);
  });

  it("CSDD 1. reģ. bez LV apstiprinājuma un bez ārvalstu ierakstiem: nav «kopš jauna», valsts nav pierādīta", () => {
    const b = createDefaultSourceBlocks();
    b.csdd = { ...b.csdd, registrationNumber: "AB1234", firstRegistration: "2015-10-09", registrationStatus: "Reģistrēts" };
    const map = buildSituationMap({ vin: null, sourceBlocks: b }, { now: NOW });
    expect(map.lvSinceNew).toBe(false);
    expect(map.text).not.toMatch(/kopš jauna/);
    expect(map.text).toMatch(/pirmās LV reģ\. datums nav zināms \(1\. reģ\. 09\.10\.2015 var būt ārvalstīs\)/);
    expect(map.text).not.toMatch(/Latvija 2015 \(1\. reģ\.\)/);
  });

  it("tukšs pasūtījums: karte nekrīt, viss «nav zināms»", () => {
    const map = buildSituationMap({ vin: null, sourceBlocks: createDefaultSourceBlocks() }, { now: NOW });
    expect(map.lvStatus).toBe("unknown");
    expect(map.ageMonths).toBeNull();
    expect(map.text).toMatch(/LV: statuss nav zināms/);
    expect(map.text.length).toBeLessThanOrEqual(SITUATION_MAP_MAX_CHARS);
  });
});
