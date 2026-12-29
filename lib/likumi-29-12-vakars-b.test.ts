/**
 * Nila 29.12.2026 vakara lēmumi kodā - 2. daļa: atsaukumi (1), «ātrumkārba» (4), apgalvojumi tikai ar faktiem (5),
 * ieteikumu intervālu tabula (6), PROVIN Business un «šosejas režīms» (8). Bez AI izsaukumiem; teksti izdomāti.
 */
import { describe, expect, it } from "vitest";

import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import {
  ADMIN_SUMMARY_SECTION_INSPECTION_HEADING,
  ADMIN_SUMMARY_SECTION_RISK_HEADING,
} from "@/lib/admin-workspace-field-labels";
import {
  SERVICE_INTERVAL_TABLE,
  applyServiceIntervalGuards,
  allowedIntervalFigures,
  findInventedIntervalAdvice,
  resolveServiceIntervals,
  serviceIntervalsPromptBlock,
} from "@/lib/kb-service-intervals";
import { buildLawOrderContext } from "@/lib/law-order-context";
import { AI_INSPECTION_GENERAL_ETALON_RULES, AI_RISK_LANGUAGE_ETALON_RULES, AI_TECH_RISK_V2_TEXT_SYSTEM } from "@/lib/admin-ai-tech-risk-v2-prompts";
import {
  BUSINESS_SKIPPED_FLASHMAX_FIELDS,
  RECALL_DEALER_CHECK_SENTENCE_LV,
  ensureRecallDealerCheckSentence,
  findUnprovenCategoricalClaims,
  stripInPersonAdvice,
  stripRecallAnalysis,
} from "@/lib/law-29-12-guards";
import { checkAiCommentLint, checkOrderLawLint } from "@/lib/pre-pdf-ai-lint";
import { findProvinKbEntry } from "@/lib/provin-kb";
import { applyClientWordingReplacements, buildClientWordingPromptRules, findClientWordingHits } from "@/lib/provin-client-wording";
import { applySourceCommentFactGuards } from "@/lib/source-comment-fact-guards";
import { serviceIntervalsForOrder } from "@/lib/tech-risk-checklist-facts";

const lint = (label: string, text: string) => checkAiCommentLint([{ label, text }], { totalLossFound: false }).map((f) => f.id);

// -------------------------------------------------------------------------------------------
// 1. Atsaukumi
// -------------------------------------------------------------------------------------------

describe("1) atsaukumi: analīzes nav nekur, klātienē viens teikums", () => {
  const RISKS = [
    "Sadales ķēde\nN47 ķēde ir dzinēja aizmugurē, un šajā nobraukumā tās stāvoklis ir svarīgs.",
    "Ražotāja atsaukumi\nŠim modelim KBA datubāzē reģistrēti 2 atsaukumi par EGR vārstu. Atsaukumi šim VIN nav atrasti.",
    "Turbokompresors\nPie šī nobraukuma var parādīties gultņu nodilums. Ieteicams pie dīlera pārbaudīt atsaukumu kampaņas.",
  ].join("\n\n");

  it("riski / kopsavilkums: sadaļa «Ražotāja atsaukumi» un visi atsaukumu teikumi ārā", () => {
    const out = stripRecallAnalysis(RISKS, "synthesis");
    expect(out).not.toMatch(/atsaukum|KBA/iu);
    expect(out).toContain("Sadales ķēde\nN47 ķēde");
    expect(out).toContain("Turbokompresors\nPie šī nobraukuma var parādīties gultņu nodilums.");
    expect(stripRecallAnalysis(out, "synthesis")).toBe(out);
  });

  it("klātienes ieteikumi: Nila teikums vienreiz (arī, ja AI uzrakstīja savu atsaukumu ieteikumu)", () => {
    const insp = "Motora pārbaude\nDzinēju ieteicams iedarbināt aukstu.\n\nAtsaukumi\nPārdevējam jāpajautā, vai veiktas visas ražotāja atsaukumu kampaņas.";
    const out = ensureRecallDealerCheckSentence(insp);
    expect(out).toBe(`Motora pārbaude\nDzinēju ieteicams iedarbināt aukstu.\n\n${RECALL_DEALER_CHECK_SENTENCE_LV}`);
    expect(ensureRecallDealerCheckSentence(out)).toBe(out);
    expect(out.split(RECALL_DEALER_CHECK_SENTENCE_LV)).toHaveLength(2);
    expect(ensureRecallDealerCheckSentence("")).toBe(RECALL_DEALER_CHECK_SENTENCE_LV);
  });

  it("avota / dīlera režīms (tikai pirms PDF brīdinājumam; ģenerēšanu neaiztiek): konkrēts ieraksts paliek, analīze ārā", () => {
    const src =
      "Dīlera datos 02.08.2017 (13 659 km) fiksēta ražotāja kampaņa 23V-456 (degvielas sūkņa programmatūra). Šim modelim EU Safety Gate reģistrēti 3 atsaukumi. Atsaukumi netika konstatēti.";
    expect(stripRecallAnalysis(src, "source")).toBe("Dīlera datos 02.08.2017 (13 659 km) fiksēta ražotāja kampaņa 23V-456 (degvielas sūkņa programmatūra).");
    // Avotu komentāru ģenerēšanas sargs nemaina tekstu (Nils 29.12: strādājošos likumus nepazaudēt).
    expect(applySourceCommentFactGuards(src, { blockKey: "auto_records", sourceBlocks: createDefaultSourceBlocks() })).toBe(src);
  });

  it("pirms PDF: atsaukumu analīze riskos - brīdinājums; Nila teikums klātienē - nav brīdinājuma", () => {
    expect(lint(ADMIN_SUMMARY_SECTION_RISK_HEADING, RISKS)).toContain("law_recall_analysis");
    expect(lint(ADMIN_SUMMARY_SECTION_INSPECTION_HEADING, `Motora pārbaude.\n\n${RECALL_DEALER_CHECK_SENTENCE_LV}`)).not.toContain("law_recall_analysis");
    // Google atsauksmes nav atsaukumi.
    expect(stripRecallAnalysis("Klients atstāja atsauksmi.", "synthesis")).toBe("Klients atstāja atsauksmi.");
  });
});

