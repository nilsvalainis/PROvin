import { describe, expect, it } from "vitest";
import {
  buildManualAugmentInstruction,
  classifyFieldOrigin,
  extractManualKeyFacts,
  fieldTextFingerprint,
  findLostManualFacts,
  isManualFactsKeptError,
  isProtectedFieldOrigin,
  makeFieldOriginStamp,
  manualFactsKeptMessage,
  parseFieldOriginStamps,
  withManualAugmentNotes,
} from "@/lib/ai-field-origin";
import { buildFlashMaxChainSteps, flashMaxOutcomeFromStepJob } from "@/lib/admin-bg-jobs-flashmax";
import { flashMaxFieldOrigins, flashMaxStepJobSpec, type FlashMaxDraftSnapshot } from "@/lib/admin-bg-jobs-flashmax-runner";
import { aiFieldJobScope, parseOrderTaskJobInput, AI_FIELD_JOB_TYPE } from "@/lib/admin-bg-jobs-order-tasks";
import { defaultFlashMaxSelection, expandFlashMaxRunJobs, flashMaxSelectedJobs } from "@/lib/admin-flash-max";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";

/** 17.12 Golf (bez personas datiem): operatora ar roku labotie teksti. */
const OIL_MANUAL = "Ražotāja intervāls: nav droši zināms. Pēdējā eļļas maiņa 14.03.2023 pie 128 400 km.";
const CITI_MANUAL = "Beļģijā auto bija vienam īpašniekam no 2017. līdz 2022. gadam.";

describe("lauka izcelsme (AI nospiedums pret tagadējo tekstu)", () => {
  it("nospiedums neatkarīgs no atstarpēm / nbsp / garajām defisēm", () => {
    expect(fieldTextFingerprint("A  b c — d")).toBe(fieldTextFingerprint("A b c - d"));
    expect(fieldTextFingerprint("A b")).not.toBe(fieldTextFingerprint("A c"));
  });

  it("tukšs / AI / manuāls / nav zināms (vecs pasūtījums)", () => {
    const stamp = makeFieldOriginStamp("AI teksts par CSDD.");
    expect(classifyFieldOrigin("", stamp)).toBe("empty");
    expect(classifyFieldOrigin("AI teksts  par CSDD.", stamp)).toBe("ai");
    expect(classifyFieldOrigin("AI teksts par CSDD. Operatora piebilde.", stamp)).toBe("manual");
    expect(classifyFieldOrigin("Kāds teksts.", undefined)).toBe("unknown");
    expect(isProtectedFieldOrigin("manual")).toBe(true);
    expect(isProtectedFieldOrigin("unknown")).toBe(true);
    expect(isProtectedFieldOrigin("ai")).toBe(false);
    expect(isProtectedFieldOrigin("empty")).toBe(false);
  });

  it("pēc papildināšanas lauks paliek aizsargāts (manualBase), līdz operators izvēlas pārrakstīt", () => {
    const augmented = makeFieldOriginStamp("Papildināts teksts.", undefined, { manualBase: true });
    expect(classifyFieldOrigin("Papildināts teksts.", augmented)).toBe("manual");
    const parsed = parseFieldOriginStamps({ csdd: augmented, x: { source: "manual" }, y: null });
    expect(Object.keys(parsed)).toEqual(["csdd"]);
    expect(parsed.csdd?.manualBase).toBe(true);
  });
});

describe("papildināšanas režīma prompts", () => {
  it("manuālais teksts ir bāze; fakti paliek; drīkst labot valodu, noformēt un papildināt", () => {
    const p = buildManualAugmentInstruction(OIL_MANUAL);
    expect(p).toContain(OIL_MANUAL);
    expect(p).toContain("BĀZES TEKSTS");
    expect(p).toContain("OBLIGĀTI SAGLABĀ");
    expect(p).toContain("«nav droši zināms»");
    expect(p).toContain("KOREKTI NOFORMĒT");
    expect(p).toContain("«4 500 km»");
    expect(p).toContain("īsā defise «-»");
    expect(p).toContain("papildināt ar JAUNIEM faktiem");
    expect(p).not.toMatch(/[—–]/);
  });

  it("operatora piezīmes paliek aiz papildināšanas instrukcijas; tukšs lauks - nekā", () => {
    const n = withManualAugmentNotes("jauns AutoDNA ieraksts", CITI_MANUAL);
    expect(n.indexOf(CITI_MANUAL)).toBeLessThan(n.indexOf("jauns AutoDNA ieraksts"));
    expect(withManualAugmentNotes("tikai piezīme", "  ")).toBe("tikai piezīme");
  });
});

