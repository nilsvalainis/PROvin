import { describe, expect, it } from "vitest";
import { emptyAutoRecordsBlock, type AutoRecordsBlockState } from "@/lib/admin-source-blocks";
import {
  oilIntervalNotesWithRequiredNotes,
  oilExceededIntervalsForBlock,
  resolveOilIntervalOem,
} from "@/lib/oil-change-interval-chart";
import { emptyOutvinDealerReport, emptyOutvinVehicleInfo } from "@/lib/outvin-dealer-types";
import {
  OIL_NOT_SKIPPED_NOTE,
  ensureOilIntervalNotes,
  isGenericDealerRecordWork,
  oilAfterLastChangeNote,
  oilGenericRecordsNote,
  oilPossibleChangeNote,
  oilTextClaimsExceeded,
  replaceOilStepWordingLv,
  type OilNoteLang,
} from "@/lib/oil-interval-dealer-notes";
import { dropContextExemptFlags, isOilRequiredNoteSentence } from "@/lib/fact-check-context";
import { formatOilStepRangeFactLine, formatOilStepRangeShortLv, buildOilChangeIntervalSeries } from "@/lib/oil-change-intervals";

/**
 * Anonimizēta struktūra no 26.11.2026 pasūtījuma (BMW 330d, M57 D30, OEM 30 000 km / 24 mēn.):
 * 3 dzinēja eļļas maiņas, otrais solis 82 952 km / 48 mēn. (Datu iztrūkums), starp tām
 * trīs „Apkope” ieraksti bez darbu saraksta.
 */
function bmwBlock(notes: string): AutoRecordsBlockState {
  const row = (date: string, odometer: string, works: string) => ({ date, odometer, location: "", works });
  return {
    ...emptyAutoRecordsBlock(),
    oilChangeIntervalNotes: notes,
    serviceWorks: [
      row("07.04.2017", "253161", "Stūres rata centrālā uzlika"),
      row("30.01.2015", "192284", "Apkope"),
      row("26.09.2014", "188120", "Apkope"),
      row("02.02.2011", "134643", "Eļļas separators / Motoreļļa SAE 5W-30 Longlife-04 / Eļļas filtra komplekts"),
      row("16.07.2010", "122451", "Apkope"),
      row("30.05.2008", "89930", "Labais miglas lukturis"),
      row("13.02.2008", "81531", "Apkope"),
      row("07.02.2008", "81531", "Degvielas atplūdes caurule / Sprausla"),
      row("16.07.2007", "68778", "Vējstikls"),
      row("27.02.2007", "55307", "Apkope"),
      row("05.02.2007", "51691", "Motoreļļa SAE 5W-30 Longlife-04 / Eļļas filtra komplekts"),
      row("16.02.2006", "33138", "Motoreļļa SAE 0W-40 Longlife-04 / Eļļas filtra komplekts"),
      row("01.11.2005", "25241", "Dzesēšanas papildventilators"),
      row("29.10.2004", "3", "Apkope"),
    ],
  };
}

const BMW_NOTES_SCREENSHOT =
  "Ražotāja intervāls: līdz 30 000 km / 24 mēn. (M57 D30).<br><br><strong>Eļļas maiņu regularitāte</strong><br>Dīlera vēsturē fiksētas 3 dzinēja eļļas maiņas. Pirmais fiksētais intervāls (18 553 km un aptuveni 12 mēneši) iekļaujas ražotāja maksimālajā intervālā. Otrais fiksētais intervāls dīlera datubāzē, starp 2007. gada februāri un 2011. gada februāri, ir 82 952 km un 48 mēneši, kas pārsniedz ražotāja pieļauto robežu.&nbsp;<br><br><strong>Pēdējā fiksētā eļļas maiņa</strong><br>Pēdējā dzinēja eļļas maiņa pie oficiālā dīlera reģistrēta 02.02.2011 ar nobraukumu 134 643 km.";

const GENERIC_LV =
  "Šajā periodā ir arī dīlera ieraksti bez detalizēta darbu apraksta (27.02.2007, 13.02.2008, 16.07.2010) - tie teorētiski var liecināt par eļļas maiņu, taču ierakstos tas nav apstiprināts.";

const count = (hay: string, needle: string) => hay.split(needle).length - 1;

/** Anonimizēta #1291 struktūra: 8 eļļas maiņas, vairāki pārsniegti intervāli ar „Apkope” ierakstiem. */
function eightChangesBlock(notes: string): AutoRecordsBlockState {
  const row = (date: string, odometer: string, works: string) => ({ date, odometer, location: "", works });
  const oil = "Motoreļļa SAE 5W-30 Longlife-04 / Eļļas filtra komplekts";
  return {
    ...emptyAutoRecordsBlock(),
    oilChangeIntervalNotes: notes,
    serviceWorks: [
      row("10.01.2006", "20000", oil),
      row("10.01.2007", "45000", oil),
      row("10.01.2008", "70000", oil),
      row("10.03.2011", "130000", oil),
      row("24.10.2012", "150000", "Apkope"),
      row("10.01.2013", "165000", oil),
      row("04.04.2014", "180000", "Serviss"),
      row("10.06.2016", "215000", oil),
      row("10.06.2017", "240000", oil),
      row("10.06.2018", "265000", oil),
    ],
  };
}

const EIGHT_NOTES =
  "Ražotāja intervāls: 30 000 km / 24 mēn. (M57 D30).<br><br><strong>Eļļas maiņu regularitāte</strong><br>Fiksētas 8 dzinēja eļļas maiņas. Nobraukuma soļi ir 25 000-60 000 km. Intervāls starp 10.01.2008 un 10.03.2011 ir 60 000 km un 38 mēneši, kas pārsniedz ražotāja intervālu.<br><br>Arī soļi 2011-2013 un 2014-2016 pārsniedz ražotāja intervālu.<br><br><strong>Pēdējā fiksētā eļļas maiņa</strong><br>10.06.2018, 265 000 km.";

const NOTES_PARA = (lang: OilNoteLang, dates: string[], periods: number) =>
  `${OIL_NOT_SKIPPED_NOTE[lang]} ${oilGenericRecordsNote(lang, dates, periods)}`;