// -------------------------------------------------------------------------------------------
// 4. «ātrumkārba»
// -------------------------------------------------------------------------------------------

describe("4) «ātrumkārba» visur: aizstāj ar pareizu locījumu, citātus un tulkojumus neaiztiek", () => {
  it.each([
    ["Pārnesumkārbas eļļa mainīta vienu reizi.", "Ātrumkārbas eļļa mainīta vienu reizi."],
    ["Auto ir aprīkots ar 8 pakāpju automātisko pārnesumkārbu.", "Auto ir aprīkots ar 8 pakāpju automātisko ātrumkārbu."],
    ["Divsajūgu pārnesumkārba DQ381 ir jutīga.", "Divsajūgu ātrumkārba DQ381 ir jutīga."],
    ["Pārbaudi pārnesumu kārbas darbību.", "Pārbaudi ātrumkārbas darbību."],
    ["Uzmanību pārnesumkārbai un pārnesumkārbā esošajai eļļai.", "Uzmanību ātrumkārbai un ātrumkārbā esošajai eļļai."],
    ["Abām pārnesumkārbām un pārnesumkārbās.", "Abām ātrumkārbām un ātrumkārbās."],
  ])("%s", (bad, good) => {
    expect(applyClientWordingReplacements(bad)).toBe(good);
    expect(findClientWordingHits(good).some((h) => h.id === "parnesumkarba")).toBe(false);
  });

  it("citāts no avota («…», „…”, (oriģināls)) un operatora teksts paliek", () => {
    const quoted = "Dīlera ierakstā: «Pārnesumkārbas eļļas maiņa» (2021).";
    expect(applyClientWordingReplacements(quoted)).toBe(quoted);
    const orig = "Pārnesumkārbas apkope (oriģināls)";
    expect(applyClientWordingReplacements(orig)).toBe(orig);
    const manual = "Pārnesumkārba darbojas labi.";
    expect(applyClientWordingReplacements(manual, { keep: manual })).toBe(manual);
    // Pārnesumi (gears) nav kārba.
    expect(applyClientWordingReplacements("Raustīšanās 2-3 pārnesumos.")).toBe("Raustīšanās 2-3 pārnesumos.");
  });

  it("Nila atsaukumu teikums un valodas etalons (zobsiksna, DMF trokšņi, gari eļļas intervāli) ir promptos", () => {
    expect(RECALL_DEALER_CHECK_SENTENCE_LV).toBe("Rekomendējam pie oficiālā dīlera pēc VIN pārbaudīt, vai automašīnai nav neizpildītu atsaukumu kampaņu.");
    expect(AI_RISK_LANGUAGE_ETALON_RULES).toContain("«šim dzinējam ir zobsiksna»");
    expect(AI_RISK_LANGUAGE_ETALON_RULES).toContain("«neritmiski trokšņi tukšgaitā»");
    expect(AI_RISK_LANGUAGE_ETALON_RULES).toContain("«šādi intervāli paātrina dzinēja mezglu nolietošanos»");
    expect(AI_TECH_RISK_V2_TEXT_SYSTEM).toContain(AI_RISK_LANGUAGE_ETALON_RULES);
    expect(AI_INSPECTION_GENERAL_ETALON_RULES).toContain(
      "«Salīdziniet VIN uz virsbūves ar dokumentiem un pārbaudiet abu atslēgu darbību. Izmēriet krāsas biezumu visām virsbūves detaļām. Diagnostikā nolasiet visu bloku kļūdu atmiņu. Rekomendējam pie oficiālā dīlera pēc VIN pārbaudīt, vai automašīnai nav neizpildītu atsaukumu kampaņu.»",
    );
  });

  it("prompts un KB paraugi saka «ātrumkārba»", () => {
    expect(buildClientWordingPromptRules()).toMatch(/„pārnesumkārba \/ pārnesumu kārba” → ātrumkārba/u);
  });
});

