import { describe, expect, it } from "vitest";
import { candidatesFromSentReport, diffAiAndFinal, TRAINING_MAX_PER_ORDER } from "@/lib/training-corrections";
import { trainingIdentifiers } from "@/lib/training-guards";

const AI = [
  "Turbīnas aktuators šim dzinējam ir ļoti uzticams mezgls.",
  "EGR dzesētājs mēdz sūkties, tāpēc jāvēro dzesēšanas šķidruma līmenis.",
  "Balansvārpstu gultņi parasti ir pirmais, kas šim dzinējam padodas.",
  "Vispārīgs ievads par automašīnu, kurā nav nekā konkrēta.",
].join("\n\n");
const FINAL = [
  "Turbīnas aktuators šim dzinējam mēdz iesprūst pilsētas režīmā.",
  "EGR dzesētājs mēdz sūkties, tāpēc jāvēro dzesēšanas šķidruma līmenis.",
  "Vispārīgs ievads par automašīnu, kurā nav nekā konkrēta.",
].join("\n\n");

function learn(ai: string | undefined, final: string, extra: Partial<Parameters<typeof candidatesFromSentReport>[0]> = {}) {
  return candidatesFromSentReport({
    sessionId: "cs_test_1",
    vehicle: { aggregate: "B47D20", vehicleText: "BMW 520D B47D20" },
    identifiers: [],
    drafts: { technical_risks: ai },
    finals: { technical_risks: final },
    ...extra,
  });
}

describe("mācīšanās no labojumiem", () => {
  it("izlabots un izdzēsts AI teikums kļūst par kandidātu, nemainītais - ne", () => {
    const got = learn(AI, FINAL);
    expect(got.map((g) => [g.origin, g.claim, g.before])).toEqual([
      ["correction", "Turbīnas aktuators šim dzinējam mēdz iesprūst pilsētas režīmā.", "Turbīnas aktuators šim dzinējam ir ļoti uzticams mezgls."],
      ["removed", "Balansvārpstu gultņi parasti ir pirmais, kas šim dzinējam padodas.", undefined],
    ]);
    expect(got.every((g) => g.status === "candidate" && g.fromOrders[0] === "cs_test_1" && g.createdAt)).toBe(true);
  });

  it("neko nelaboja - nav ko mācīties; pieturzīmes un locījumi nav zināšana", () => {
    expect(learn(AI, AI)).toEqual([]);
    expect(diffAiAndFinal("Turbīnas aktuators mēdz iesprūst pilsētas režīmā.", "Turbīnas aktuatori mēdz iesprūst, pilsētas režīmā!")).toEqual([]);
  });

  it("pilnībā pārrakstīts lauks nepadara AI teikumus par «nepareiziem»", () => {
    const got = learn(AI, "Kārbas mehatronika šim agregātam ir jutīga pret netīru eļļu un karstumu.");
    expect(got.map((g) => g.origin)).toEqual(["correction"]);
  });

  it("teikums par konkrēto auto, klienta dati un koda tēmas izkrīt", () => {
    const ids = trainingIdentifiers(["Jānis Paraudziņš", "AB1234", "WVWZZZ1JZYW123456"]);
    for (const bad of [
      "Turbīna mainīta 12.03.2021 pie neatkarīga servisa pēc sūces.",
      "Šim auto turbīna jau ir nomainīta, tāpēc risks ir mazāks.",
      "Pārdevējs saka, ka turbīna un sprauslas ir pilnīgā kārtībā.",
      "Pie 210 000 km turbīnai parasti jau ir jūtama atstarpe.",
      "Paraudziņam ieteicu turbīnas pārbaudi pirms garāka brauciena.",
      "Turbīnas pārbaude ab 1234 numuram veicama siltam dzinējam.",
      "Turbīnas nomaiņa parasti izmaksā ap 900 € kopā ar darbu.",
      "Sadales zobsiksna šim dzinējam jāmaina laikus, citādi cieš vārsti.",
      "Sadales ķēde šim dzinējam atrodas aizmugurē, kārbas pusē.",
    ]) {
      expect(learn(AI, `${FINAL}\n\n${bad}`, { identifiers: ids }).map((g) => g.claim), bad).not.toContain(bad);
    }
  });

  it("AI vecajā teikumā ar klienta datiem - to nerāda un neglabā", () => {
    const got = learn(
      "Turbīnas aktuators auto WVWZZZ1JZYW123456 ir ļoti uzticams mezgls.",
      "Turbīnas aktuators šim dzinējam mēdz iesprūst pilsētas režīmā.",
    );
    expect(got[0]!.before).toBeUndefined();
    expect(JSON.stringify(got)).not.toContain("WVWZZZ");
  });

  it("bez AI melnraksta (vecās atskaites) ņem dažus teikumus no riskiem, ne vairāk par griestiem", () => {
    const many = ["Turbīna", "Kārba", "EGR vārsts", "Hidrotransformators", "Termostats"].map(
      (n) => `${n} šim dzinējam mēdz nodilt ātrāk nekā citiem agregātiem.`,
    );
    const got = learn(undefined, many.join("\n"));
    expect(got).toHaveLength(TRAINING_MAX_PER_ORDER);
    expect(got.every((g) => g.origin === "report")).toBe(true);
  });

  it("nezināms agregāts - nemācās", () => {
    expect(learn(AI, FINAL, { vehicle: { aggregate: "UNKNOWN" } })).toEqual([]);
  });
});