describe("eļļas intervāla piebildes (Nils 26.11.2026, #1291 labojumi)", () => {
  it("BMW pasūtījums: pārsniegtais intervāls ar 3 vispārīgiem ierakstiem", () => {
    const intervals = oilExceededIntervalsForBlock(bmwBlock(BMW_NOTES_SCREENSHOT));
    expect(intervals).toEqual([
      { fromDate: "05.02.2007", toDate: "02.02.2011", genericDates: ["27.02.2007", "13.02.2008", "16.07.2010"] },
    ]);
  });

  it("viens periods: abas piebildes vienreiz, tieši aiz pārsnieguma teikuma tajā pašā rindkopā (29.12)", () => {
    const out = oilIntervalNotesWithRequiredNotes(bmwBlock(BMW_NOTES_SCREENSHOT), BMW_NOTES_SCREENSHOT, "lv");
    expect(out).toContain(
      `kas pārsniedz ražotāja pieļauto robežu. ${OIL_NOT_SKIPPED_NOTE.lv} ${GENERIC_LV}<br><br><strong>Pēdējā fiksētā eļļas maiņa</strong>`,
    );
    expect(count(out, OIL_NOT_SKIPPED_NOTE.lv)).toBe(1);
    expect(count(out, "bez detalizēta darbu apraksta")).toBe(1);
    expect(out).not.toMatch(/eksperts|pirkt|nepirkt|slēdzien|verdikt/i);
  });

  it("vairāki periodi: 2. piebilde VIENREIZ ar visiem datumiem, «Šajos periodos»; 1. piebilde vienreiz", () => {
    const block = eightChangesBlock(EIGHT_NOTES);
    const iv = oilExceededIntervalsForBlock(block);
    expect(iv.filter((x) => x.genericDates.length > 0).length).toBe(2);
    const out = oilIntervalNotesWithRequiredNotes(block, EIGHT_NOTES, "lv");
    expect(count(out, OIL_NOT_SKIPPED_NOTE.lv)).toBe(1);
    expect(count(out, "bez detalizēta darbu apraksta")).toBe(1);
    expect(out).toContain(
      "Šajos periodos ir arī dīlera ieraksti bez detalizēta darbu apraksta (24.10.2012, 04.04.2014) - tie teorētiski var liecināt par eļļas maiņu, taču ierakstos tas nav apstiprināts.",
    );
    // Pēc pēdējās rindkopas par pārsniegumu, pirms „Pēdējā fiksētā eļļas maiņa”.
    expect(out).toContain(
      `2014-2016 pārsniedz ražotāja intervālu. ${NOTES_PARA("lv", ["24.10.2012", "04.04.2014"], 2)}<br><br><strong>Pēdējā`,
    );
    expect(out).not.toMatch(/(?<!\p{L})(?:sol(?:is|a|im|i|ī)|soļ(?:i|u|iem|us|os))(?!\p{L})/iu);
    expect(oilIntervalNotesWithRequiredNotes(block, out, "lv")).toBe(out);
  });

  it("vecais #1291 teksts ar atkārtotām piebildēm pie katra perioda -> sakārtots vienreiz", () => {
    const block = eightChangesBlock(EIGHT_NOTES);
    const oldNote1 = "Tas nenozīmē, ka eļļas maiņa nav veikta - tā var būt veikta neatkarīgā servisā, kas datus dīlera sistēmai nenodod.";
    const old2a = "Periodā 10.03.2011-10.01.2013 ir arī dīlera ieraksts bez detalizēta darbu apraksta (1: 24.10.2012) - uz eļļas maiņu teorētiski var norādīt arī tas, bet to nevaram apliecināt.";
    const old2b = "Periodā 10.01.2013-10.06.2016 ir arī dīlera ieraksts bez detalizēta darbu apraksta (1: 04.04.2014) - uz eļļas maiņu teorētiski var norādīt arī tas, bet to nevaram apliecināt.";
    const prod = EIGHT_NOTES.replace("kas pārsniedz ražotāja intervālu.<br>", `kas pārsniedz ražotāja intervālu. ${oldNote1} ${old2a} ${old2b}<br>`).replace(
      "2014-2016 pārsniedz ražotāja intervālu.",
      `2014-2016 pārsniedz ražotāja intervālu. ${oldNote1} ${old2b}`,
    );
    const out = oilIntervalNotesWithRequiredNotes(block, prod, "lv");
    expect(out).toBe(oilIntervalNotesWithRequiredNotes(block, EIGHT_NOTES, "lv"));
    expect(out).not.toContain("dīlera sistēmai nenodod");
    expect(out).not.toContain("Periodā ");
  });

  it("27.11: vecais «bet to nevaram apliecināt» -> jaunais bezpersoniskais, bez dublikāta", () => {
    const block = eightChangesBlock(EIGHT_NOTES);
    const fresh = oilIntervalNotesWithRequiredNotes(block, EIGHT_NOTES, "lv");
    const old = fresh.replace("taču ierakstos tas nav apstiprināts.", "bet to nevaram apliecināt.");
    expect(old).toContain("bet to nevaram apliecināt.");
    const out = oilIntervalNotesWithRequiredNotes(block, old, "lv");
    expect(out).toBe(fresh);
    expect(out).not.toMatch(/nevaram|mēs|mums/iu);
    expect(count(out, "bez detalizēta darbu apraksta")).toBe(1);
  });

  it("27.11: piebildes bez «mēs» visās valodās", () => {
    for (const n of [1, 2]) {
      const d = n === 1 ? ["24.10.2012"] : ["24.10.2012", "04.04.2014"];
      expect(oilGenericRecordsNote("lv", d, n)).not.toMatch(/nevaram|mēs|mums/iu);
      expect(oilGenericRecordsNote("en", d, n)).not.toMatch(/\bwe\b|\bus\b|\bour\b/i);
      expect(oilGenericRecordsNote("ru", d, n)).not.toMatch(/\bмы\b|\bнам\b|не можем/iu);
      expect(oilGenericRecordsNote("de", d, n)).not.toMatch(/\bwir\b|\buns\b|können wir/iu);
    }
    expect(oilGenericRecordsNote("en", ["a", "b"], 2)).toContain("may theoretically indicate an oil change, but the records do not confirm it.");
  });

  it("vienskaitlis: viens periods, viens ieraksts", () => {
    expect(oilGenericRecordsNote("lv", ["24.10.2012"], 1)).toBe(
      "Šajā periodā ir arī dīlera ieraksts bez detalizēta darbu apraksta (24.10.2012) - tas teorētiski var liecināt par eļļas maiņu, taču ierakstā tas nav apstiprināts.",
    );
  });

  it("vairāk par 4 datumiem -> skaits ar vārdu + datumi kompakti (17.12, 5. kārta)", () => {
    const d = ["01.01.2010", "01.02.2010", "01.03.2010", "01.04.2010", "01.05.2010"];
    // Nils 27.11: skaits ar vārdu, ne «(5)»; 17.12: datumi kompakti (mēnesis.gads), ne tikai skaits.
    expect(oilGenericRecordsNote("lv", d, 2)).toContain(
      "ir arī 5 dīlera ieraksti bez detalizēta darbu apraksta (01.2010, 02.2010, 03.2010, 04.2010, 05.2010) - tie",
    );
  });

  it("AI paša formulējums teikuma vidū skaitās kā 1. piebilde (nedublē), 2. piebildi pievieno", () => {
    const own = BMW_NOTES_SCREENSHOT.replace(
      "pieļauto robežu.",
      "pieļauto robežu, bet nenozīmē, ka eļļas maiņa netika veikta neatkarīgā servisā.",
    );
    const out = oilIntervalNotesWithRequiredNotes(bmwBlock(own), own, "lv");
    expect(out).not.toContain(OIL_NOT_SKIPPED_NOTE.lv);
    expect(out).toContain(`neatkarīgā servisā. ${GENERIC_LV}<br><br>`);
  });

  it("AI teikums bez neatkarīgā servisa («nepierāda, ka … netika veikta vispār») -> kanoniskā 1. piebilde tomēr ir", () => {
    const own = BMW_NOTES_SCREENSHOT.replace(
      "pieļauto robežu.",
      "pieļauto robežu, bet nepierāda, ka eļļas maiņa netika veikta vispār.",
    );
    const out = oilIntervalNotesWithRequiredNotes(bmwBlock(own), own, "lv");
    expect(out).toContain(`veikta vispār. ${OIL_NOT_SKIPPED_NOTE.lv} ${GENERIC_LV}<br><br>`);
  });

  it("bez pārsnieguma -> nav piebildes", () => {
    const block: AutoRecordsBlockState = {
      ...emptyAutoRecordsBlock(),
      serviceWorks: [
        { date: "10.01.2020", odometer: "10000", location: "", works: "Motoreļļa 5W-30, eļļas filtrs" },
        { date: "15.06.2020", odometer: "15000", location: "", works: "Apkope" },
        { date: "10.01.2021", odometer: "25000", location: "", works: "Motoreļļa 5W-30, eļļas filtrs" },
      ],
    };
    const text = "Ražotāja intervāls: 30 000 km / 24 mēn.\n\nIntervāls 15 000 km iekļaujas ražotāja intervālā.";
    expect(oilExceededIntervalsForBlock({ ...block, oilChangeIntervalNotes: text })).toEqual([]);
    expect(oilIntervalNotesWithRequiredNotes(block, text, "lv")).toBe(text);
  });

  it("pārsniegums bez vispārīgiem ierakstiem -> tikai 1. piebilde, tieši aiz pārsnieguma teikuma (vienkāršs teksts)", () => {
    const block: AutoRecordsBlockState = {
      ...emptyAutoRecordsBlock(),
      serviceWorks: [
        { date: "10.01.2018", odometer: "10000", location: "", works: "Motoreļļa 5W-30" },
        { date: "10.06.2020", odometer: "45000", location: "", works: "Motoreļļa 5W-30" },
      ],
    };
    const text = "Ražotāja intervāls: 30 000 km / 24 mēn.\n\nIntervāls 35 000 km un 29 mēn. pārsniedz ražotāja intervālu.\n\nPēdējā maiņa 10.06.2020.";
    const out = oilIntervalNotesWithRequiredNotes(block, text, "lv");
    expect(out).toBe(
      `Ražotāja intervāls: 30 000 km / 24 mēn.\n\nIntervāls 35 000 km un 29 mēn. pārsniedz ražotāja intervālu. ${OIL_NOT_SKIPPED_NOTE.lv}\n\nPēdējā maiņa 10.06.2020.`,
    );
    expect(out).not.toContain("bez detalizēta darbu apraksta");
  });

  it("bez teikuma par pārsniegumu -> sadaļas „Eļļas maiņu regularitāte” rindkopas beigās (tajā pašā rindkopā)", () => {
    const iv = [{ fromDate: "01.01.2010", toDate: "01.01.2014", genericDates: [] }];
    const text = "Ražotāja intervāls: 15 000 km / 12 mēn.<br><br><strong>Eļļas maiņu regularitāte</strong><br>Fiksētas 2 maiņas.<br><br><strong>Pēdējā</strong><br>01.01.2014.";
    expect(ensureOilIntervalNotes(text, iv, "lv")).toBe(
      `Ražotāja intervāls: 15 000 km / 12 mēn.<br><br><strong>Eļļas maiņu regularitāte</strong><br>Fiksētas 2 maiņas. ${OIL_NOT_SKIPPED_NOTE.lv}<br><br><strong>Pēdējā</strong><br>01.01.2014.`,
    );
  });

  it.each<[OilNoteLang, string]>([
    ["lv", "Otrais intervāls pārsniedz ražotāja intervālu."],
    ["en", "The second interval exceeds the manufacturer interval."],
    ["ru", "Второй интервал превышает интервал производителя."],
    ["de", "Das zweite Intervall überschreitet das Herstellerintervall."],
  ])("4 valodas (%s): piebildes klienta valodā, vienreiz, bez dubultošanās", (lang, text) => {
    const iv = [
      { fromDate: "05.02.2007", toDate: "02.02.2011", genericDates: ["27.02.2007"] },
      { fromDate: "02.02.2011", toDate: "02.02.2015", genericDates: ["13.02.2013"] },
    ];
    const out = ensureOilIntervalNotes(text, iv, lang);
    expect(out).toBe(`${text} ${NOTES_PARA(lang, ["27.02.2007", "13.02.2013"], 2)}`);
    expect(out).toContain("(27.02.2007, 13.02.2013)");
    expect(ensureOilIntervalNotes(out, iv, lang)).toBe(out);
  });

  it("tulkojumi: vienskaitlis/daudzskaitlis un nozīme", () => {
    expect(oilGenericRecordsNote("en", ["24.10.2012"], 1)).toBe(
      "In this period there is also a dealer record without a detailed description of work (24.10.2012) - it may theoretically indicate an oil change, but the record does not confirm it.",
    );
    expect(oilGenericRecordsNote("ru", ["24.10.2012", "04.04.2014"], 2)).toContain("В эти периоды есть также записи дилера");
    expect(oilGenericRecordsNote("de", ["24.10.2012"], 1)).toContain("In diesem Zeitraum gibt es auch einen Händlereintrag");
    expect(OIL_NOT_SKIPPED_NOTE.lv).toBe(
      "Tas nenozīmē, ka eļļas maiņa nav veikta - tā var būt veikta neatkarīgā servisā, kas datus oficiālajā dīlera sistēmā neievada.",
    );
    for (const l of ["en", "ru", "de"] as const) {
      expect(OIL_NOT_SKIPPED_NOTE[l]).not.toMatch(/\bstep|шаг|Schritt/i);
      expect(oilGenericRecordsNote(l, ["1.1.2010", "1.1.2011"], 2)).not.toMatch(/\bstep|шаг|Schritt/i);
    }
  });

  it("valoda no teksta, ja nav dota", () => {
    const block = bmwBlock("");
    const ru = "Ražotāja intervāls: 30 000 km / 24 mēn.\n\nВторой интервал 82 952 км превышает интервал производителя.";
    expect(oilIntervalNotesWithRequiredNotes(block, ru, null)).toContain(OIL_NOT_SKIPPED_NOTE.ru);
  });

  it("«solis / soļi» -> «intervāls / intervāli» tajā pašā locījumā", () => {
    expect(replaceOilStepWordingLv("Nobraukuma soļi ir 12 300-19 700 km. Garākais solis ir 2011. gadā, soļu diapazons plašs, 3 soļiem.")).toBe(
      "Intervāli ir 12 300-19 700 km. Garākais intervāls ir 2011. gadā, intervālu diapazons plašs, 3 intervāliem.",
    );
    expect(replaceOilStepWordingLv("Izsoļu arhīvs; nosolīts")).toBe("Izsoļu arhīvs; nosolīts");
  });

  it("AI faktu rindās nav vārda «solis/soļi»", () => {
    const series = buildOilChangeIntervalSeries(
      [
        { date: "10.01.2018", odometer: "10000", location: "", works: "Motoreļļa 5W-30" },
        { date: "10.06.2019", odometer: "29660", location: "", works: "Motoreļļa 5W-30" },
        { date: "10.06.2020", odometer: "68280", location: "", works: "Motoreļļa 5W-30" },
      ],
      { km: 30000, kmMin: null, months: 24 },
    );
    const lines = `${formatOilStepRangeFactLine(series)}\n${formatOilStepRangeShortLv(series)}\n${series.ringNote}`;
    expect(lines).toContain("Intervāli starp dzinēja eļļas maiņām");
    expect(lines).not.toMatch(/(?<!\p{L})(?:sol(?:is|a|im|i|ī)|soļ(?:i|u|iem|us|os))(?!\p{L})/iu);
  });

  it("vispārīgi ieraksti: tikai „apkope / serviss / apmeklējums” bez darbiem", () => {
    expect(isGenericDealerRecordWork("Apkope")).toBe(true);
    expect(isGenericDealerRecordWork("Serviss.")).toBe(true);
    expect(isGenericDealerRecordWork("Apmeklējums")).toBe(true);
    expect(isGenericDealerRecordWork("Service")).toBe(true);
    expect(isGenericDealerRecordWork("Wartung")).toBe(true);
    expect(isGenericDealerRecordWork("Apkope A")).toBe(false);
    expect(isGenericDealerRecordWork("Motoreļļa 5W-30")).toBe(false);
    expect(isGenericDealerRecordWork("Vējstikls")).toBe(false);
    expect(isGenericDealerRecordWork("Apkope, bremžu kluču maiņa")).toBe(false);
  });
});

