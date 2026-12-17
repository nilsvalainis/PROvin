import { describe, expect, it } from "vitest";
import { collectAdminSystemPromptSizes, formatPromptSizeTable } from "@/lib/ai-eval/prompt-sizes";

describe("admin system prompt sizes", () => {
  it("prints a size table and keeps prompts non-empty", () => {
    const rows = collectAdminSystemPromptSizes();
    expect(rows.length).toBeGreaterThanOrEqual(8);
    for (const row of rows) {
      expect(row.chars).toBeGreaterThan(1000);
      expect(row.tokens).toBeGreaterThan(300);
    }
    // eslint-disable-next-line no-console
    console.log(`\nPROMPT SIZES\n${formatPromptSizeTable(rows)}\n`);
  });
});

/**
 * Griesti (BMW plāns, 23.10.2026): izmērs pēc 1.-5. posma + ~150 zīmju rezerve.
 * Ja jauns noteikums tos pārsniedz, apzināti paceļ griestus un PR aprakstā norāda tokenu pieaugumu.
 * 26.10.2026: technical_risks/inspection/summary/mileage/incidents/seller + vismaz 10-50,
 * jo etiķete „Izsoļu portālu arhīvs” ir garāka par iepriekšējo īso zīmolu.
 * 21.11.2026: +~235 zīmes (~60 tokeni) - pirmās reģistrācijas nosaukuma noteikums (viena „Pirmā reģistrācija”).
 * 22.11.2026: source_dealer +~1 250, oil_intervals +~600 zīmes - dīlera „Komentāri” un eļļas lauka lomu dalījums, PDF tabulas nedublēt.
 * 22.11.2026 (2): source_dealer +~350 zīmes - „tikai fakti, nekādu ieteikumu” un „pozīcija nav darbība” (audits K4/AI).
 * 24.11.2026: source_csdd +~320 zīmes (~80 tokeni) - „Īpašnieku periodi” fakti CSDD komentārā (bloks «Īpašnieki un nobraukums»).
 * 24.11.2026 (2): lauku aģenta prompti +~265 zīmes (~65 tokeni) - „Pārdevēja apgalvojumi sludinājumā” salīdzināšana ar datiem.
 * 25.11.2026: lauku aģenta prompti +~330-430 zīmes (~85-110 tokeni) - BANNED VOCABULARY «pirkt / nepirkt», «iesakām iegādāties»,
 *   «slēdziens / verdikts» (Nils: PROVIN dod ieteikumus, lēmumu pieņem klients).
 * 01.12.2026: visi prompti +~100-280 zīmes (~25-70 tokeni) - ziemas sāls valstis tikai no brīfa rindas, neliels kritums
 *   starp dažādu valstu reģistriem = «iespējama korekcija vai datu neatbilstība; jāpārbauda».
 * 02.12.2026: visi prompti +390 zīmes (~95 tokeni) - AI_DEALER_DATA_ABSENT_RULES (Nils: ja dīlera datu nav,
 *   dīlera datus nepiemini; «pieejamajos dīlera ierakstos nav redzams», ne «nav veikts»).
 * 04.12.2026: visi prompti +~90-290 zīmes (~25-70 tokeni) - eļļas faktu lapa ir vienīgā patiesība; ražotāja plānotā
 *   apkope («Mazā apkope», «Apkope A/B») ir eļļas maiņa; faktu pārbaude - tvērums un aprēķini.
 * 17.12.2026: visi prompti +~700 zīmes (~175 tokeni) - STARPNIEKU ĶĒDE (nejautāt pārdevējam par vēsturi, ja auto ievests caur starpniekiem).
 */
const PROMPT_CHAR_CEILINGS: Record<string, number> = {
  source_csdd: 34_110, // 16.12: dīlera formulējumi / tikai risks (Nils)
  source_dealer: 40_170,
  technical_risks_v1: 93_140,
  inspection: 84_990,
  summary: 84_060,
  mileage: 84_630, // 02.12: odometra korekcijas noteikums (#1413)
  incidents: 85_760,
  price: 31_240,
  seller: 80_430,
  oil_intervals: 37_710,
};

describe("admin system prompt size ceilings", () => {
  it("no prompt grows past its ceiling unnoticed", () => {
    for (const row of collectAdminSystemPromptSizes()) {
      const ceiling = PROMPT_CHAR_CEILINGS[row.field];
      expect(ceiling, `ceiling for ${row.field}`).toBeDefined();
      expect(row.chars, `${row.field} prompt grew past ceiling`).toBeLessThanOrEqual(ceiling!);
    }
  });
});
