import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { dealerWorkLooksLikeBodyOrGlassRepair } from "@/lib/admin-ai-dealer-incident-link";
import { MAJOR_ASSEMBLY_SPECS, isMajorAssemblyRepairWork, type DealerMajorAssemblyId } from "@/lib/dealer-major-works";

/** Visi darbi un detaļu numuri ir izdomāti. */
const major = (works: string) => MAJOR_ASSEMBLY_SPECS.filter((s) => isMajorAssemblyRepairWork(works, s.id)).map((s) => s.id);

const YES: [string, DealerMajorAssemblyId[]][] = [
  // Virsbūve / stikls - pats darbs, bez vārda «negadījums».
  ["Stoßstange ersetzt", ["body_glass"]],
  ["Sliekšņa remonts", ["body_glass"]],
  ["Quarter panel replaced", ["body_glass"]],
  ["Durvju maiņa", ["body_glass"]],
  ["Karosserie lackiert", ["body_glass"]],
  ["Virsbūves kosmētisks remonts", ["body_glass"]],
  ["Aile avant remplacée", ["body_glass"]],
  ["Pare-chocs avant remplacé", ["body_glass"]],
  ["Remplacement pare-brise", ["body_glass"]],
  ["Achterbumper vervangen", ["body_glass"]],
  ["Voorruit vervangen", ["body_glass"]],
  ["Stötfångare bytt", ["body_glass"]],
  ["Vindruta byte", ["body_glass"]],
  ["Skærm lakeret", ["body_glass"]],
  ["Wymiana zderzaka", ["body_glass"]],
  ["Lakierowanie drzwi", ["body_glass"]],
  ["Замена бампера", ["body_glass"]],
  ["Ремонт порога", ["body_glass"]],
  ["Windschutzscheibe ersetzt, Kamera Steuergerät codiert", ["body_glass"]],
  ["Steinschlag, Motorhaube lackiert", ["body_glass"]],
  // Apdrošināšana + tikai stikls nav negadījums.
  ["Versicherungsschaden: Windschutzscheibe ersetzt", ["body_glass"]],
  ["Insurance claim, windscreen replaced", ["body_glass"]],
  // Detaļas numurs = nomaiņa; sensors aiz komata vai «ar» nepaslēpj stiklu.
  ["Zaļš vējstikls ar lietus sensoru (51310000001)", ["body_glass"]],
  ["Vējstikls, zaļš, lietus/gaismas/kondensāta sensors (51310000002)", ["body_glass"]],
  ["Priekšējā bampera apdare, gruntēta (51110000001)", ["body_glass"]],
  ["Bagāžnieka grīda, labā puse (41000000001)", ["body_glass"]],
  // Negadījuma / vispārīgs virsbūves remonts.
  ["Body work (12345, 13,2 h)", ["accident_repair"]],
  ["Schadeherstel rechts voor", ["accident_repair"]],
  ["Naprawa blacharska po kolizji", ["accident_repair"]],
  ["Karosseriearbeiten", ["accident_repair"]],
  ["Versicherungsschaden: Tür hinten links", ["accident_repair"]],
  // Mehāniskie mezgli.
  ["Dzinēja remonts", ["engine"]],
  ["Austauschmotor eingebaut", ["engine"]],
  ["Motor udskiftet", ["engine"]],
  ["Byte av motor", ["engine"]],
  ["Wymiana silnika", ["engine"]],
  ["Ремонт двигателя", ["engine"]],
  ["Gearbox repair", ["gearbox"]],
  ["Getriebe ersetzt, Steuergerät codiert", ["gearbox"]],
  ["Versnellingsbak hersteld", ["gearbox"]],
  ["Gearkasse udskiftet", ["gearbox"]],
  ["Wymiana skrzyni biegów", ["gearbox"]],
  ["Verteilergetriebe ersetzt", ["transfer_case"]],
  ["Замена раздаточной коробки", ["transfer_case"]],
  ["Achsgetriebe ersetzt", ["differential"]],
  ["Zahnriemen und Kupplung ersetzt", ["timing_belt", "clutch"]],
  ["Koppling bytt", ["clutch"]],
  ["Remplacement embrayage", ["clutch"]],
  ["Замена сцепления", ["clutch"]],
  ["Ladeluftkühler und Turbolader ersetzt", ["turbo"]],
  ["Замена турбины", ["turbo"]],
  ["Zahnriemen, Wasserpumpe ersetzt", ["timing_belt", "water_pump"]],
  ["Zobsiksnas, ūdens sūkņa maiņa", ["timing_belt", "water_pump"]],
  ["Nomainīts: zobsiksna, ūdens sūknis", ["timing_belt", "water_pump"]],
  ["Zahnriemen geprüft und ersetzt", ["timing_belt"]],
  ["Замена ремня ГРМ", ["timing_belt"]],
  ["Pompe à eau remplacée", ["water_pump"]],
  ["Koelvloeistofpomp vervangen", ["water_pump"]],
  ["AGR-Modul ersetzt", ["egr"]],
  ["Filtre à particules remplacé", ["dpf"]],
  ["Замена компрессора кондиционера", ["ac_compressor"]],
];