/**
 * BF 27.11.2026 (S4): eļļas piebilde trūka, lai gan teksts saka «pārsniedz» vai OEM nebija zināms.
 * Anonimizētas struktūras no 4 pasūtījumiem (BMW 535d N57, BMW X5 M57, Toyota Avensis 1AD-FTV, BMW 330d M57).
 */
describe("eļļas piebilde - BF 27.11 trūkumi (S4)", () => {
  const row = (date: string, odometer: string, works: string) => ({ date, odometer, location: "", works });
  const OIL = "Motoreļļas maiņa / Motoreļļa 0W-30 Shell LL-04 / Eļļas filtrs";

  it("(1) teksts saka «minimāli pārsniedz» 30 405 pret 30 000 km - piebilde ir, lai gan pielaide to slēptu", () => {
    const block: AutoRecordsBlockState = {
      ...emptyAutoRecordsBlock(),
      serviceWorks: [
        row("15.11.2019", "163810", OIL),
        row("27.04.2020", "174056", "Apkope"),
        row("05.03.2021", "192182", "Apkope"),
        row("07.04.2021", "194215", OIL),
        row("29.08.2022", "222480", OIL),
      ],
    };
    const claim =
      "Ražotāja intervāls: 30 000 km / 24 mēn. (N57 D30 B)<br><br><strong>Intervālu dinamika</strong><br>Vienīgais intervāls, kas nobraukuma ziņā minimāli pārsniedz ražotāja intervālu, fiksēts 07.04.2021, kad nobraukums kopš iepriekšējās maiņas sasniedza 30 405 km (17 mēneši).<br><br><strong>Pēdējā</strong><br>29.08.2022.";
    const out = oilIntervalNotesWithRequiredNotes(block, claim, "lv");
    expect(count(out, OIL_NOT_SKIPPED_NOTE.lv)).toBe(1);
    expect(out).toContain("(17 mēneši). Tas nenozīmē");
    expect(out).toContain("(27.04.2020, 05.03.2021)");
    expect(oilIntervalNotesWithRequiredNotes(block, out, "lv")).toBe(out);
    // Tas pats fakts bez apgalvojuma tekstā - pielaide paliek (30 405 km nav «virs»).
    const neutral = claim.replace("minimāli pārsniedz ražotāja intervālu", "ir garākais");
    expect(oilIntervalNotesWithRequiredNotes(block, neutral, "lv")).toBe(neutral);
    const negated = claim.replace("minimāli pārsniedz", "nepārsniedz");
    expect(oilIntervalNotesWithRequiredNotes(block, negated, "lv")).toBe(negated);
  });

  it("(1) teksts apgalvo pārsniegumu, bet kods eļļas rindas neatpazīst - 1. piebilde tomēr", () => {
    const block: AutoRecordsBlockState = { ...emptyAutoRecordsBlock(), serviceWorks: [row("10.01.2020", "50000", "Bremžu kluči")] };
    const text = "Ražotāja intervāls: 15 000 km / 12 mēn.\n\nIntervāls starp apkopēm pārsniedz ražotāja intervālu.";
    expect(oilIntervalNotesWithRequiredNotes(block, text, "lv")).toBe(`${text} ${OIL_NOT_SKIPPED_NOTE.lv}`);
  });

  it("pārsnieguma apgalvojums pret noliegumu (LV/EN/RU/DE)", () => {
    expect(oilTextClaimsExceeded("Intervāls 30 405 km minimāli pārsniedz ražotāja intervālu.")).toBe(true);
    expect(oilTextClaimsExceeded("Fiksēts neliels pārsniegums nobraukuma ziņā.")).toBe(true);
    expect(oilTextClaimsExceeded("The interval exceeds the manufacturer limit.")).toBe(true);
    expect(oilTextClaimsExceeded("Интервал превышает норму производителя.")).toBe(true);
    expect(oilTextClaimsExceeded("Das Intervall überschreitet das Herstellerintervall.")).toBe(true);
    expect(oilTextClaimsExceeded("Neviens intervāls nepārsniedz ražotāja intervālu.")).toBe(false);
    expect(oilTextClaimsExceeded("Ražotāja intervāls nav pārsniegts.")).toBe(false);
    expect(oilTextClaimsExceeded("Pārsniegumu nav.")).toBe(false);
    expect(oilTextClaimsExceeded("No interval exceeds the manufacturer limit.")).toBe(false);
    expect(oilTextClaimsExceeded("The interval does not exceed the limit.")).toBe(false);
    expect(oilTextClaimsExceeded("Интервал не превышает норму.")).toBe(false);
    expect(oilTextClaimsExceeded("Das Intervall überschreitet nicht.")).toBe(true); // DE noliegums aiz darbības vārda - konservatīvi «jā» (piebilde nekaitē)
  });

  it("(2) BMW dīzelis, AI «nav droši zināms» -> paliek «nav droši zināms» (Nils 13.12), bez 30 000 km noklusējuma", () => {
    const block: AutoRecordsBlockState = {
      ...emptyAutoRecordsBlock(),
      outvinReport: {
        ...emptyOutvinDealerReport(),
        vehicleInfo: { ...emptyOutvinVehicleInfo(), model: "BMW", modelSeries: "X5", fuel: "DIESEL" },
      },
      serviceWorks: [
        row("20.04.2011", "48086", "Motoreļļa 5W-30 / Eļļas filtrs"),
        row("09.05.2012", "61000", "Apkope"),
        row("18.07.2014", "100678", "Motoreļļa 5W-30 / Eļļas filtrs"),
      ],
    };
    const text =
      "Ražotāja intervāls: nav droši zināms.<br><br><strong>Eļļas maiņu vēsture</strong><br>Vienīgais aprēķināmais intervāls starp eļļas maiņām ir 52 592 km (39 mēneši).";
    expect(resolveOilIntervalOem({ ...block, oilChangeIntervalNotes: text })).toBeNull();
    const out = oilIntervalNotesWithRequiredNotes(block, text, "lv");
    expect(out.startsWith("Ražotāja intervāls: nav droši zināms.")).toBe(true);
    expect(out).not.toContain("30 000 km / 24 mēn.");
    // Benzīna BMW - noklusējuma nav, teksts nemainās.
    const petrol = {
      ...block,
      outvinReport: { ...block.outvinReport!, vehicleInfo: { ...block.outvinReport!.vehicleInfo, fuel: "PETROL" } },
    };
    expect(resolveOilIntervalOem(petrol)).toBeNull();
    expect(oilIntervalNotesWithRequiredNotes(petrol, text, "lv")).toBe(text);
  });

  it("(3) «SERVICE MAJOR» / «Lielā apkope» bez detaļām ir vispārīgs ieraksts", () => {
    expect(isGenericDealerRecordWork("Apkope. / Lielā apkope")).toBe(true);
    expect(isGenericDealerRecordWork("SERVICE / SERVICE MAJOR")).toBe(true);
    expect(isGenericDealerRecordWork("Minor service")).toBe(true);
    expect(isGenericDealerRecordWork("Lielā apkope, bremžu kluči")).toBe(false);
  });

  it("(3)+(4) Toyota: tikai «Apkope / Lielā apkope», eļļas maiņu nav, periods > OEM -> abas piebildes ar visiem datumiem", () => {
    const block: AutoRecordsBlockState = {
      ...emptyAutoRecordsBlock(),
      serviceWorks: [
        row("07.05.2018", "151384", "Apkope. / Lielā apkope"),
        row("22.02.2017", "114427", "Apkope. / Lielā apkope"),
        row("08.08.2016", "96329", "Apkope. / Lielā apkope"),
        row("24.02.2016", "76821", "Apkope. / Lielā apkope"),
      ],
    };
    const text =
      "Ražotāja intervāls: 15 000 km / 12 mēn. (1AD-FTV).<br><br><strong>Dīlera ierakstu dinamika</strong><br>Intervāli starp apmeklējumiem ir no 17 998 līdz 36 957 km.<br><br><strong>Pēdējais fiksētais ieraksts</strong><br>07.05.2018, 151 384 km.";
    const iv = oilExceededIntervalsForBlock({ ...block, oilChangeIntervalNotes: text });
    expect(iv).toEqual([
      { fromDate: "24.02.2016", toDate: "07.05.2018", genericDates: ["24.02.2016", "08.08.2016", "22.02.2017", "07.05.2018"] },
    ]);
    const out = oilIntervalNotesWithRequiredNotes(block, text, "lv");
    expect(count(out, OIL_NOT_SKIPPED_NOTE.lv)).toBe(1);
    expect(out).toContain("(24.02.2016, 08.08.2016, 22.02.2017, 07.05.2018)");
  });

  it("(4) periods pēc pēdējās eļļas maiņas līdz pēdējam dīlera ierakstam > OEM -> piebildes", () => {
    const block: AutoRecordsBlockState = {
      ...emptyAutoRecordsBlock(),
      serviceWorks: [
        row("24.01.2014", "78331", "Eļļas filtra komplekts / Motoreļļa 5W-30"),
        row("08.04.2015", "93348", "Motoreļļa Castrol Magnatec 5W-30"),
        row("20.06.2022", "199005", "Apkope"),
        row("19.06.2026", "235239", "Apkope"),
      ],
    };
    const text = "Ražotāja intervāls: 30 000 km / 24 mēn. (M57 D30).\n\nPēdējā eļļas maiņa 08.04.2015, 93 348 km.";
    expect(oilExceededIntervalsForBlock({ ...block, oilChangeIntervalNotes: text })).toEqual([
      {
        fromDate: "08.04.2015",
        toDate: "19.06.2026",
        genericDates: ["20.06.2022", "19.06.2026"],
        afterLastChange: { fromKm: 93348, toKm: 235239, km: 141891, months: 134 },
      },
    ]);
    const out = oilIntervalNotesWithRequiredNotes(block, text, "lv");
    expect(out).toContain(OIL_NOT_SKIPPED_NOTE.lv);
    expect(out).toContain("(20.06.2022, 19.06.2026)");
    // Pēdējais ieraksts drīz pēc maiņas (iekļaujas OEM) - nekā.
    const short = { ...block, serviceWorks: block.serviceWorks.slice(0, 2).concat([row("10.10.2015", "99000", "Apkope")]) };
    expect(oilIntervalNotesWithRequiredNotes(short, text, "lv")).toBe(text);
  });
});

