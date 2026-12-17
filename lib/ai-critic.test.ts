import { describe, expect, it } from "vitest";
import {
  AI_CRITIC_SYSTEM,
  criticFieldIdForAiField,
  estimateAiCriticCost,
  isAiCriticEnabled,
  mergeCriticFindings,
  runAiCritic,
  runDeterministicCritic,
  type CriticContext,
} from "@/lib/ai-critic";
import { applyFlashMaxReviewFinding, type FlashMaxReviewField } from "@/lib/flash-max-final-review";
import { INTERMEDIARY_REPLACEMENT_SENTENCE } from "@/lib/intermediary-import-guard";

/** 17.12 Golf AUDITS FlashMax (bez personas datiem) - teksti, kas nonāca laukos. */
const RISKS =
  "Stiprās puses\nDzinējs 1.5 TSI ar ķēdes piedziņu ir pārbaudīts risinājums.\n\nAtsaukumi\nKBA un NHTSA datubāzēs reģistrēts atsaukums par aizmugurējo bremžu suportu. Safety Gate ziņo par bojātu degvielas sūkni.\n\nDSG kārba\nSausā sajūga DQ200 kārbai pēc 120 000 km palielināts mehatronikas bojājuma risks.";
const CSDD =
  "CSDD datos auto pirmo reizi reģistrēts Latvijā 2024. gadā. EUCARIS un Car-Pass datos ieraksti nav pārbaudāmi. Citos avotos šo periodu pārbaudīt nav iespējams.";
const INSPECTION =
  "Lūdziet pārdevējam uzrādīt servisa grāmatiņu un rēķinus par remontiem. Pajautājiet pārdevējam, kāpēc 2021. gadā veikts virsbūves remonts. Pārbaudiet krāsas biezumu ar mērītāju.";
const MILEAGE =
  "Pēdējais rādījums 142 500 km. Iepriekšējā gadā rādījums bija 130 000 km. Kopš 130 000 km nobraukti 12 500 km. Starpība starp 130 000 km un 142 500 km atbilst vidējam. Kopā 130 000 km līmenis sasniegts 2023. gadā.";
const CARFAX = "CARFAX ierakstos zādzības un norakstīšanas nav uzrādīti. Nobraukums ASV nav fiksēts.";
const SUMMARY =
  "Auto izvests no Latvijas 2019. gadā. Atskaite balstīta uz 31 avotu datiem. Eļļas maiņa 2022. gadā nav veikta. Pēdējā apkope 2023. gadā pie 142 500 km.";

const fields: FlashMaxReviewField[] = [
  { id: "technical_risks", label: "Risku analīze", text: RISKS },
  { id: "csdd", label: "CSDD", text: CSDD },
  { id: "inspection", label: "Apskate", text: INSPECTION },
  { id: "mileage", label: "Nobraukums", text: MILEAGE },
  { id: "carfax", label: "CARFAX", text: CARFAX },
  { id: "summary", label: "Kopsavilkums", text: SUMMARY },
];

const ctx: CriticContext = {
  evidenceText:
    "SITUĀCIJAS KARTE\nValstis: BE 2017-2022 -> DE 2022-2023 -> LV 2024\nPārdevējs: tirgotājs (autoplacis); starpnieku ķēde\nCSDD: noņemts no uzskaites 12.03.2019\nCARFAX: Odometer readings 2 rows; Accidents: none",
  intermediary: true,
};

const byField = (id: string) => runDeterministicCritic(fields, ctx).filter((f) => f.fieldId === id);