const NO: string[] = [
  // Kopšana un pārbaude.
  "Karosserie abschmieren",
  "Lavage carrosserie",
  "Karosserie Korrosionsschutz erneuert",
  "Karosserie gewaschen und poliert",
  "Virsbūves pārbaude",
  "Мойка кузова",
  // Palīgdetaļa nav panelis vai stikls.
  "Türdichtung ersetzt",
  "Türschloss ersetzt",
  "Durvju eņģu nomaiņa",
  "Замена замка двери",
  "Замена стеклоочистителей",
  "Vējstikla mazgāšanas sistēmas remonts",
  "Vējstikla augšējā apdare (51310000003)",
  "Vējstikla skaņas izolācija (51480000001)",
  "Durvju malas aizsargs (51720000001)",
  "Vilkšanas cilpas vāciņš, gruntēts (51120000001)",
  "Windshield cleaner concentrate (83120000001)",
  "Rear window key button with micro switch (61310000001)",
  "Grab handle, paint finish, right (51210000001)",
  "Kapotes eņģe (41610000001)",
  "Karosseriekleber (83190000001)",
  "Felgen lackiert",
  "Bremžu suportu krāsošana",
  // Nav negadījums.
  "Bojājuma novēršana elektroinstalācijā",
  "Schaden behoben, Zündspule",
  "Unfallverhütungsvorschrift",
  "Krockkudde bytt",
  "Querträger geprüft",
  "Getriebequerträger ersetzt",
  // Ieteikts, bet nav veikts.
  "Stoßstange ersetzen empfohlen",
  "Windscreen replacement recommended",
  "Zobsiksnas maiņa ieteicama",
  "Timing belt replacement due",
  // Dzinējs un tā palīgdetaļas.
  "Dzinēja pārsega aktīvais gāzes amortizators (51230000002)",
  "Dzinēja temperatūras devējs (13620000001)",
  "Dzinēja diagnostika",
  "Dzinēja vadības bloka programmēšana",
  "Replace engine mount",
  "Engine oil replaced",
  "Fensterheber Motor ersetzt",
  "Remplacement moteur essuie-glace",
  "Diagnostyka silnika",
  "Kühlmittelwechsel Motor",
  // Citi mezgli.
  "Lenkgetriebe ersetzt",
  "Steering gearbox replaced",
  "Drošinātāju kārbas nomaiņa",
  "Getriebelager ersetzt",
  "Getriebedichtung ersetzt",
  "Getriebe Diagnose",
  "Ātrumkārbas programmēšana",
  "Anhänger-Kupplung ersetzt",
  "Haldex-Kupplung ersetzt",
  "Blīve, turbokompresors (11650000001)",
  "Turbo hose replaced",
  "Zahnriemen geprüft, Bremsbeläge ersetzt",
  "Water pump gasket replaced",
  "Differential pressure sensor replaced",
  "EGR sīko detaļu komplekts (11710000001)",
  "Partikelfilter Sensor ersetzt",
  "Klimakompressor geprüft",
  // Nosaukums bez darbības un bez detaļas numura - nav droši.
  "Zobsiksna",
  "Kvēpu filtrs (DPF)",
  "Stoßstange",
];

const isBody = (ids: DealerMajorAssemblyId[]) => ids.some((id) => id === "accident_repair" || id === "body_glass");

describe("«Lielie darbi» un negadījumu sasaiste lasa darbu vienādi", () => {
  it.each(YES)("ir: %s", (works, ids) => {
    expect(major(works)).toEqual(ids);
    expect(dealerWorkLooksLikeBodyOrGlassRepair(works)).toBe(isBody(ids));
  });

  it.each(NO)("nav: %s", (works) => {
    expect(major(works)).toEqual([]);
    expect(dealerWorkLooksLikeBodyOrGlassRepair(works)).toBe(false);
  });

  it("vienīgā apzinātā atšķirība: akmens skaidas remonts ir stikla remonts, bet ne Lielais darbs", () => {
    for (const works of ["Stone chip repair windscreen", "Windschutzscheibe Steinschlagreparatur"]) {
      expect(major(works)).toEqual([]);
      expect(dealerWorkLooksLikeBodyOrGlassRepair(works)).toBe(true);
    }
  });
});
