import { describe, expect, it } from "vitest";
import {
  findCategoricalDealerAbsence,
  findRiskSectionViolations,
  softenDealerAbsenceWording,
  stripRiskSectionAbsenceAndInspection,
} from "@/lib/dealer-wording-guard";

/** Nila piemērs 16.12 (izdomāts auto, bez VIN). */
const DMF_BEFORE =
  "<strong>Divmasu spararats un sajūgs</strong><br>Šādā vecumā un ar šādu nobraukumu iespējama spararata atsperu izļodzīšanās, aksiālā brīvkustība un sajūga hidrauliskā izspiedējgultņa noplūde. Servisa vēsturē sajūga mezgla atjaunošana nav atrodama, tāpēc pārbaudes laikā jāvērtē vibrācijas, sajūga ķeršanās punkts un troksnis tukšgaitā.";
const DMF_AFTER =
  "<strong>Divmasu spararats un sajūgs</strong><br>Šādā vecumā un ar šādu nobraukumu iespējama spararata atsperu izļodzīšanās, aksiālā brīvkustība un sajūga hidrauliskā izspiedējgultņa noplūde.";

describe("risku sadaļa: bez «nav servisa vēsturē» un bez klātienes soļiem", () => {
  it("Nila piemērs - paliek tikai 1. teikums", () => {
    expect(stripRiskSectionAbsenceAndInspection(DMF_BEFORE)).toBe(DMF_AFTER);
  });

  it("Nila piemērs arī vienkāršā formātā (virsraksts savā rindā)", () => {
    const plain = DMF_BEFORE.replace("<strong>", "").replace("</strong><br>", "\n");
    expect(stripRiskSectionAbsenceAndInspection(plain)).toBe(DMF_AFTER.replace("<strong>", "").replace("</strong><br>", "\n"));
  });

  it("teikumam ar tīru risku un «…, tāpēc klātienē …» paliek riska daļa", () => {
    const t =
      "<strong>Sadales ķēde</strong><br>Pie šī nobraukuma ķēdes spriegotājs var būt nolietots, tāpēc klātienē jāklausās aukstais starts.";
    expect(stripRiskSectionAbsenceAndInspection(t)).toBe(
      "<strong>Sadales ķēde</strong><br>Pie šī nobraukuma ķēdes spriegotājs var būt nolietots.",
    );
  });

  it("izmet visu rindkopu, ja paliek tikai virsraksts", () => {
    const t = [
      DMF_AFTER,
      "<strong>Kārba</strong><br>Dīlera datos kārbas eļļas maiņa nav fiksēta. Stāvokli vērtē testa braucienā.",
    ].join("\n\n");
    expect(stripRiskSectionAbsenceAndInspection(t)).toBe(DMF_AFTER);
  });

  it.each([
    "Testa braucienā pievērs uzmanību pārslēgšanai.",
    "SOH diagnostika autorizētā servisā pirms pirkuma ir ieteicama.",
    "Ir vērts pārbaudīt dzesēšanas šķidruma līmeni.",
    "Klātienē jāpārbauda, vai nav eļļas pēdu.",
    "Servisa vēsturē zobsiksnas maiņa nav fiksēta.",
    "Oficiālā dīlera datos šī darba nav.",
    "Dīlera ierakstos nav neviena ieraksta par kārbas eļļu.",
  ])("izmet: %s", (s) => {
    expect(stripRiskSectionAbsenceAndInspection(`<strong>X</strong><br>Risks ir reāls. ${s}`)).toBe(
      "<strong>X</strong><br>Risks ir reāls.",
    );
  });

  it.each([
    "Pēc dīlera datiem ķēde mainīta 2021. gadā pie 140 000 km, tāpēc šis risks nav aktuāls.",
    "Šim dzinējam raksturīga EGR vārsta aizsērēšana pilsētas režīmā.",
    "Pēc dīlera datiem eļļa mainīta ik 15 000 km, kas samazina turbīnas gultņu risku.",
    "Ražotāja atsaukuma izpildi var noskaidrot pie autorizētā pārstāvja pēc VIN.",
    "Ražotāja ieteicamais intervāls pilsētas režīmā ir garš.",
  ])("paliek: %s", (s) => {
    const t = `<strong>X</strong><br>${s}`;
    expect(stripRiskSectionAbsenceAndInspection(t)).toBe(t);
    expect(findRiskSectionViolations(t)).toEqual([]);
  });

  it("lint atrod abus pārkāpumu veidus", () => {
    const ids = findRiskSectionViolations(DMF_BEFORE).map((h) => h.id);
    expect(ids).toEqual(["record_absence"]);
    expect(findRiskSectionViolations("Riska vieta. Klātienē jāklausās starts.").map((h) => h.id)).toEqual(["inspection"]);
  });
});