describe("manuālo faktu saglabāšanas pārbaude", () => {
  it("izvelk skaitļus, datumus, atslēgas frāzes un valstis", () => {
    const keys = extractManualKeyFacts(`${OIL_MANUAL} ${CITI_MANUAL} Virsbūve: hečbeks.`).map((f) => `${f.kind}:${f.key}`);
    expect(keys).toEqual(
      expect.arrayContaining(["date:14.03.2023", "number:128400", "phrase:nav droši zināms", "phrase:viens īpašnieks", "phrase:hečbeks", "country:Beļģij"]),
    );
  });

  it("nenoformēts manuāls teksts -> noformēts AI teksts: fakti saglabāti, nekas nav pazudis", () => {
    const raw = "razotaja intervals nav droši zināms. pedeja ellas maina 14.3.2023 pie 128400km — dati no dilera";
    const formatted =
      "Eļļas maiņas intervāls\nRažotāja intervāls nav droši zināms. Pēdējā eļļas maiņa 14.03.2023 pie 128 400 km - dati no dīlera ierakstiem.";
    expect(findLostManualFacts(raw, formatted)).toEqual([]);
  });

  it("FlashMax izmeta «nav droši zināms» un ielika 30 000 km (17.12 Golf) -> pazudušie fakti nosaukti", () => {
    const ai = "Ražotāja intervāls: 30 000 km / 24 mēn. Pēdējā eļļas maiņa 14.03.2023 pie 128 400 km.";
    const lost = findLostManualFacts(OIL_MANUAL, ai);
    expect(lost.map((f) => f.label)).toEqual(["nav droši zināms"]);
    const msg = manualFactsKeptMessage(lost);
    expect(isManualFactsKeptError(msg)).toBe(true);
    expect(msg).toContain("«nav droši zināms»");
  });

  it("BE īpašnieka teikums pārrakstīts uz citu valsti -> valsts un īpašnieks pazuduši", () => {
    const ai = "Citi avoti datus par iepriekšējām valstīm nesniedz. Auto 2017. gadā pirmo reizi reģistrēts.";
    const labels = findLostManualFacts(CITI_MANUAL, ai).map((f) => f.label);
    expect(labels).toEqual(expect.arrayContaining(["viens īpašnieks", "Beļģij", "2022"]));
  });

  it("papildinājums ar jaunu faktu (manuālie paliek) ir derīgs", () => {
    const ai = `${CITI_MANUAL} 2022. gadā auto ievests Latvijā.`;
    expect(findLostManualFacts(CITI_MANUAL, ai)).toEqual([]);
  });
});

describe("FLASH MAX: manuāli labots lauks", () => {
  const snapshot = (): FlashMaxDraftSnapshot => {
    const sourceBlocks = createDefaultSourceBlocks();
    sourceBlocks.csdd.comments = "<p>CSDD komentārs no AI.</p>";
    sourceBlocks.auto_records.oilChangeIntervalNotes = `<p>${OIL_MANUAL}</p>`;
    return { sourceBlocks, iriss: "", apskatesPlāns: "", tehniskoRiskuAnalize: "Vecs teksts.", hideCostBands: false, orderEdits: {} };
  };

  it("izvēlnes rindām: AI nospiedums sakrīt -> ai; labots -> manual; bez nospieduma -> unknown; tukšs -> empty", () => {
    const d = snapshot();
    const stamps = {
      [aiFieldJobScope({ field: "source_comment", blockKey: "csdd", targetField: "comments" })]: makeFieldOriginStamp("CSDD komentārs no AI."),
      [aiFieldJobScope({ field: "source_comment", blockKey: "auto_records", targetField: "oilChangeIntervalNotes" })]:
        makeFieldOriginStamp("Ražotāja intervāls: 30 000 km / 24 mēn."),
    };
    const o = flashMaxFieldOrigins(["csdd", "dealer_oil", "technical_risks", "summary"], d, stamps);
    expect(o).toEqual({ csdd: "ai", dealer_oil: "manual", technical_risks: "unknown", summary: "empty" });
  });

  it("noklusējumā papildināt; «pārrakstīt pilnībā» tikai ieķeksētajam laukam aiziet līdz ai_field darbam", () => {
    const d = snapshot();
    const selection = { ...defaultFlashMaxSelection(), overwriteManualIds: ["dealer_oil"] };
    const runs = expandFlashMaxRunJobs(flashMaxSelectedJobs(selection), d.sourceBlocks, selection.selectedIds);
    const steps = buildFlashMaxChainSteps(runs, selection);
    expect(steps.find((s) => s.runId === "dealer_oil")?.overwriteManual).toBe(true);
    expect(steps.find((s) => s.runId === "csdd")?.overwriteManual).toBeUndefined();
    const input = { steps, operatorNotes: "", ctx: { vin: "", listingUrl: "", customerName: "", notes: "" } };
    const oil = flashMaxStepJobSpec("cs_test", input, steps.findIndex((s) => s.runId === "dealer_oil"), d);
    const csdd = flashMaxStepJobSpec("cs_test", input, steps.findIndex((s) => s.runId === "csdd"), d);
    expect(oil.ok && (oil.spec.input as { overwriteManual?: boolean }).overwriteManual).toBe(true);
    expect(csdd.ok && (csdd.spec.input as { overwriteManual?: boolean }).overwriteManual).toBeUndefined();
  });

  it("✨ / API: overwriteManual tikai ar true", () => {
    const base = { field: "summary", existingDraftPlain: "x", operatorNotes: "", modelTier: "gemini-flash" };
    const a = parseOrderTaskJobInput(AI_FIELD_JOB_TYPE, "cs_test", { ...base, overwriteManual: "yes" });
    const b = parseOrderTaskJobInput(AI_FIELD_JOB_TYPE, "cs_test", { ...base, overwriteManual: true });
    expect(a.ok && (a.spec.input as { overwriteManual?: boolean }).overwriteManual).toBeUndefined();
    expect(b.ok && (b.spec.input as { overwriteManual?: boolean }).overwriteManual).toBe(true);
  });

  it("AI izmeta manuālos faktus -> solis «izlaists» (ķēde turpinās), ne kļūda", () => {
    const err = manualFactsKeptMessage([{ kind: "phrase", label: "nav droši zināms", key: "nav droši zināms" }]);
    expect(flashMaxOutcomeFromStepJob({ status: "error", error: err, result: undefined })).toEqual({ status: "skipped", detail: err });
    expect(flashMaxOutcomeFromStepJob({ status: "error", error: "AI: neizdevās", result: undefined }).status).toBe("error");
  });
});
