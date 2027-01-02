import { describe, expect, it } from "vitest";
import {
  CLIENT_WORDING,
  applyClientWordingReplacements,
  buildClientWordingPromptRules,
  findClientWordingHits,
  findLongClientSentences,
  findRepeatedClientPhrases,
} from "@/lib/provin-client-wording";
import { applyBannedVocabularyReplacements, buildBannedVocabularyPromptRules } from "@/lib/provin-banned-vocabulary";
import { checkLawLint } from "@/lib/pre-pdf-ai-lint";
import { parseFlashMaxReviewResponse } from "@/lib/flash-max-final-review";
import { findRiskKmRangePhrases } from "@/lib/risk-km-range-guard";
import { serviceWorkTermLv } from "@/lib/service-work-term-lv";
import { polishDealerWorkLineLv } from "@/lib/dealer-work-lv-polish";

describe("kaite - visi locījumi aizvietoti ar «problēma»", () => {
  it.each([
    ["Šim dzinējam tā ir raksturīga kaite.", "Šim dzinējam tā ir raksturīga problēma."],
    ["Zināmās kaites ir divas.", "Zināmās problēmas ir divas."],
    ["Šai kaitei nav risinājuma.", "Šai problēmai nav risinājuma."],
    ["Pārbaudiet šo kaiti servisā.", "Pārbaudiet šo problēmu servisā."],
    ["Koda kaišu saraksts.", "Koda problēmu saraksts."],
    ["Ar šādām kaitēm jārēķinās.", "Ar šādām problēmām jārēķinās."],
    ["Kaite parasti parādās vēlāk.", "Problēma parasti parādās vēlāk."],
  ])("%s", (src, out) => {
    expect(applyClientWordingReplacements(src)).toBe(out);
    expect(findClientWordingHits(out).some((h) => h.id === "kaite")).toBe(false);
  });

  it("«kaitē» / «kaitēs» (arī darbības vārds) netiek mainīts, bet tiek atzīmēts", () => {
    const t = "Sāls kaitē virsbūvei un kaitēs arī turpmāk.";
    expect(applyClientWordingReplacements(t)).toBe(t);
    expect(findClientWordingHits(t).map((h) => h.id)).toContain("kaite");
  });

  it("citi vārdi ar tādu pašu sākumu netiek skarti", () => {
    const t = "Kaitīgs nav. Skaits ir 3. Kaitēt nedrīkst.";
    expect(applyClientWordingReplacements(t)).toBe(t);
    expect(findClientWordingHits(t)).toEqual([]);
  });
});

describe("tunelis", () => {
  it.each([
    ["bez grūdieniem no transmisijas tuneļa", "bez grūdieniem no transmisijas mezgla"],
    ["Transmisijas tunelis ir silts.", "Transmisijas mezgls ir silts."],
    ["troksnis transmisijas tunelī", "troksnis transmisijas mezglā"],
    ["pie transmisijas tuneļiem", "pie transmisijas mezgliem"],
  ])("%s", (src, out) => {
    expect(applyClientWordingReplacements(src)).toBe(out);
  });

  it.each(["centrālā tuneļa apdare", "Tunelis ir tīrs.", "zem tuneļiem", "tuneli"])("cits tunelis - tikai brīdinājums: %s", (t) => {
    expect(applyClientWordingReplacements(t)).toBe(t);
    expect(findClientWordingHits(t).map((h) => h.id)).toContain("tunelis");
  });
});

describe("pārējās drošās aizvietošanas", () => {
  it.each([
    ["bez mikrogrūdieniem un mikrovibrācijām", "bez grūdieniem un vibrācijām"],
    ["elektriski darbināmā bagāžnieka vāka", "elektriskā bagāžnieka vāka"],
    ["Elektriski darbināmais jumts", "Elektriskais jumts"],
    ["paceļot paklājiņus, zem paklājiņa", "paceļot paklājus, zem paklāja"],
    ["Virspusēji izvērtējot attēlus", "Izvērtējot attēlus"],
    ["jānovērtē sajūga ķeršanas punkts", "jānovērtē sajūga saķeres punkts"],
  ])("%s", (src, out) => {
    expect(applyClientWordingReplacements(src)).toBe(out);
  });

  it("idempotents", () => {
    const once = applyClientWordingReplacements("Raksturīga kaite un transmisijas tuneļa grūdieni.");
    expect(applyClientWordingReplacements(once)).toBe(once);
  });
});

describe("tikai brīdinājumi (konteksts)", () => {
  it.each([
    ["Metāliska žvadzoņa pirmajās sekundēs.", "trokšņu_onomatopeja"],
    ["Strauja akselerācija bez raustīšanās.", "akseleracija"],
    ["Eļļas maiņas resurss ir pārsniegts.", "resurss"],
    ["Blīvju kalpošanas laiks beidzas.", "kalposanas_laiks"],
    ["Klaņa gultņu noberze.", "noberze"],
    ["hidrotransformatora bloķēšanas sajūgs", "bloķēšanas_sajūgs"],
    ["par pirmsimporta periodu", "pirmsimporta"],
    ["Nobraukuma līkne ir lineāra.", "lineārs"],
  ])("%s -> %s", (t, id) => {
    expect(applyClientWordingReplacements(t)).toBe(t);
    expect(findClientWordingHits(t).map((h) => h.id)).toContain(id);
  });
});

