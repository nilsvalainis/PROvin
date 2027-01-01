/**
 * LIKUMS «DPF pie ārvalsts apskates» (Nils 29.12.2026). Dati izdomāti (VIN, numuru, modeļu nav).
 */
import { describe, expect, it } from "vitest";
import { applyClientReportDynamicTranslations } from "@/lib/client-report-dynamic-i18n";
import { isCodeProtectedSentence } from "@/lib/code-protected-sentences";
import { isCsddForeignInspectionPermit } from "@/lib/csdd-registry-signals";
import {
  DPF_LAW_SENTENCES,
  dpfForeignInspectionLaw,
  dpfForeignInspectionTextOf,
  dpfLawFactLine,
  ensureDpfForeignInspectionRisk,
  missesDpfForeignInspectionDiagnostics,
  textHasDpfDiagnostics,
  type DpfLawForm,
} from "@/lib/dpf-foreign-inspection-law";
import { emptyCsddFields, mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { buildLawOrderContext } from "@/lib/law-order-context";
import { checkAiCommentLint } from "@/lib/pre-pdf-ai-lint";
import { ADMIN_SUMMARY_SECTION_RISK_HEADING } from "@/lib/admin-workspace-field-labels";
import { findProvinKbEntry, loadProvinKbCatalog } from "@/lib/provin-kb";

const FOREIGN = "Atļauja piedalīties ceļu satiksmē bez kontroles veikšanas, ja derīga ārvalstī izsniegtā atļauja piedalīties ceļu satiksmē";

const PASSAT: DpfLawForm = {
  fuelType: "Dīzeļdegviela",
  firstRegistration: "28.09.2020",
  modelYear: "2020",
  prevInspectionBlock: { inspectionType: FOREIGN, inspectionDateText: "15.10.2026" },
  technicalInspectionHistory: [],
};

const RISKS = "Sadales siksna un ūdens sūknis jāpārbauda pēc servisa ierakstiem.\n\nEGR dzesētājs pilsētas braukšanā var aizsērēt.";

describe("DPF pie ārvalsts apskates - nosacījums", () => {
  it("izpildās: dīzelis, reģ. 2020, pēdējā apskate ārvalstī, mērījuma nav", () => {
    const r = dpfForeignInspectionLaw(PASSAT);
    expect(r.status).toBe("applies");
    expect(r.reason).toMatch(/dīzelis/);
  });

  it("atpazīst arī saīsinātu un citādi rakstītu ārvalsts apskates veidu", () => {
    for (const t of [
      FOREIGN,
      "Atļauja piedalīties ceļu satiksmē bez kontroles veikšanas",
      "atļauja piedalīties ceļu satiksmē bez kontroles veikšanas, ja derīga ārvalstī izsniegtā atļauja",
      "Ārvalstī izsniegtā atļauja piedalīties ceļu satiksmē",
    ]) {
      expect(isCsddForeignInspectionPermit(t), t).toBe(true);
    }
    expect(dpfForeignInspectionLaw({ ...PASSAT, prevInspectionBlock: { inspectionType: "Atļauja piedalīties ceļu satiksmē bez kontroles veikšanas", inspectionDateText: "15.10.2026" } }).status).toBe("applies");
  });

  it("izpildās arī, ja ārvalsts apskate ir tikai vēsturē un tā ir jaunākā", () => {
    const form: DpfLawForm = {
      ...PASSAT,
      prevInspectionBlock: null,
      technicalInspectionHistory: [{ date: "15.10.2026", inspectionType: FOREIGN }],
    };
    expect(dpfForeignInspectionLaw(form).status).toBe("applies");
  });

  it("neizpildās: benzīns", () => {
    expect(dpfForeignInspectionLaw({ ...PASSAT, fuelType: "Benzīns" }).status).toBe("not_applicable");
  });

  it("izpildās arī dīzeļa hibrīdam; benzīna hibrīdam nē", () => {
    expect(dpfForeignInspectionLaw({ ...PASSAT, fuelType: "Dīzeļdegviela/Elektrība" }).status).toBe("applies");
    expect(dpfForeignInspectionLaw({ ...PASSAT, fuelType: "Diesel hybrid" }).status).toBe("applies");
    expect(dpfForeignInspectionLaw({ ...PASSAT, fuelType: "Benzīns/Elektrība" }).status).toBe("not_applicable");
  });

  it("neizpildās: pirmā reģistrācija 2012", () => {
    const r = dpfForeignInspectionLaw({ ...PASSAT, firstRegistration: "30.06.2012", modelYear: "2012" });
    expect(r.status).toBe("not_applicable");
    expect(r.reason).toMatch(/2013/);
  });

  it("robeža: 01.01.2013 ir iekļauta, 31.12.2012 nav", () => {
    expect(dpfForeignInspectionLaw({ ...PASSAT, firstRegistration: "01.01.2013" }).status).toBe("applies");
    expect(dpfForeignInspectionLaw({ ...PASSAT, firstRegistration: "31.12.2012" }).status).toBe("not_applicable");
  });

  it("neizpildās: Latvijas apskate ar daļiņu mērījumu (vērtību drīkst minēt)", () => {
    const form: DpfLawForm = {
      ...PASSAT,
      prevInspectionBlock: { inspectionType: "Periodiskā tehniskā apskate", inspectionDateText: "15.10.2026", particleNumber: "44900" },
    };
    expect(dpfForeignInspectionLaw(form).status).toBe("not_applicable");
    const withOlderMeasured: DpfLawForm = {
      ...PASSAT,
      technicalInspectionHistory: [{ date: "01.03.2024", inspectionType: "Periodiskā tehniskā apskate", particleNumber: "44900" }],
    };
    const r = dpfForeignInspectionLaw(withOlderMeasured);
    expect(r.status).toBe("not_applicable");
    expect(r.measuredParticles).toBe("44900");
    expect(r.reason).toMatch(/44 900/);
  });

  it("neizpildās: pēdējā apskate veikta Latvijā", () => {
    const form: DpfLawForm = { ...PASSAT, prevInspectionBlock: { inspectionType: "Periodiskā tehniskā apskate", inspectionDateText: "15.10.2026" } };
    expect(dpfForeignInspectionLaw(form).status).toBe("not_applicable");
  });

  it("nav CSDD datu = nezināms, nekas netiek apgalvots", () => {
    for (const form of [null, undefined, {}, { fuelType: "Dīzeļdegviela" }, { ...PASSAT, firstRegistration: "", modelYear: "" }, { ...PASSAT, prevInspectionBlock: null }, { ...PASSAT, fuelType: "" }] as (DpfLawForm | null | undefined)[]) {
      expect(dpfForeignInspectionLaw(form).status).toBe("unknown");
      expect(ensureDpfForeignInspectionRisk(RISKS, form)).toBe(RISKS);
      expect(missesDpfForeignInspectionDiagnostics(RISKS, form)).toBe(false);
      expect(dpfLawFactLine(form)).toBeNull();
    }
  });
});

describe("DPF pie ārvalsts apskates - teksts", () => {
  it("ieliek sadaļu ar visiem faktiem; atkārtota ielikšana nedublē", () => {
    const out = ensureDpfForeignInspectionRisk(RISKS, PASSAT);
    expect(out).toContain("Daļiņu filtrs\n");
    expect(out).toMatch(/Pirms iegādes jāveic sodrēju filtra \(DPF\) diagnostika ar atgāzu pārbaudi \(cieto daļiņu skaita mērījumu\)/);
    expect(out).toMatch(/Latvijā atgāzu cieto daļiņu mērījums apskatē vēl nav veikts, jo ir atzīta ārvalstī izsniegta apskate/);
    expect(out).toMatch(/nepārsniedz 100 000 cieto daļiņu\.$/m);
    expect(out).not.toMatch(/cm⁻³|см⁻³/);
    expect(ensureDpfForeignInspectionRisk(out, PASSAT)).toBe(out);
    expect(textHasDpfDiagnostics(out)).toBe(true);
    expect(out).not.toMatch(/\bkait|eksper|€|EUR|—|–/i);
  });

  it("nepievieno, ja AI jau uzrakstījis DPF diagnostiku", () => {
    const ai = `${RISKS}\n\nPirms iegādes jāveic DPF diagnostika ar cieto daļiņu skaita mērījumu.`;
    expect(textHasDpfDiagnostics(ai)).toBe(true);
    expect(ensureDpfForeignInspectionRisk(ai, PASSAT)).toBe(ai);
    expect(missesDpfForeignInspectionDiagnostics(ai, PASSAT)).toBe(false);
  });

  it("DPF pieminēts bez diagnostikas - vēl joprojām pievieno", () => {
    const ai = `${RISKS}\n\nDPF pilsētas braukšanā var aizsērēt.`;
    expect(textHasDpfDiagnostics(ai)).toBe(false);
    expect(ensureDpfForeignInspectionRisk(ai, PASSAT)).toContain("diagnostika ar atgāzu pārbaudi");
  });

  it("ieliek pirms bojājumu seku astes", () => {
    const withTail = `${RISKS}\n\nBojājumu tehniskās sekas\nVirsbūve remontēta.`;
    const out = ensureDpfForeignInspectionRisk(withTail, PASSAT);
    expect(out.indexOf("Daļiņu filtrs")).toBeLessThan(out.indexOf("Bojājumu tehniskās sekas"));
  });

  it("visās valodās: EN/RU/DE teksts un nedublēšanās", () => {
    for (const lang of ["en", "ru", "de"] as const) {
      const text = lang === "en" ? "The timing belt should be checked." : lang === "ru" ? "Ремень ГРМ нужно проверить." : "Der Zahnriemen sollte geprüft werden.";
      const out = ensureDpfForeignInspectionRisk(text, PASSAT);
      expect(out).toContain(DPF_LAW_SENTENCES.s2[lang]);
      expect(textHasDpfDiagnostics(out)).toBe(true);
      expect(ensureDpfForeignInspectionRisk(out, PASSAT)).toBe(out);
    }
  });

  it("PDF tulkojums EN/RU/DE aizstāj teikumus ar gataviem tekstiem; teikumi ir kodā aizsargāti", () => {
    const lv = dpfForeignInspectionTextOf("lv");
    for (const lang of ["en", "ru", "de"] as const) {
      const html = `<html><body><p>${lv}</p></body></html>`;
      expect(applyClientReportDynamicTranslations(html, lang)).toContain(dpfForeignInspectionTextOf(lang));
    }
    for (const s of Object.values(DPF_LAW_SENTENCES)) expect(isCodeProtectedSentence(s.lv)).toBe(true);
  });

  it("faktu rinda promptam tikai, kad likums attiecas", () => {
    expect(dpfLawFactLine(PASSAT)).toMatch(/OBLIGĀTI.*DPF diagnostika/);
    expect(dpfLawFactLine({ ...PASSAT, fuelType: "Benzīns" })).toBeNull();
  });
});

describe("DPF pie ārvalsts apskates - pārbaude pirms PDF", () => {
  const orderFor = (fuelType: string) => {
    const b = mergeSourceBlocksWithDefaults({} as WorkspaceSourceBlocks);
    const csdd = { ...emptyCsddFields(), fuelType, firstRegistration: "28.09.2020", modelYear: "2020", prevInspectionBlock: { ...emptyCsddFields().prevInspectionBlock, inspectionType: FOREIGN, inspectionDateText: "15.10.2026" } };
    return buildLawOrderContext({ sourceBlocks: { ...b, csdd } as WorkspaceSourceBlocks, vin: null });
  };
  const ids = (order: ReturnType<typeof orderFor>, text: string) =>
    checkAiCommentLint([{ label: ADMIN_SUMMARY_SECTION_RISK_HEADING, text }], { totalLossFound: false, order }).map((f) => f.id);

  it("brīdina, ja DPF diagnostikas nav; ar tekstu - nē", () => {
    const order = orderFor("Dīzeļdegviela");
    expect(ids(order, RISKS)).toContain("law_dpf_foreign_inspection");
    expect(ids(order, ensureDpfForeignInspectionRisk(RISKS, PASSAT))).not.toContain("law_dpf_foreign_inspection");
  });

  it("nebrīdina, ja likums neattiecas", () => {
    expect(ids(orderFor("Benzīns"), RISKS)).not.toContain("law_dpf_foreign_inspection");
  });
});

describe("EA288 KB: DFHA", () => {
  it("DFHA atrod EA288 ierakstu ar otro siksnu, spararatu un garajiem intervāliem", () => {
    const e = findProvinKbEntry("DFHA", loadProvinKbCatalog());
    expect(e?.code).toBe("EA288");
    expect(e?.aliases).toContain("DFHA");
    const comps = e!.faults.map((f) => f.component).join("|");
    expect(comps).toMatch(/eļļas sūkņa piedziņas zobsiksna/);
    expect(comps).toMatch(/divmasu spararats/);
    expect(comps).toMatch(/garie mainīgie eļļas maiņas intervāli/);
    expect(comps).toMatch(/SCR\/AdBlue/);
    expect(e!.raw.timing_secondary_status).toBe("unconfirmed");
    expect(e!.faults.filter((f) => f.confidence === "unconfirmed").length).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(e!.raw)).not.toMatch(/€|\bEUR\b|\bkaite\b|eksper/i);
  });
});