describe("critic: deterministiskie sargi (17.12 Golf)", () => {
  it("risku sadaļā «Stiprās puses» -> dzēst bloku, riski paliek", () => {
    const f = byField("technical_risks").find((x) => x.kind === "likums");
    expect(f?.find.startsWith("Stiprās puses\nDzinējs 1.5 TSI")).toBe(true);
    const fixed = applyFlashMaxReviewFinding(RISKS, f!);
    expect(fixed).not.toMatch(/Stiprās puses/);
    expect(fixed).toContain("DSG kārba");
  });

  it("KBA / NHTSA / Safety Gate / EUCARIS / Car-Pass bez avotu datiem -> nepamatots", () => {
    const risks = byField("technical_risks").filter((x) => x.kind === "nepamatots").map((x) => x.find);
    expect(risks.some((s) => s.startsWith("KBA un NHTSA"))).toBe(true);
    expect(risks.some((s) => s.startsWith("Safety Gate"))).toBe(true);
    const csdd = byField("csdd").map((x) => x.find);
    expect(csdd.some((s) => s.startsWith("EUCARIS un Car-Pass"))).toBe(true);
  });

  it("avota nosaukums, kas IR avotu datos, paliek", () => {
    const own = runDeterministicCritic([{ id: "csdd", label: "CSDD", text: "Car-Pass datos 2021. gadā 98 000 km." }], {
      evidenceText: "Car-Pass: 2021 98 000 km",
      intermediary: false,
    });
    expect(own).toEqual([]);
  });

  it("«citos avotos nav iespējams» -> nepamatots", () => {
    expect(byField("csdd").some((x) => x.find.startsWith("Citos avotos"))).toBe(true);
  });

  it("starpnieku ķēdē: «lūdziet pārdevējam servisa grāmatiņu» un «pajautājiet pārdevējam par remontu» -> situācija", () => {
    const f = byField("inspection").filter((x) => x.kind === "situacija");
    expect(f.map((x) => x.find)).toEqual(
      expect.arrayContaining([
        "Lūdziet pārdevējam uzrādīt servisa grāmatiņu un rēķinus par remontiem.",
        "Pajautājiet pārdevējam, kāpēc 2021. gadā veikts virsbūves remonts.",
      ]),
    );
    expect(f[0]?.replace).toBe(INTERMEDIARY_REPLACEMENT_SENTENCE);
    // Fiziskā pārbaude paliek.
    expect(f.some((x) => x.find.includes("krāsas biezumu"))).toBe(false);
  });

  it("privātpersona (ne starpnieks) - jautāt pārdevējam drīkst", () => {
    const own = runDeterministicCritic([{ id: "inspection", label: "Apskate", text: INSPECTION }], { ...ctx, intermediary: false });
    expect(own.filter((x) => x.kind === "situacija")).toEqual([]);
  });

  it("tas pats skaitlis 3+ reizes nobraukuma laukā -> atkārtojums", () => {
    const f = byField("mileage").filter((x) => x.kind === "atkartojums");
    expect(f.length).toBeGreaterThanOrEqual(1);
    expect(f[0]?.reason).toContain("130 000");
  });

  it("CARFAX «zādzības / norakstīšanas nav uzrādīti» bez šādas pārbaudes datos -> nepamatots", () => {
    const f = byField("carfax");
    expect(f.some((x) => x.find.startsWith("CARFAX ierakstos zādzības"))).toBe(true);
    const ok = runDeterministicCritic([{ id: "carfax", label: "CARFAX", text: CARFAX }], {
      evidenceText: "CARFAX: Theft records: none; Total loss: none",
      intermediary: false,
    });
    expect(ok.some((x) => x.find.startsWith("CARFAX ierakstos zādzības"))).toBe(false);
  });

  it("kopsavilkums: izvests bez eksporta, avotu skaits, «eļļas maiņa nav veikta»", () => {
    const f = byField("summary");
    const exp = f.find((x) => x.kind === "fakts");
    expect(exp?.replace).toBe("Auto noņemts no uzskaites 2019. gadā.");
    expect(f.some((x) => x.kind === "verdikts" && x.find.includes("31 avotu"))).toBe(true);
    expect(f.some((x) => x.kind === "likums" && x.find.startsWith("Eļļas maiņa"))).toBe(true);
    // Eļļas laukā piebildes likums cits (kods pievieno piebildi) - sargs tur nekrīt.
    const oil = runDeterministicCritic([{ id: "dealer_oil", label: "Eļļa", text: "Eļļas maiņa 2022. gadā nav veikta pie dīlera." }], ctx);
    expect(oil.filter((x) => x.kind === "likums")).toEqual([]);
  });

  it("eksports, kas IR avotos, paliek", () => {
    const f = runDeterministicCritic([{ id: "summary", label: "K", text: "Auto eksportēts 2019. gadā." }], {
      evidenceText: "CSDD: Eksports 12.03.2019",
      intermediary: false,
    });
    expect(f).toEqual([]);
  });

  it("dublēts teikums -> viena kopija paliek", () => {
    const text = "Pēdējais ieraksts 2023. gadā pie 142 500 km. Cits teikums šeit. Pēdējais ieraksts 2023. gadā pie 142 500 km.";
    const f = runDeterministicCritic([{ id: "csdd", label: "CSDD", text }], { evidenceText: "", intermediary: false });
    const dup = f.find((x) => x.kind === "atkartojums");
    expect(dup).toBeTruthy();
    const fixed = applyFlashMaxReviewFinding(text, dup!)!;
    expect(fixed.match(/Pēdējais ieraksts/g)?.length).toBe(1);
  });

  it("tīrs teksts -> nav ieteikumu", () => {
    const f = runDeterministicCritic(
      [{ id: "technical_risks", label: "R", text: "DSG kārba\nSausā sajūga kārbai šajā nobraukuma posmā palielināts mehatronikas risks." }], // 17.12: «pēc 120 000 km» -> km diapazona ieteikums
      ctx,
    );
    expect(f).toEqual([]);
  });

  it("id nesajaucas ar Opus ieteikumiem; apvienojot dubultus fragmentus nerāda divreiz", () => {
    const det = runDeterministicCritic(fields, ctx);
    expect(det.every((f) => /#c\d+$/.test(f.id))).toBe(true);
    const opus = [{ ...det[0]!, id: "technical_risks#0" }];
    expect(mergeCriticFindings(det, opus).length).toBe(det.length);
  });

  it("✨ lauka id kartējums", () => {
    expect(criticFieldIdForAiField("technical_risks")).toBe("technical_risks");
    expect(criticFieldIdForAiField("source_comment", "auto_records", "oilChangeIntervalNotes")).toBe("dealer_oil");
    expect(criticFieldIdForAiField("source_comment", "carfax", "comments")).toBe("carfax");
  });
});

describe("AI critic (aiz karoga)", () => {
  it("karogs pēc noklusējuma izslēgts", () => {
    expect(isAiCriticEnabled({})).toBe(false);
    expect(isAiCriticEnabled({ AI_CRITIC_ENABLED: "0" })).toBe(false);
    expect(isAiCriticEnabled({ AI_CRITIC_ENABLED: "true" })).toBe(true);
  });

  it("prompts satur kanona likumus un prasa tikai konkrētus teikumus (ne pārrakstīt visu)", () => {
    expect(AI_CRITIC_SYSTEM).toContain("TIKAI RISKS (Nils 16.12)");
    expect(AI_CRITIC_SYSTEM).toContain("STARPNIEKU ĶĒDE");
    expect(AI_CRITIC_SYSTEM).toContain("SITUĀCIJAS APZIŅA");
    expect(AI_CRITIC_SYSTEM).toContain("You do NOT rewrite fields");
  });

  it("atbilde -> ieteikumi (dzēšana atļauta); izdomāts fragments / jauns skaitlis izmests; bez reāla AI", async () => {
    const raw = JSON.stringify({
      findings: [
        { field: "technical_risks", kind: "situacija", reason: "Neizpildāms.", find: "Dzinējs 1.5 TSI ar ķēdes piedziņu ir pārbaudīts risinājums.", replace: "" },
        { field: "csdd", kind: "nepamatots", reason: "Nav datos.", find: "Šāda teikuma nav.", replace: "" },
        { field: "summary", kind: "fakts", reason: "Skaitlis.", find: "Pēdējā apkope 2023. gadā pie 142 500 km.", replace: "Pēdējā apkope 2023. gadā pie 999 999 km." },
      ],
    });
    let calls = 0;
    const r = await runAiCritic({ fields, factsSheet: ctx.evidenceText }, async (o) => {
      calls += 1;
      expect(o.systemInstruction).toBe(AI_CRITIC_SYSTEM);
      expect(o.userPrompt).toContain('<field id="technical_risks"');
      return raw;
    });
    expect(calls).toBe(1);
    expect(r.ok && r.findings.map((f) => f.fieldId)).toEqual(["technical_risks"]);
    expect(r.ok && r.findings[0]?.id).toBe("technical_risks#a0");
  });

  it("kļūda -> ok:false (deterministiskie sargi paliek)", async () => {
    const r = await runAiCritic({ fields, factsSheet: "" }, async () => {
      throw new Error("boom");
    });
    expect(r.ok).toBe(false);
  });

  it("izmaksas: tipisks FLASH MAX (~25 000 rakstzīmes ievadē) - zem 2 centiem", () => {
    const c = estimateAiCriticCost({ inputChars: 25_000 });
    expect(c.usd).toBeGreaterThan(0.005);
    expect(c.eur).toBeLessThan(0.02);
  });
});

describe("critic: sadales piedziņa pret tabulu (17.12, D)", () => {
  const golf = (id: string, text: string) =>
    runDeterministicCritic([{ id, label: id, text }], { evidenceText: "", intermediary: false, engineCode: "CGGA", timingDrive: null });

  it("Golf CGGA: «ķēde» jebkurā laukā (arī ar roku) -> fakts ar bija / būs no tabulas", async () => {
    const { lookupTimingDrive } = await import("@/lib/unit-facts/timing-drive");
    const out = runDeterministicCritic(
      [{ id: "inspection", label: "Apskate", text: "Aukstā startā klausieties CGGA sadales ķēdes grabēšanu. Pārbaudiet eļļas līmeni." }],
      { evidenceText: "", intermediary: false, engineCode: "CGGA", timingDrive: lookupTimingDrive("CGGA") },
    );
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ fieldId: "inspection", kind: "fakts", replace: "" });
    expect(out[0]!.reason).toContain("būs «zobsiksna (2 siksnas)»");
    expect(out[0]!.find).toContain("sadales ķēdes");
  });

  it("tabulas kods bez saglabātā fakta arī strādā (critic pats nolasa tabulu caur kontekstu)", () => {
    // engineCode bez timingDrive: tabulu šeit nelasa, bet abi vārdi -> E
    const out = golf("technical_risks", "Sadales ķēde var izstiepties. Zobsiksna jāmaina ik 90 000 km.");
    expect(out.some((f) => f.kind === "fakts")).toBe(true);
  });

  it("palīgagregātu siksna nav pretruna", () => {
    expect(golf("inspection", "Piedziņas siksnas plaisas pārbaudiet vizuāli.")).toEqual([]);
  });
});