describe("operatora teksts netiek mainīts", () => {
  it("`keep`: vārds, kas ir operatora bāzē, paliek (AI papildina operatora lauku)", () => {
    const manual = "Šī ir raksturīga kaite.";
    const ai = "Šī ir raksturīga kaite. Arī cita kaite ir iespējama.";
    expect(applyClientWordingReplacements(ai, { keep: manual })).toBe(ai);
    expect(applyClientWordingReplacements(ai)).toBe("Šī ir raksturīga problēma. Arī cita problēma ir iespējama.");
  });

  it("pirms PDF: ar roku rakstīts vārds tikai brīdina, teksts paliek", () => {
    const text = "Klaņu gultņu nodilums šim dzinējam ir zināma kaite.";
    const fields = [{ label: "Risku analīze", text }];
    const flags = checkLawLint(fields);
    expect(flags.some((f) => f.id === "law_wording_kaite")).toBe(true);
    expect(fields[0]!.text).toBe(text);
  });
});

describe("viena vārdnīca promptos un pēc AI", () => {
  it("prompta bloks satur katru vārdnīcas ierakstu un iet kopīgajā vārdu krājumā", () => {
    const rules = buildClientWordingPromptRules();
    for (const e of CLIENT_WORDING) {
      if (e.codeOnly) expect(rules).not.toContain(e.bad);
      else expect(rules).toContain(e.bad);
    }
    expect(buildBannedVocabularyPromptRules()).toContain(rules);
  });

  it("vecais AI sanitizētājs lieto to pašu vārdnīcu", () => {
    expect(applyBannedVocabularyReplacements("Zināma kaite no transmisijas tuneļa.")).toBe("Zināma problēma no transmisijas mezgla.");
  });
});

describe("atkārtojumi un teikuma garums", () => {
  it("šablona frāze divreiz laukā - brīdinājums", () => {
    const t = "Ņemot vērā vecumu, jāpārbauda. Ņemot vērā nobraukumu, arī.";
    expect(findRepeatedClientPhrases(t).map((h) => h.id)).toEqual(["nemot_vera"]);
    expect(findRepeatedClientPhrases("Ņemot vērā vecumu, jāpārbauda.")).toEqual([]);
  });

  it("garš teikums tiek atrasts, īss nē", () => {
    const long = `Vārds ${"vārds ".repeat(44).trim()}.`;
    expect(findLongClientSentences(`Īss teikums. ${long}`)).toEqual([long]);
    expect(findLongClientSentences("Īss teikums. Vēl viens.")).toEqual([]);
  });
});

describe("noslēguma pārbaude", () => {
  const fields = [
    { id: "mileage", label: "Nobraukums", text: "Datos fiksēta odometra manipulācija ievešanas brīdī. Raksturīga kaite." },
  ];

  it("nemīkstina «odometra manipulācija» uz «samazinājums» (nepamatots)", () => {
    const raw = JSON.stringify({
      findings: [
        {
          field: "mileage",
          kind: "nepamatots",
          reason: "Manipulācija nav pierādīta.",
          find: "Datos fiksēta odometra manipulācija ievešanas brīdī.",
          replace: "Datos fiksēts nobraukuma samazinājums ievešanas brīdī.",
        },
      ],
    });
    expect(parseFlashMaxReviewResponse(raw, fields)).toEqual([]);
  });

  it("labojuma tekstā vārdnīcas vārdi aizvietoti", () => {
    const raw = JSON.stringify({
      findings: [{ field: "mileage", kind: "valoda", reason: "Gramatika.", find: "Raksturīga kaite.", replace: "Raksturīga kaite šim dzinējam." }],
    });
    expect(parseFlashMaxReviewResponse(raw, fields)[0]?.replace).toBe("Raksturīga problēma šim dzinējam.");
  });
});

describe("km josla pret auto faktisko nobraukumu", () => {
  it("«faktisko nobraukumu virs 340 000 km» nav kaites km josla", () => {
    expect(findRiskKmRangePhrases("Ņemot vērā faktisko nobraukumu virs 340 000 km, vēlams pārbaudīt eļļas spiedienu.")).toEqual([]);
    expect(findRiskKmRangePhrases("Ķēde parasti izstiepjas virs 200 000 km.").length).toBe(1);
  });
});

describe("dīlera darbu tulkojumi (25.12)", () => {
  it.each([
    ["Screw plug", "Noteces aizgrieznis"],
    ["Bag for 1 l top-up oil", "Somiņa 1 l papildināšanas eļļas pudelei"],
    ["Diesel Exhaust Fluid AdBlue", "AdBlue šķidrums"],
  ])("%s", (src, out) => {
    expect(serviceWorkTermLv(src)).toBe(out);
  });
});

describe("vadrullītis (02.01.2027)", () => {
  it("«apvadrullītis» aizvietots komentāros un servisa darbos visos locījumos", () => {
    expect(applyClientWordingReplacements("Nomainīta zobsiksna, spriegotājs un apvadrullītis. Apvadrullīši veseli.")).toBe(
      "Nomainīta zobsiksna, spriegotājs un vadrullītis. Vadrullīši veseli.",
    );
    expect(polishDealerWorkLineLv("Zobsiksnas apvadrullīša maiņa")).toBe("Zobsiksnas vadrullīša maiņa");
  });
});
