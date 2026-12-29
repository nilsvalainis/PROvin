import { describe, expect, it } from "vitest";
import { checkAiCommentLint, type AiLintContext } from "@/lib/pre-pdf-ai-lint";

const ok: AiLintContext = { totalLossFound: false };
const ids = (fields: { label: string; text: string }[], ctx = ok) => checkAiCommentLint(fields, ctx).map((f) => f.id);

const goodSummary =
  "Izvērtējot pieejamos datus, būtiski šķēršļi automašīnas iegādei netika konstatēti.\n\nAuto reģistrēts Latvijā kopš 2023. gada, nobraukums 145 254 km.";
const goodRisks = `${"Dzinējs OM654: ".repeat(10)}\nŠajā nobraukuma posmā\nIesakām pārbaudīt DPF.`;

describe("C11 AI komentāru likumi pirms PDF (PRO audits 06.11)", () => {
  it("labs kopsavilkums un riski - bez karogiem", () => {
    expect(ids([{ label: "Kopsavilkums", text: goodSummary }, { label: "Risku analīze", text: goodRisks }])).toEqual([]);
  });

  it("kopsavilkums par garu vai vecajā formā (virsraksti, beigu «Kopsavilkums:») - viens karogs (17.12)", () => {
    const long = `Fakti\n${"Auto ir labā stāvoklī. ".repeat(200)}\n\nRekomendācija\nPārbaudīt.\n\nKopsavilkums: X.`;
    const flags = checkAiCommentLint([{ label: "Kopsavilkums", text: long }], ok);
    expect(flags.map((f) => f.id)).toEqual(["c11_summary_structure"]);
    expect(flags[0]!.level).toBe("E");
    expect(flags[0]!.message).toMatch(/rakstzīmes.*Fakti \/ Rekomendācija.*Kopsavilkums: …/);
  });

  it("norakstīšana avotos, bet ne kopsavilkumā (GLE FLASH MAX #1)", () => {
    expect(ids([{ label: "Kopsavilkums", text: goodSummary }], { totalLossFound: true })).toEqual([
      "c11_summary_missing_total_loss",
    ]);
    const mentioned = `${goodSummary}\nIgaunijā 2022. gadā auto norakstīts kā ekonomiski neizdevīgs remontēt.`;
    expect(ids([{ label: "Kopsavilkums", text: mentioned }], { totalLossFound: true })).toEqual([]);
  });

  it("17.12 (5. kārta): „Nākamajos 100 000 km” neprasa (km diapazons) - karogs tikai par veco virsrakstu vai garumu", () => {
    expect(ids([{ label: "Risku analīze", text: "Dzinējs: iesakām pārbaudīt." }])).toEqual([]);
    expect(ids([{ label: "Risku analīze", text: "Dzinējs: iesakām pārbaudīt.\nNākamajos 100 000 km\nEGR." }])).toEqual(["c11_risks_structure"]);
    expect(ids([{ label: "Risku analīze", text: "Baterija: iesakām pārbaudīt." }], { totalLossFound: false, isBev: true })).toEqual([]);
    expect(ids([{ label: "Risku analīze", text: `${goodRisks}${" Papildu teksts.".repeat(250)}` }])).toEqual([
      "c11_risks_structure",
    ]);
  });

  it("jūdzes, USD, € priekšā un angļu IRISS zīmogs jebkurā laukā", () => {
    expect(ids([{ label: "AutoDNA", text: "Nobraukums 31 000 mi ASV izsolē." }])).toEqual(["c11_units"]);
    expect(ids([{ label: "AutoDNA", text: "Izsolē pārdots par 4 500 USD." }])).toEqual(["c11_units"]);
    expect(ids([{ label: "Tirgus", text: "Cena samazināta līdz € 8 390." }])).toEqual(["c11_units"]);
    expect(ids([{ label: "Kopsavilkums", text: `${goodSummary}\nInspected by IRISS` }])).toEqual(["c11_english_stamp"]);
    expect(ids([{ label: "Tirgus", text: "Cena 8 390 €, 2 minūtes, 12 miljoni." }])).toEqual([]);
  });
});

describe("C12 sadales piedziņa pirms PDF (17.12, D)", () => {
  it("ar roku labots lauks ar «ķēde» pret tabulas zobsiksnu -> E", async () => {
    const { checkAiCommentLint } = await import("@/lib/pre-pdf-ai-lint");
    const { lookupTimingDrive } = await import("@/lib/unit-facts/timing-drive");
    const flags = checkAiCommentLint([{ label: "Apskate", text: "CGGA sadales ķēdes troksnis aukstā startā jāklausās." }], {
      totalLossFound: false,
      timing: { engineCode: "CGGA", timingDrive: lookupTimingDrive("CGGA") },
    });
    expect(flags.some((f) => f.id === "c12_timing_drive" && f.level === "E")).toBe(true);
  });
});