// -------------------------------------------------------------------------------------------
// 5. Apgalvojumi tikai ar faktiem
// -------------------------------------------------------------------------------------------

describe("5) kategoriski tikai ar faktu - citādi brīdinājums (teksts netiek mainīts)", () => {
  it("bez fakta - brīdinājums; ar faktu vai varbūtības formā - nav", () => {
    const bad = "Pie 166 000 km spararata nolietojums ir sagaidāms.";
    expect(findUnprovenCategoricalClaims(bad)).toEqual([bad]);
    expect(findUnprovenCategoricalClaims("Pie 166 000 km var būt sagaidāms spararata nolietojums.")).toEqual([]);
    expect(findUnprovenCategoricalClaims("Bremžu diski ir nolietoti - tas fiksēts 12.03.2024 apskates protokolā.")).toEqual([]);
    expect(findUnprovenCategoricalClaims("Sajūgs noteikti būs jāmaina.")).toHaveLength(1);
    expect(lint(ADMIN_SUMMARY_SECTION_RISK_HEADING, bad)).toContain("law_unproven_claim");
  });

  it("prompts saka noteikumu", () => {
    expect(buildClientWordingPromptRules()).toMatch(/Apgalvo tikai to, ko var pierādīt ar faktiem/u);
  });
});

// -------------------------------------------------------------------------------------------
// 6. Ieteikumu intervālu tabula
// -------------------------------------------------------------------------------------------

describe("6) intervālu tabula: skaitļi tikai no tabulas / KB, ieteikums pēc servisa fakta", () => {
  it("Nila skaitļi tabulā; DQ381 atzīmēts needs_confirmation, tekstā tikai 60-80 tūkst.", () => {
    expect(SERVICE_INTERVAL_TABLE.auto_gearbox_oil.recommendKm).toEqual([60000, 80000]);
    expect(SERVICE_INTERVAL_TABLE.zf8hp_oil.recommendKm).toEqual([60000, 80000]);
    expect(SERVICE_INTERVAL_TABLE.dsg_dq250_oil.recommendKm).toEqual([60000, 60000]);
    expect(SERVICE_INTERVAL_TABLE.dsg_dq381_oil).toMatchObject({ manufacturerKm: 120000, needsConfirmation: true });
    expect(SERVICE_INTERVAL_TABLE.dsg_dq381_oil.adviceLv).toBe("Rekomendējam ātrumkārbas eļļas maiņu veikt ik pēc 60-80 tūkst. km.");
    expect(SERVICE_INTERVAL_TABLE.dsg_dq381_oil.adviceLv).not.toMatch(/120/);
    expect(SERVICE_INTERVAL_TABLE.oil_pump_belt.recommendKm).toEqual([200000, 250000]);
    expect(SERVICE_INTERVAL_TABLE.dpf_particles.maxParticles).toBe(100000);
  });

  it("KB: EA288 (DFHA) zobsiksna 180 000-210 000 km + eļļas sūkņa siksna; DQ381 pēc kārbas koda", () => {
    expect(findProvinKbEntry("DFHA")?.raw.timing_recommend_km).toEqual([180000, 210000]);
    const entries = serviceIntervalsForOrder({ engineCode: "DFHA", gearboxText: "DQ381 (0GC)", gearbox: null, fuelRaw: "Dīzeļdegviela" });
    expect(entries.map((e) => e.key)).toEqual(["dsg_dq381_oil", "timing_belt", "oil_pump_belt", "dpf_particles"]);
    expect(entries.find((e) => e.key === "timing_belt")?.adviceLv).toBe(
      "Zobsiksnas maiņu rekomendējam plānot pie 180 000-210 000 km kopā ar ūdenssūkni un spriegotājiem.",
    );
    expect(serviceIntervalsPromptBlock(entries)).toContain("VIENĪGIE skaitļi");
  });

  it("nezināma kārba / dzinējs - nav skaitļa (neizdomā)", () => {
    expect(resolveServiceIntervals({ gearboxText: "", gearboxKind: "unknown" })).toEqual([]);
    expect(resolveServiceIntervals({ gearboxKind: "manual" })).toEqual([]);
    expect(serviceIntervalsPromptBlock([])).toMatch(/intervālus ar skaitļiem NERAKSTI/u);
    // Divsajūgu kārba bez zināma koda - nav DSG skaitļa.
    expect(resolveServiceIntervals({ gearboxText: "DSG", gearboxKind: "dct" })).toEqual([]);
  });

  it("pēc AI: izdomāts skaitlis ārā, pēc servisa fakta - Nila ieteikums (Passat DQ381 piemērs)", () => {
    const entries = resolveServiceIntervals({ gearboxText: "DQ381", gearboxKind: "dct" });
    const ai = "Ātrumkārbas eļļa pēc dīlera ierakstiem mainīta vienu reizi. Turbokompresoram rekomendējam pārbaudi ik pēc 50 000 km.";
    const out = applyServiceIntervalGuards(ai, entries);
    expect(out).toBe(
      "Ātrumkārbas eļļa pēc dīlera ierakstiem mainīta vienu reizi. Rekomendējam ātrumkārbas eļļas maiņu veikt ik pēc 60-80 tūkst. km. Turbokompresoram rekomendējam pārbaudi regulāri.",
    );
    expect(findInventedIntervalAdvice(out, entries)).toEqual([]);
    expect(applyServiceIntervalGuards(out, entries)).toBe(out);
    // Bez tabulas ieraksta - ieteikums paliek bez skaitļa, kods neko nepieliek.
    expect(applyServiceIntervalGuards(ai, [])).toBe(
      "Ātrumkārbas eļļa pēc dīlera ierakstiem mainīta vienu reizi. Turbokompresoram rekomendējam pārbaudi regulāri.",
    );
    // Tabulas skaitlis (tūkst. un pilnā formā) paliek.
    expect(allowedIntervalFigures(entries).has(60000)).toBe(true);
    const ok = "Rekomendējam eļļas maiņu ik pēc 60 000 - 80 000 km.";
    expect(applyServiceIntervalGuards(ok, entries)).toBe(ok);
  });
});