describe("dīlera formulējumi: «nav fiksēts» -> «mums pieejamajos ierakstos nav redzams»", () => {
  it.each([
    [
      "Dīlera datos nav fiksēta eļļas maiņa.",
      "Mums pieejamajos dīlera ierakstos nav redzama eļļas maiņa.",
    ],
    [
      "Oficiālā dīlera datos programmatūras atjauninājums nav fiksēts.",
      "Mums pieejamajos oficiālā dīlera ierakstos programmatūras atjauninājums nav redzams.",
    ],
    [
      "Pēc 2019. gada servisa vēsturē apmeklējumi nav reģistrēti.",
      "Pēc 2019. gada mums pieejamajā servisa vēsturē apmeklējumi nav redzami.",
    ],
    [
      "Zobsiksnas maiņa dīlera servisa vēsturē nav veikta.",
      "Zobsiksnas maiņa mums pieejamajos dīlera ierakstos nav apstiprināta.",
    ],
    [
      "Kampaņas izpilde dīlera datos netika fiksēta.",
      "Kampaņas izpilde mums pieejamajos dīlera ierakstos nav redzama.",
    ],
  ])("%s", (before, after) => {
    expect(softenDealerAbsenceWording(before)).toBe(after);
    expect(findCategoricalDealerAbsence(before)).toHaveLength(1);
    expect(findCategoricalDealerAbsence(after)).toEqual([]);
  });

  it("dīlera bloka kontekstā mīkstina arī bez vārda «dīleris»", () => {
    expect(softenDealerAbsenceWording("Pēc 2020. gada apkopes nav fiksētas.", { dealerContext: true })).toBe(
      "Pēc 2020. gada apkopes nav redzamas.",
    );
    expect(softenDealerAbsenceWording("Pēc 2020. gada apkopes nav fiksētas.")).toBe("Pēc 2020. gada apkopes nav fiksētas.");
  });

  it.each([
    "Tas nenozīmē, ka eļļas maiņa nav veikta - tā var būt veikta neatkarīgā servisā, kas datus oficiālajā dīlera sistēmā neievada.",
    "Mums pieejamajos dīlera ierakstos eļļas maiņa nav redzama.",
    "CarVertical datos negadījumi nav fiksēti.",
    "Pēc dīlera datiem eļļa mainīta 2022. gadā pie 98 000 km.",
    "Ierakstā nobraukums nav norādīts.",
  ])("neaiztiek: %s", (s) => {
    expect(softenDealerAbsenceWording(s, { dealerContext: s.startsWith("Tas nenozīmē") })).toBe(s);
  });

  it("saglabā rindkopas, virsrakstus un pārējos teikumus", () => {
    const t =
      "<strong>Apkopes</strong><br>Pēdējā apkope 2021. gadā pie 80 000 km. Dīlera datos vēlākas apkopes nav fiksētas.\n\n<strong>Kampaņas</strong><br>Kampaņa izpildīta 2020. gadā.";
    expect(softenDealerAbsenceWording(t)).toBe(
      "<strong>Apkopes</strong><br>Pēdējā apkope 2021. gadā pie 80 000 km. Mums pieejamajos dīlera ierakstos vēlākas apkopes nav redzamas.\n\n<strong>Kampaņas</strong><br>Kampaņa izpildīta 2020. gadā.",
    );
  });
});

describe("integrācija ekspertlauku pēcfiltrā", () => {
  it("applyExpertFieldGuards mīkstina dīlera «nav fiksēts», ja dīlera ieraksti ir", async () => {
    const { applyExpertFieldGuards } = await import("@/lib/ai-expert-field-guards");
    expect(applyExpertFieldGuards("Oficiālā dīlera datos zobsiksnas maiņa nav fiksēta.")).toBe(
      "Mums pieejamajos oficiālā dīlera ierakstos zobsiksnas maiņa nav redzama.",
    );
  });
});
