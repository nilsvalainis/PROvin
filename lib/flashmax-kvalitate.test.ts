/** FLASH MAX kvalitāte (22.12.2026): pierādījumi, dublikāti starp riskiem un apskati. Izdomāti dati, bez AI. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import golden from "@/lib/ai-eval/fixtures/golden-comments.json";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { runDeterministicCritic } from "@/lib/ai-critic";
import { FLASH_MAX_REVIEW_SOURCES_MAX_CHARS, buildFlashMaxReviewSourceEvidence, shareCharBudget } from "@/lib/flash-max-review-evidence";
import { findUncheckedNegativeClaims } from "@/lib/law-order-guards";
import type { OrderVinScanRecord } from "@/lib/order-vin-scan";
import { dropRiskInspectionDuplicates, findRiskInspectionDuplicates } from "@/lib/risk-inspection-dedupe";
import { vinScanEvidenceText } from "@/lib/vin-scan-evidence";

const base = { country: "EU", detail: "", openUrl: null };
const SCAN = {
  indicators: [
    { ...base, id: "nicb", label: "NICB VINCheck", status: "none", summary: "" },
    { ...base, id: "stat_vin", label: "stat.vin", status: "blocked", summary: "Cloudflare" },
    {
      ...base,
      id: "eu_safety_gate",
      label: "ES Safety Gate",
      status: "found",
      summary: "2 brīdinājumi modelim",
      recalls: [{ date: "12.03.2022", title: "Bremžu šļūtenes noplūde" }],
      media: { photoUrls: ["https://example.com/a.jpg"] },
    },
  ],
} as unknown as Pick<OrderVinScanRecord, "indicators">;

function citi(...texts: string[]) {
  const b = createDefaultSourceBlocks();
  const proto = b.citi_avoti.sections[0]!;
  b.citi_avoti = { ...b.citi_avoti, sections: texts.map((t, i) => ({ ...proto, label: `Dokuments ${i + 1}`, comments: "", rawUnprocessedData: t })) };
  return b;
}
const lines = (n: number, tag: string) => Array.from({ length: n }, (_, i) => `${tag} rinda ${i} ar kādu garāku servisa ieraksta tekstu`).join("\n");

describe("FLASH MAX pierādījumi", () => {
  it("VIN SCAN: fakti un «pārbaudīts, ieraksta nav»; bloķēts avots un attēlu saites - nē", () => {
    const t = vinScanEvidenceText(SCAN);
    expect(t).toContain("12.03.2022 Bremžu šļūtenes noplūde");
    expect(t).toMatch(/NICB VINCheck.*zādzības un total loss pārbaude: pārbaudīts, ieraksta nav/);
    expect(t).not.toMatch(/stat\.vin|https?:/);
    expect(vinScanEvidenceText(null)).toBe("");
  });

  it("Safety Gate fakts nonāk pārbaudē - critic to vairs nesauc par nepamatotu", () => {
    const text = "Šim modelim ES Safety Gate reģistrēja bremžu šļūtenes brīdinājumu.";
    const run = (evidenceText: string) => runDeterministicCritic([{ id: "technical_risks", label: "r", text }], { evidenceText, intermediary: false });
    const blocks = createDefaultSourceBlocks();
    expect(run(buildFlashMaxReviewSourceEvidence(blocks))).toHaveLength(1);
    expect(run(buildFlashMaxReviewSourceEvidence(blocks, { vinScan: SCAN }))).toEqual([]);
  });

  it("«Citi avoti»: otrā un trešā sadaļa redzama arī pēc garas pirmās; īsā nav apgriezta", () => {
    const ev = buildFlashMaxReviewSourceEvidence(citi(lines(400, "Pirmais"), "Apskate Jelgavā 05.05.2023.", lines(100, "Trešais")));
    expect(ev).toContain("Apskate Jelgavā 05.05.2023.");
    expect(ev).toContain("Trešais rinda 50 ");
    expect(ev).toContain("Dokuments 2");
    expect(ev.length).toBeLessThan(13_000);
  });

  it("taupīgi: iekopētas rindas neatkārto, bet to pasaka; kopējie griesti ievēroti", () => {
    const same = lines(20, "Kopīgs");
    const ev = buildFlashMaxReviewSourceEvidence(citi(same, `${same}\nJauns fakts 2024. gadā.`));
    expect(ev.split("Kopīgs rinda 7 ").length - 1).toBe(1);
    expect(ev).toContain("(20 rindas jau ir avotos augstāk)");
    expect(ev).toContain("Jauns fakts 2024. gadā.");
    expect(ev.length).toBeLessThan(FLASH_MAX_REVIEW_SOURCES_MAX_CHARS);
  });

  it("rinda, kas nosauktajā avotā tika apgriezta, «Citos avotos» paliek", () => {
    const b = citi("");
    const lost = "Unikāla rinda par garantijas remontu 14.08.2022. ar pilnu aprakstu";
    b.csdd = { ...b.csdd, rawUnprocessedData: `${lines(200, "CSDD")}\n${lost}` };
    b.citi_avoti = citi(lost).citi_avoti;
    expect(buildFlashMaxReviewSourceEvidence(b)).toContain(lost);
  });

  it("VIN SCAN bez atbildējuša atsaukumu avota nav atsaukumu pārbaude; Safety Gate ir tikai modelis", () => {
    const ev = buildFlashMaxReviewSourceEvidence(createDefaultSourceBlocks(), { vinScan: SCAN });
    expect(findUncheckedNegativeClaims("Neizpildītu atsaukumu nav.", ev).map((x) => x.topic.id)).toEqual(["recall"]);
    expect(findUncheckedNegativeClaims("Zādzības nav fiksētas.", ev)).toEqual([]);
    expect(findUncheckedNegativeClaims("Šim modelim jaunu atsaukumu nav.", ev)).toEqual([]);
  });

  it("budžeta dalīšana: īsie saņem visu, garie dala atlikumu", () => {
    expect(shareCharBudget([100, 9_000, 9_000], 6_100)).toEqual([100, 3_000, 3_000]);
    expect(shareCharBudget([10, 20], 1_000)).toEqual([10, 20]);
    expect(shareCharBudget([], 100)).toEqual([]);
  });
});

describe("dublikāti starp riskiem un apskati", () => {
  const RISKS = "Divmasu spararats\nŠajā nobraukuma posmā divmasu spararats var radīt vibrāciju un klaudzošu troksni tukšgaitā.";
  const DUP = "Divmasu spararats šajā nobraukuma posmā var radīt vibrāciju un klaudzošu troksni tukšgaitā.";
  const ACTION = "Divmasu spararatu šajā nobraukuma posmā pārbauda, klausoties vibrāciju un klaudzošu troksni tukšgaitā.";

  it("gandrīz vienāds teikums ārā; teikums ar darbību un citi - paliek", () => {
    expect(dropRiskInspectionDuplicates(`Virsbūve jāmēra. ${DUP}`, RISKS)).toBe("Virsbūve jāmēra.");
    expect(findRiskInspectionDuplicates(ACTION, RISKS)).toEqual([]);
    expect(findRiskInspectionDuplicates("Spararats var vibrēt.", RISKS)).toEqual([]);
  });

  it("ar roku rakstītu teikumu un vienīgo teikumu neizdzēš", () => {
    expect(dropRiskInspectionDuplicates(`Virsbūve jāmēra. ${DUP}`, RISKS, DUP)).toContain(DUP);
    expect(dropRiskInspectionDuplicates(DUP, RISKS)).toBe(DUP);
  });

  it("critic: ieteikums dzēst apskatē, ne riskos", () => {
    const f = runDeterministicCritic(
      [{ id: "technical_risks", label: "r", text: RISKS }, { id: "inspection", label: "a", text: `Virsbūve jāmēra. ${DUP}` }],
      { evidenceText: "", intermediary: false },
    );
    expect(f).toEqual([expect.objectContaining({ fieldId: "inspection", kind: "atkartojums", find: DUP, replace: "" })]);
  });

  it("etaloni: riski pret apskati - nevienas viltus trauksmes", () => {
    const of = (field: string) => golden.filter((g) => g.expectPass && g.field === field).map((g) => g.text).join("\n\n");
    expect(findRiskInspectionDuplicates(of("inspection"), of("technical_risks"))).toEqual([]);
    const md = readFileSync(path.join(process.cwd(), "data/kb/examples/04-few-shot-paraugi.md"), "utf8");
    const at = md.search(/^## 2\./m);
    expect(at).toBeGreaterThan(0);
    expect(findRiskInspectionDuplicates(md.slice(at), md.slice(0, at))).toEqual([]);
  });
});