// -------------------------------------------------------------------------------------------
// 8. PROVIN Business + «šosejas režīms»
// -------------------------------------------------------------------------------------------

describe("8) Business: bez kopsavilkuma un klātienes; «šosejas režīms» aizliegts visiem produktiem", () => {
  it("FlashMax neģenerē kopsavilkumu un klātieni Business pasūtījumam", () => {
    expect(BUSINESS_SKIPPED_FLASHMAX_FIELDS.has("summary")).toBe(true);
    expect(BUSINESS_SKIPPED_FLASHMAX_FIELDS.has("inspection")).toBe(true);
    expect(BUSINESS_SKIPPED_FLASHMAX_FIELDS.has("mileage")).toBe(false);
  });

  it("klātienes teikumi nobraukumā / bojājumos ārā; fakts par tehnisko apskati paliek", () => {
    const t =
      "Bojājumu ierakstos nav fiksēts neviens nesošo daļu bojājums. Virsbūve jānovērtē klātienē ar krāsas biezuma mērītāju. 2024. gada tehniskajā apskatē fiksēti nolietoti bremžu diski.";
    expect(stripInPersonAdvice(t)).toBe(
      "Bojājumu ierakstos nav fiksēts neviens nesošo daļu bojājums. 2024. gada tehniskajā apskatē fiksēti nolietoti bremžu diski.",
    );
    const base = buildLawOrderContext({ sourceBlocks: createDefaultSourceBlocks(), vin: null, notes: "B2B business · partner_id=p_1" });
    const ids = checkOrderLawLint([{ label: "Nobraukuma vēsture", text: t }], base).map((f) => f.id);
    expect(ids).toContain("law_b2b_in_person");
  });

  it("«šosejas režīms» - palīgteikums vai teikums ārā (visos produktos), pirms PDF brīdinājums", () => {
    expect(applyClientWordingReplacements("Temps ir ap 32 000 km gadā, kas liecina par ekspluatāciju šosejas režīmā.")).toBe(
      "Temps ir ap 32 000 km gadā.",
    );
    expect(applyClientWordingReplacements("Pirmais īpašnieks auto turēja 21 dienu. Dati liecina, ka auto pamatā ekspluatēts pa šoseju.")).toBe(
      "Pirmais īpašnieks auto turēja 21 dienu.",
    );
    expect(lint("Nobraukuma vēsture", "Auto galvenokārt braukts pa šoseju.")).toContain("law_wording_sosejas_rezims");
    expect(applyClientWordingReplacements("Šoseja un pilsēta.")).toBe("Šoseja un pilsēta.");
  });
});