/**
 * Nils 27.11 (BMW B57, anonimizēts): «visi intervāli iekļaujas … neviens nepārsniedz», bet pārsniegts ir
 * periods pēc pēdējās maiņas (06.05.2021 78 095 km -> 15.07.2026 197 857 km). Piebildes nedrīkst stāvēt
 * pēc noliegtā teikuma; pirms tām - pārsnieguma teikums ar skaitļiem; «13 dīlera ieraksti», ne «(13)».
 */
describe("eļļas piebilde - periods pēc pēdējās maiņas (Nils 27.11, loģika)", () => {
  const row = (date: string, odometer: string, works: string) => ({ date, odometer, location: "", works });
  const OIL = "Motoreļļas maiņa / Motoreļļa 0W-30 LL-04 / Eļļas filtrs";
  const genericAfter = [
    "12.08.2021", "20.01.2022", "15.07.2022", "10.01.2023", "20.06.2023", "05.12.2023", "10.05.2024",
    "15.10.2024", "20.03.2025", "01.08.2025", "10.12.2025", "20.04.2026", "15.07.2026",
  ];
  const block = (notes: string): AutoRecordsBlockState => ({
    ...emptyAutoRecordsBlock(),
    oilChangeIntervalNotes: notes,
    serviceWorks: [
      row("06.09.2018", "25000", OIL),
      row("18.12.2019", "48000", OIL),
      row("24.02.2021", "75620", OIL),
      row("06.05.2021", "78095", OIL),
      ...genericAfter.map((d, i) => row(d, String(i === genericAfter.length - 1 ? 197857 : 80000 + i * 9000), "Apkope")),
    ],
  });
  const DYN =
    "Dīlera datos fiksētas 4 dzinēja eļļas maiņas (06.09.2018, 18.12.2019, 24.02.2021 un 06.05.2021). Intervāli starp eļļas maiņām ir no 2 475 līdz 27 620 km un no 2 līdz 15 mēnešiem. Visi reģistrētie intervāli iekļaujas ražotāja maksimālajā intervālā, un neviens no tiem nepārsniedz 30 000 km vai 24 mēnešu slieksni.";
  const LAST =
    "Pēdējā dzinēja eļļas maiņa ar norādītiem darbiem dīlera datos fiksēta 2021. gada 6. maijā ar nobraukumu 78 095 km. Nākamajos ierakstos līdz pat 2026. gada 15. jūlijam (197 857 km) fiksētas tikai vispārīgas apkopes bez atšifrētām dzinēja eļļas maiņas pozīcijām. Kopš pēdējā dīlera ieraksta pagājuši 4 mēneši.";
  const AI = `Ražotāja intervāls: 30 000 km / 24 mēn. (B57 D30 A, CBS).<br><br><strong>Intervālu dinamika un atbilstība</strong><br>${DYN}<br><br><strong>Pēdējais fiksētais ieraksts</strong><br>${LAST}`;
  const TAIL_LV =
    "Kopš pēdējās fiksētās eļļas maiņas (06.05.2021, 78 095 km) līdz pēdējam dīlera ierakstam (15.07.2026, 197 857 km) nobraukti 119 762 km un pagājuši 62 mēneši - tas pārsniedz ražotāja intervālu.";
  const GENERIC_13 =
    "Šajā periodā ir arī 13 dīlera ieraksti bez detalizēta darbu apraksta (2021-2026) - tie teorētiski var liecināt par eļļas maiņu, taču ierakstos tas nav apstiprināts.";

  it("periods pēc pēdējās maiņas: skaitļi no datiem, tikai šī perioda ieraksti", () => {
    const iv = oilExceededIntervalsForBlock(block(AI));
    expect(iv).toEqual([
      {
        fromDate: "06.05.2021",
        toDate: "15.07.2026",
        genericDates: genericAfter,
        afterLastChange: { fromKm: 78095, toKm: 197857, km: 119762, months: 62 },
      },
    ]);
  });

  it("piebildes rindkopas par pēdējo ierakstu beigās (tajā pašā rindkopā), ar pārsnieguma teikumu; nekas pēc «neviens nepārsniedz»", () => {
    const out = oilIntervalNotesWithRequiredNotes(block(AI), AI, "lv");
    expect(out).toBe(`${AI} ${TAIL_LV} ${OIL_NOT_SKIPPED_NOTE.lv} ${GENERIC_13}`);
    expect(out).toContain(`slieksni.<br><br><strong>Pēdējais fiksētais ieraksts</strong>`);
    expect(out).not.toContain("(13)");
    // Idempotenti (pārģenerēšana / saglabāšana).
    expect(oilIntervalNotesWithRequiredNotes(block(AI), out, "lv")).toBe(out);
    // Vecais (kļūdainais) novietojums ar «(13)» -> sakārtots.
    const old = AI.replace(
      "slieksni.<br><br>",
      `slieksni.<br><br>${OIL_NOT_SKIPPED_NOTE.lv} Šajā periodā ir arī dīlera ieraksti bez detalizēta darbu apraksta (13) - tie teorētiski var liecināt par eļļas maiņu, taču ierakstos tas nav apstiprināts.<br><br>`,
    );
    expect(oilIntervalNotesWithRequiredNotes(block(AI), old, "lv")).toBe(out);
  });

  it("ja AI pats nosauc pārsniegumu rindkopā par pēdējo ierakstu - teikumu nedublē, piebildes TIEŠI aiz tā teikuma", () => {
    const named = AI.replace(
      "Kopš pēdējā dīlera ieraksta pagājuši 4 mēneši.",
      "Šis periods (119 762 km, 62 mēneši) pārsniedz ražotāja intervālu. Kopš pēdējā dīlera ieraksta pagājuši 4 mēneši.",
    );
    const out = oilIntervalNotesWithRequiredNotes(block(named), named, "lv");
    expect(out).toBe(
      named.replace("pārsniedz ražotāja intervālu. Kopš", `pārsniedz ražotāja intervālu. ${OIL_NOT_SKIPPED_NOTE.lv} ${GENERIC_13} Kopš`),
    );
    expect(out).not.toContain("Kopš pēdējās fiksētās eļļas maiņas (");
  });

  it("ja pēc «Pēdējais ieraksts» ir vēl rindkopa - piebildes rindkopas par pēdējo ierakstu beigās, ne lauka beigās", () => {
    const more = `${AI}<br><br><strong>Piezīme</strong><br>Cits teksts.`;
    const out = oilIntervalNotesWithRequiredNotes(block(more), more, "lv");
    expect(out).toContain(`4 mēneši. ${TAIL_LV} ${OIL_NOT_SKIPPED_NOTE.lv} ${GENERIC_13}<br><br><strong>Piezīme</strong>`);
  });

  it("pārsnieguma teikums un skaits ar vārdu - EN/RU/DE, vienskaitlis/daudzskaitlis", () => {
    const iv = {
      fromDate: "06.05.2021",
      toDate: "15.07.2026",
      afterLastChange: { fromKm: 78095, toKm: 197857, km: 119762, months: 62 },
    };
    expect(oilAfterLastChangeNote("en", iv)).toBe(
      "Since the last recorded oil change (06.05.2021, 78 095 km) up to the last dealer record (15.07.2026, 197 857 km), 119 762 km were driven over 62 months - this exceeds the manufacturer interval.",
    );
    expect(oilAfterLastChangeNote("ru", iv)).toBe(
      "С последней зафиксированной замены масла (06.05.2021, 78 095 км) до последней записи дилера (15.07.2026, 197 857 км) пройдено 119 762 км за 62 месяца - это превышает интервал производителя.",
    );
    expect(oilAfterLastChangeNote("de", iv)).toBe(
      "Seit dem letzten erfassten Ölwechsel (06.05.2021, 78 095 km) bis zum letzten Händlereintrag (15.07.2026, 197 857 km) wurden in 62 Monaten 119 762 km gefahren - das überschreitet das Herstellerintervall.",
    );
    expect(oilAfterLastChangeNote("lv", { ...iv, afterLastChange: { ...iv.afterLastChange, km: null, months: 31 } })).toContain(
      "(15.07.2026, 197 857 km) pagājis 31 mēnesis - tas pārsniedz",
    );
    const d = (n: number) => Array.from({ length: n }, (_, i) => `0${(i % 9) + 1}.01.20${10 + i}`);
    expect(oilGenericRecordsNote("lv", d(21))).toMatch(/ir arī 21 dīlera ieraksts bez detalizēta darbu apraksta \([^)]+\) - tas teorētiski/);
    expect(oilGenericRecordsNote("lv", d(13))).toMatch(/ir arī 13 dīlera ieraksti bez detalizēta darbu apraksta \([^)]+\) - tie teorētiski/);
    expect(oilGenericRecordsNote("en", d(13))).toMatch(/there are also 13 dealer records without a detailed description of work \([^)]+\) - they/);
    expect(oilGenericRecordsNote("ru", d(13))).toMatch(/есть также 13 записей дилера без подробного описания работ \([^)]+\) - теоретически они могут/);
    expect(oilGenericRecordsNote("ru", d(21))).toMatch(/есть также 21 запись дилера без подробного описания работ \([^)]+\) - теоретически она может/);
    expect(oilGenericRecordsNote("de", d(13))).toMatch(/gibt es auch 13 Händlereinträge ohne detaillierte Arbeitsbeschreibung \([^)]+\) - theoretisch können sie/);
    expect(oilPossibleChangeNote("lv", d(5))).toMatch(/ir arī 5 eļļas filtra korpusa maiņas \([^)]+\) - iespējams/);
  });

  it("faktu pārbaude: pārsnieguma teikums ir mūsu piebilde, nav pretruna", () => {
    expect(isOilRequiredNoteSentence(TAIL_LV)).toBe(true);
    expect(
      dropContextExemptFlags([{ kind: "contradiction", sentence: TAIL_LV }]),
    ).toEqual([]);
  });
});