describe("Nila likumi pirms PDF - arī ar roku labotos laukos (18.12, tikai brīdinājums)", () => {
  const law = (fields: { label: string; text: string }[]) =>
    checkAiCommentLint(fields, ok)
      .map((f) => f.id)
      .filter((id) => id.startsWith("law_"));

  it("«eksperts» jebkurā klienta laukā; iekšējā avotu salīdzinājumā nē", () => {
    expect(law([{ label: "CSDD", text: "Eksperta vērtējumā auto ir kārtībā." }])).toEqual(["law_eksperts"]);
    expect(law([{ label: "AVOTU SALĪDZINĀJUMS (iekšējs - nav PDF)", text: "Eksperta piezīme." }])).toEqual([]);
  });

  it("pirkuma verdikts - karogs; koda secinājuma teikums «būtiski šķēršļi … netika konstatēti» - nē", () => {
    expect(law([{ label: "Kopsavilkums", text: "Auto iesakām iegādāties." }])).toEqual(["law_purchase_verdict"]);
    expect(law([{ label: "Kopsavilkums", text: goodSummary }])).toEqual([]);
  });

  it("avotu skaits («31 avots») - karogs", () => {
    expect(law([{ label: "Kopsavilkums", text: "Pārbaudīti 31 avoti." }])).toEqual(["law_source_count"]);
  });

  it("«eļļas maiņa nav veikta» kopsavilkumā - karogs; eļļas laukā nē; kanoniskā piebilde nav apgalvojums", () => {
    expect(law([{ label: "Kopsavilkums", text: "Eļļas maiņa nav veikta kopš 2021. gada." }])).toEqual(["law_oil_skipped"]);
    expect(law([{ label: "Eļļas maiņas intervāli", text: "Eļļas maiņa nav veikta kopš 2021. gada." }])).toEqual([]);
    expect(
      law([{ label: "Kopsavilkums", text: "Tas nenozīmē, ka eļļas maiņa nav veikta - tā var būt veikta neatkarīgā servisā." }]),
    ).toEqual([]);
  });

  it("pārsniegts eļļas intervāls bez piebildes (ar roku pārrakstīts eļļas lauks) - karogs; ar piebildi - nē", () => {
    const bad = "Intervāls 2019-2021 pārsniedz ražotāja normu 30 000 km.";
    expect(law([{ label: "Eļļas maiņas intervāli", text: bad }])).toEqual(["law_oil_note_missing"]);
    const note = "Tas nenozīmē, ka eļļas maiņa nav veikta - tā var būt veikta neatkarīgā servisā, kas datus oficiālajā dīlera sistēmā neievada.";
    const good = `${bad} ${note}`;
    expect(law([{ label: "Eļļas maiņas intervāli", text: good }])).toEqual([]);
    // 29.12 (Nils): atsevišķā rindkopā - nepareiza vieta (tikai brīdinājums).
    expect(law([{ label: "Eļļas maiņas intervāli", text: `${bad}\n\n${note}` }])).toEqual(["law_oil_note_placement"]);
  });

  it("remonta EUR summa riskos / kopsavilkumā - karogs; negadījumu / avota laukā (apdrošināšana) nē", () => {
    expect(law([{ label: "Risku analīze", text: "Turbīnas nomaiņa izmaksā ap 2 500 €." }])).toEqual(["law_repair_eur"]);
    expect(law([{ label: "AutoDNA", text: "Apdrošināšanas izmaksa 2 500 €." }])).toEqual([]);
  });

  it("km diapazons kaitei riskos / apskatē - karogs; dīlera ieraksta km («pie 140 000 km») nē", () => {
    expect(law([{ label: "Risku analīze", text: "Ķēde stiepjas pie 150 000-200 000 km." }])).toEqual(["law_km_range"]);
    expect(law([{ label: "Risku analīze", text: "Sajūgs mainīts 2021. gadā pie 140 000 km." }])).toEqual([]);
  });

  it("risku sadaļā «servisa vēsturē nav atrodams» - karogs; ar roku «iesakām pārbaudīt» - nē (16.12 / 17.12)", () => {
    expect(law([{ label: "Risku analīze", text: "DPF aizsērēšana. Iesakām pārbaudīt DPF." }])).toEqual([]);
    expect(law([{ label: "Risku analīze", text: "DSG mehatronika. Servisa vēsturē eļļas maiņa kārbā nav atrodama." }])).toEqual([
      "law_risk_only",
    ]);
  });
});
