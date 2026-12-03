/**
 * 03.12.2026 (Nils): e.csdd vecajā formātā «Tehniskie dati» galva = jaunākā apskate (atkārtotā pārbaude),
 * «Iepriekšējās apskates dati» = pamatpārbaude ar vērtējumu 2. Atkārtotā netika rādīta - klients varēja domāt,
 * ka apskate nav izieta. VIN/numurs viltoti.
 */
import { describe, expect, it } from "vitest";
import { emptyCsddFields, repairWorkspaceSourceBlocks, createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { applyCsddPasteToForm, backfillCsddExtendedFromRaw, parseCsddPaste } from "@/lib/csdd-paste-parse";
import {
  CSDD_FOLLOW_UP_PREV_CAPTION_FIXED,
  CSDD_LATER_RECORD_TEXT,
  parseCurrentInspectionAboveIeprieksejas,
  parseTechnicalInspectionHistory,
  resolveCsddInspectionDisplay,
  resolvePrevInspectionBlockFromRaw,
} from "@/lib/csdd-extended-parse";
import { buildPreviousInspectionBlockHtml } from "@/lib/csdd-inspection-history-html";
import { buildCsddAvotuZoneHtml } from "@/lib/client-report-html";
import { parseCsddMeasurements } from "@/lib/csdd-bloki";
import { applyClientReportStaticTranslations } from "@/lib/client-report-i18n";

const RAW = `Tehniskie dati
Pārbaudes veids:\tAtkārtota pārbaude
Reģistrācijas statuss:\tUzskaitē
Marka, modelis:\tBMW 320
Reģistrācijas numurs:\tAA0000
Pirmās reģistrācijas datums:\t29.07.2009
Emisiju standarts:\tEuro 5 A
Nākamās apskates datums:\t30.04.2027
Odometra rādījums:\t373669
Novērtējums:\t0 - Teicamā tehniskā stāvoklī
CO2:\t130
Degvielas veids:\tDīzeļdegviela
Motora maksimālā jauda (kW):\t130
Motora tilpums (cm3):\t1995
Pilna masa (kg):\t2045
Pašmasa (kg):\t1580

Būtiski bojājumi CSNg
Informācija no policijas:
Nav
Informācija no apdrošinātājiem:
Nav

Nobraukuma vēsture LV
Datums:\tOdometrs\tNobraukums
20.04.2026\t373669\t542
08.04.2026\t373127\t21415
07.04.2025\t351712\t2556
06.03.2025\t349156\t18118
01.03.2024\t331038\t331038

Transportlīdzekļa ekspluatācijas nodoklis
93,00 EUR\t- uz gadu (pilnā apmērā)

Iepriekšējās apskates dati
Pārbaudes veids:\tPamatpārbaude
Nākamās apskates datums:\t08.05.2026
Odometra rādījums:\t373127
Novērtējums:\t2 - Ar mēneša laikā labojamiem defektiem
Dūmainības koeficients (m-1):\t0.02
Kods\tNovērtējums:\tTrūkumi vai bojājumi
4.1.4.\t2\tPrasībām neatbilstošs gaismas avots kreisajā galvenajā lukturī.
5.2.3.\t2\tNeatbilstoši uzstādītas riepas.
Ass\tKreisais\tLabais\tBremžu tips
1\t1.57\t1.65\tD

Informācija sagatavota elektroniski 02.12.2026 19:56:10 no CSDD transportlīdzekļu un to vadītāju valsts nozīmes reģistra.
`;

function freshForm() {
  return applyCsddPasteToForm(emptyCsddFields(), RAW, parseCsddPaste(RAW));
}

describe("CSDD atkārtotā pārbaude virs «Iepriekšējās apskates dati» (03.12)", () => {
  it("galvu «Tehniskie dati» parsē kā jaunāko apskati ar datumu no nobraukuma", () => {
    const cur = parseCurrentInspectionAboveIeprieksejas(RAW);
    expect(cur?.row.date).toBe("20.04.2026");
    expect(cur?.row.inspectionType).toBe("Atkārtota pārbaude");
    expect(cur?.row.ratingLabel).toMatch(/^0 - Teicamā/);
    expect(cur?.row.defects).toEqual([]);
    expect(cur?.odometer).toBe("373669");
    expect(cur?.nextInspectionDateText).toBe("30.04.2027");
  });

  it("vēsturē abas apskates, jaunākā augšā; bloks paliek 08.04 pamatpārbaude", () => {
    const ta = parseTechnicalInspectionHistory(RAW);
    expect(ta.map((r) => r.date)).toEqual(["20.04.2026", "08.04.2026"]);
    expect(ta[1]!.defects).toHaveLength(2);
    expect(resolvePrevInspectionBlockFromRaw(RAW).inspectionDateText).toBe("08.04.2026");
  });

  it("ielīmējot raw - pēdējās apskates datums ir 20.04, nākamā 30.04.2027", () => {
    const f = freshForm();
    expect(f.prevInspectionDate).toBe("2026-04-20");
    expect(f.nextInspectionDate).toBe("2027-04-30");
  });

  it("atkārtotā bez datuma nobraukumā - neizdomā rindu", () => {
    const raw = RAW.replace("20.04.2026\t373669\t542\n", "");
    expect(parseCurrentInspectionAboveIeprieksejas(raw)).toBeNull();
    expect(parseTechnicalInspectionHistory(raw).map((r) => r.date)).toEqual(["08.04.2026"]);
  });

  it("vecs saglabāts melnraksts (tikai 08.04) - backfill pievieno 20.04 un pārceļ datumu", () => {
    const fresh = freshForm();
    const stored = {
      ...fresh,
      prevInspectionDate: "2026-04-08",
      technicalInspectionHistory: fresh.technicalInspectionHistory.filter((r) => r.date === "08.04.2026"),
    };
    const out = backfillCsddExtendedFromRaw(stored);
    expect(out.technicalInspectionHistory.map((r) => r.date)).toEqual(["20.04.2026", "08.04.2026"]);
    expect(out.prevInspectionDate).toBe("2026-04-20");
    // Ielādes ceļš (admin + PDF) iet caur repair.
    const blocks = repairWorkspaceSourceBlocks({ ...createDefaultSourceBlocks(), csdd: stored });
    expect(blocks.csdd.technicalInspectionHistory[0]!.date).toBe("20.04.2026");
    // Atkārtoti - nemainās (idempotents).
    expect(backfillCsddExtendedFromRaw(out)).toBe(out);
  });

  it("displejs: atkārtotā pirmā ar km un faktisko termiņu, bloka 08.05 termiņš paslēpts", () => {
    const f = freshForm();
    const d = resolveCsddInspectionDisplay(f.prevInspectionBlock, f.technicalInspectionHistory, f.prevInspectionDate, {
      mileageHistory: f.mileageHistory,
      nextInspectionDateIso: f.nextInspectionDate,
    });
    expect(d.showPrevBlock).toBe(true);
    expect(d.followUp?.row.date).toBe("20.04.2026");
    expect(d.followUp?.odometer).toBe("373669");
    expect(d.followUp?.passed).toBe(true);
    expect(d.followUp?.nextInspectionDateText).toBe("30.04.2027");
    expect(d.hidePrevNextDate).toBe(true);
    expect(d.historyRows).toEqual([]);
  });

  it("PDF: atkārtotā augšā «Izieta», tad paraksts un 08.04 defekti; 08.05.2026 nav", () => {
    const f = freshForm();
    const html = buildCsddAvotuZoneHtml(f);
    const iFollow = html.indexOf("20.04.2026 · Atkārtota pārbaude · 373 669 km · Novērtējums 0");
    const iCaption = html.indexOf(CSDD_FOLLOW_UP_PREV_CAPTION_FIXED);
    const iPrev = html.indexOf("08.04.2026 · Pamatpārbaude · 373 127 km");
    expect(iFollow).toBeGreaterThan(-1);
    expect(iCaption).toBeGreaterThan(iFollow);
    expect(iPrev).toBeGreaterThan(iCaption);
    expect(html).toContain(">Izieta</span>");
    expect(html).toContain("30.04.2027");
    expect(html).not.toContain("08.05.2026");
    expect(html).toContain("Neatbilstoši uzstādītas riepas.");
  });

  it("PDF EN/RU tulkojumi parakstam un statusam", () => {
    const html = buildCsddAvotuZoneHtml(freshForm());
    const en = applyClientReportStaticTranslations(html, "en");
    expect(en).toContain("Previous inspection - defects fixed at the re-inspection");
    expect(en).toContain(">Passed</span>");
    const ru = applyClientReportStaticTranslations(html, "ru");
    expect(ru).toContain("Предыдущий техосмотр - дефекты устранены при повторной проверке");
    expect(ru).toContain(">Пройден</span>");
  });

  it("nav atkārtotās rindas, bet nobraukumā vēlāks ieraksts - tikai piezīme, rezultātu neizdomā", () => {
    const f = freshForm();
    const history = f.technicalInspectionHistory.filter((r) => r.date === "08.04.2026");
    const d = resolveCsddInspectionDisplay(f.prevInspectionBlock, history, "2026-04-08", {
      mileageHistory: f.mileageHistory,
      nextInspectionDateIso: f.nextInspectionDate,
    });
    expect(d.followUp).toBeNull();
    expect(d.laterRecord).toEqual({ date: "20.04.2026", odometer: "373669" });
    const html = buildPreviousInspectionBlockHtml(f.prevInspectionBlock, "08.04.2026", [], d);
    expect(html).toContain(CSDD_LATER_RECORD_TEXT);
    expect(html).toContain("20.04.2026 · 373 669 km");
    expect(html).not.toContain("Izieta");
  });

  it("vērtējums 0 bez sekojošas - nekādas piezīmes; gadu vēlāka pamatpārbaude nav «atkārtotā»", () => {
    const f = freshForm();
    const ok = { ...f.prevInspectionBlock, ratingLabel: "0 - Teicamā tehniskā stāvoklī", ratingLevel: null, defects: [] };
    const d0 = resolveCsddInspectionDisplay(ok, [], "", { mileageHistory: f.mileageHistory });
    expect(d0.laterRecord).toBeNull();
    expect(d0.followUp).toBeNull();
    const yearLater = [
      { ...f.technicalInspectionHistory[0]!, date: "10.04.2027", inspectionType: "Pamatpārbaude" },
      f.technicalInspectionHistory[1]!,
    ];
    const d1 = resolveCsddInspectionDisplay(f.prevInspectionBlock, yearLater, "", {});
    expect(d1.followUp).toBeNull();
  });
});

describe("atkārtotā pārbaude - mērījumi piesaistīti savai apskatei (PDF v3, 03.12)", () => {
  it("dūmainība no pamatpārbaudes (08.04) netiek pierakstīta atkārtotajai TA (20.04)", () => {
    const f = applyCsddPasteToForm({ ...emptyCsddFields(), rawUnprocessedData: RAW }, RAW, parseCsddPaste(RAW));
    const m = parseCsddMeasurements(f);
    expect(m.taDate).toBe("20.04.2026");
    expect(m.smoke).toBe("");
    // Pati vērtība PDF nepazūd - tā ir pamatpārbaudes blokā.
    const html = buildPreviousInspectionBlockHtml(f.prevInspectionBlock, "08.04.2026", []);
    expect(html).toContain("0,02");
  });
});