describe("01.12 A1: garš periods bez dīlera ierakstiem līdz šodienai (N52 B30 A, 25 000-30 000 km / 24 mēn.)", () => {
  const NOW = Date.parse("2026-12-01T12:00:00Z");
  const row = (date: string, odometer: string, works: string) => ({ date, odometer, location: "", works });
  const n52Block = (): AutoRecordsBlockState => ({
    ...emptyAutoRecordsBlock(),
    outvinReport: {
      ...emptyOutvinDealerReport(),
      vehicleInfo: { ...emptyOutvinVehicleInfo(), model: "BMW", modelSeries: "530i", fuel: "PETROL", engineCode: "N52B30A" },
    },
    serviceWorks: [
      row("12.03.2012", "61200", "Motoreļļa / Eļļas filtrs"),
      row("20.02.2014", "86900", "Motoreļļa / Eļļas filtrs"),
      row("05.02.2016", "112400", "Motoreļļa / Eļļas filtrs"),
    ],
  });
  const TEXT =
    "Ražotāja intervāls: 25 000-30 000 km / 24 mēn. (N52 B30 A, CBS).<br><br><strong>Eļļas maiņu regularitāte</strong><br>Visi intervāli starp eļļas maiņām iekļaujas ražotāja intervālā.<br><br><strong>Pēdējais fiksētais ieraksts</strong><br>Pēdējā eļļas maiņa fiksēta 05.02.2016 pie 112 400 km.";

  it("pēc pēdējā ieraksta > 24 mēn. -> piebilde par apkopēm ārpus oficiālā servisa (vienreiz), bez „Tas nenozīmē…”", () => {
    const out = oilIntervalNotesWithRequiredNotes(n52Block(), TEXT, "lv", { nowMs: NOW });
    expect(count(out, "Pēc pēdējā dīlera ieraksta (05.02.2016) oficiālajā dīlera sistēmā ierakstu nav")).toBe(1);
    expect(out).toContain("neatkarīgā servisā");
    expect(out).not.toContain(OIL_NOT_SKIPPED_NOTE.lv);
    // Atkārtota apstrāde nedublē.
    expect(oilIntervalNotesWithRequiredNotes(n52Block(), out, "lv", { nowMs: NOW })).toBe(out);
    // Piebilde ir izņēmums faktu pārbaudei.
    expect(isOilRequiredNoteSentence("Pēc pēdējā dīlera ieraksta (05.02.2016) oficiālajā dīlera sistēmā ierakstu nav - apkopes un eļļas maiņas šajā laikā var būt veiktas neatkarīgā servisā, kas datus dīlera sistēmā neievada.")).toBe(true);
  });

  it("nesens pēdējais ieraksts (< 24 mēn.) -> piebildes nav; bez nowMs -> uzvedība nemainās", () => {
    const fresh = { ...n52Block(), serviceWorks: [...n52Block().serviceWorks, row("10.03.2026", "131000", "Motoreļļa / Eļļas filtrs")] };
    expect(oilIntervalNotesWithRequiredNotes(fresh, TEXT, "lv", { nowMs: NOW })).not.toContain("Pēc pēdējā dīlera ieraksta");
    expect(oilIntervalNotesWithRequiredNotes(n52Block(), TEXT, "lv")).toBe(TEXT);
    expect(oilExceededIntervalsForBlock(n52Block(), { nowMs: NOW }).some((iv) => iv.noRecordsSince)).toBe(true);
  });
});

