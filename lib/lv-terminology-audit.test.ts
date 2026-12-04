import { describe, expect, it } from "vitest";
import {
  LV_TERMS_BASELINE_KEYS,
  LV_TERMS_KNOWN_DEBT_COUNT,
  findingKey,
  isLikelySourceCommentLine,
  lineHasUnicodeDashDebt,
  scanLvTerminologyDebt,
} from "@/lib/lv-terminology-audit";

describe("lv-terminology-audit skeneris", () => {
  it("komentāru rindas nesaskaita kā UI parādu", () => {
    expect(isLikelySourceCommentLine("  // foo — bar")).toBe(true);
    expect(isLikelySourceCommentLine("  /** foo — bar */")).toBe(true);
    expect(isLikelySourceCommentLine("{/* Hero — centrēts */}")).toBe(true);
    expect(lineHasUnicodeDashDebt('return "Kļūda — mēģini";')).toBe(true);
  });

  it("zināmais parāda skaits atbilst skenējumam (sargā no jauniem)", () => {
    const live = scanLvTerminologyDebt();
    expect(live).toHaveLength(LV_TERMS_KNOWN_DEBT_COUNT);
    expect([...live.map(findingKey)].sort()).toEqual([...LV_TERMS_BASELINE_KEYS].sort());
  });

  it("messages/lv un components nav angļu «dealer data»", () => {
    const hits = scanLvTerminologyDebt().filter((f) => f.ruleId === "en_dealer_data");
    expect(hits).toHaveLength(0);
  });
});

describe("lv-terminology audit - automātiskais parāds (unicode svītra)", () => {
  const debt = scanLvTerminologyDebt();
  for (const f of debt) {
    it.todo(`[P2] ${f.file}:${f.line} - aizstāt ar īso defisi: ${f.excerpt.slice(0, 80)}`);
  }
});

describe("lv-terminology audit - rokas inventārs (2. solis)", () => {
  it.todo("[P1] messages/lv/faq.json - «Dīlera dati» / «oficiālā dīlera servisa dati» salāgot ar kanonu «Oficiālā dīlera dati»");
  it.todo("[P1] messages/lv/partner.json - B2B produkts «DĪLERA DATI» vs klienta atskaite «Oficiālā dīlera dati» (vai saīsinājums atļauts)");
  it.todo("[P1] components/admin/AdminSidebar.tsx:80 - izvēlne «Dīlera dati» vs OFICIĀLĀ DĪLERA DATI PDF");
  it.todo("[P2] Mēģini vēlreiz (publika messages/lv) vs Mēģināt vēlreiz (admin pogas) - vienota forma");
  it.todo("[P2] Saglabā… (vienotais elipses simbols) vs Saglabā... (trīs punkti) admin komponentēs");
  it.todo("[P2] lib/admin-ai.ts / lib/admin-gemini.ts - operatora kļūdu teksti ar em dash ārpus skenera");
  it.todo("[P2] app/api/admin/copilot/route.ts - em dash kā tukšuma vietturis operatora kopsavilkumā");
  it.todo("[P3] messages/lv/faq.json - tu formā («tavu auto») pret legal/formālāku Jūs/Klients");
  it.todo("lēmums Claude/Nils - publiskā vietnē tu vai Jūs; admin - tu, B2B partneris - Jūs?");
  it.todo("[P3] IRISS moduļi: UI «Pavadzīme/Pavadzīmes»; kods waybill* (nav jāmaina, tikai dokumentācija)");
  it.todo("[P3] IRISS «Autoparks» / «Loģistika» - konsekventi ADMIN_NAV_LABELS; neatvērt angliski");
});