describe("25.12 / 29.12: eļļas piebilde vienreiz, tieši aiz pārsnieguma teikuma", () => {
  const count = (t: string, re: RegExp) => (t.match(re) ?? []).length;
  const IV = [{ fromDate: "10.01.2018", toDate: "10.06.2020", genericDates: [] }];
  const NOT_SKIPPED_RE = /nenozīmē, ka eļļas maiņa nav veikta|neapliecina, ka eļļas maiņa nav veikta/giu;

  it("(a) divas piebildes vienā tekstā (AI + kanoniskā citā rindkopā) -> gala tekstā viena", () => {
    const text = [
      "Intervāls 35 000 km pārsniedz ražotāja intervālu.",
      "Dati neapliecina, ka eļļas maiņa nav veikta - tā var būt veikta neatkarīgā servisā.",
      "Pēdējā maiņa 10.06.2020.",
      OIL_NOT_SKIPPED_NOTE.lv,
    ].join("\n\n");
    const out = ensureOilIntervalNotes(text, IV, "lv");
    expect(count(out, NOT_SKIPPED_RE)).toBe(1);
    expect(out).toContain(`Intervāls 35 000 km pārsniedz ražotāja intervālu. ${OIL_NOT_SKIPPED_NOTE.lv}\n\n`);
  });

  it("(b) AI pārfrāzējums («tas nenozīmē, ka eļļa nav mainīta») + kanoniskā -> viena", () => {
    const text = [
      "Intervāls 35 000 km pārsniedz ražotāja intervālu.",
      "Tas nenozīmē, ka eļļa nav mainīta, jo apkope varēja notikt citur.",
      OIL_NOT_SKIPPED_NOTE.lv,
    ].join("\n\n");
    const out = ensureOilIntervalNotes(text, IV, "lv");
    expect(out).not.toContain("eļļa nav mainīta");
    expect(count(out, /nenozīmē, ka/giu)).toBe(1);
    expect(out).toContain(OIL_NOT_SKIPPED_NOTE.lv);
  });

  it("(c) pārsniegts intervāls, nav nevienas piebildes -> kanoniskā tiek pievienota", () => {
    const text = "Intervāls 35 000 km pārsniedz ražotāja intervālu.\n\nPēdējā maiņa 10.06.2020.";
    const out = ensureOilIntervalNotes(text, IV, "lv");
    expect(out).toBe(
      `Intervāls 35 000 km pārsniedz ražotāja intervālu. ${OIL_NOT_SKIPPED_NOTE.lv}\n\nPēdējā maiņa 10.06.2020.`,
    );
  });

  it("«Pēc pēdējā ieraksta» piebilde netiek pievienota, ja AI jau uzrakstīja līdzvērtīgu", () => {
    const text = "Dati neapliecina, ka eļļas maiņa nav veikta - tā var būt veikta neatkarīgā servisā.";
    const iv = [{ fromDate: "27.02.2024", toDate: "", genericDates: [], noRecordsSince: true }];
    expect(ensureOilIntervalNotes(text, iv, "lv")).toBe(text);
  });
});
