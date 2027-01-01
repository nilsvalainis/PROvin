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
 * 17.12.2026 (2): visi prompti +~1 900-2 000 zīmes (~500 tokeni), kopā +3,0 % - Nila likumu bibliotēka kanonā (situācijas apziņa,
 *   bez verdikta, noņemts no uzskaites nav izvests, eļļas intervāla piebilde / OEM tikai ja droši, jauns auto, korekcijas km tikai
 *   no faktiem); dublikāti izņemti no tehnisko risku, kopsavilkuma, apskates, nobraukuma un eļļas promptiem.
 * 17.12.2026 (3): kopīgais kanons +~120 zīmes (~30 tokeni) - kopsavilkuma garums 600-1 000 un secinājuma teikums pirmais
 *   (Golf etalons); kopsavilkuma lauka likumi tikai kopsavilkuma promptā (summary kopā +~650 zīmes, ~165 tokeni).
 * 17.12.2026 (4): AI_TIMING_DRIVE_RULES (riski, apskate, kopsavilkums +~360 zīmes, ~90 tokeni) un
 *   AI_CODE_KNOWN_ISSUES_FIRST_RULES (riski +~220 zīmes) - sadales piedziņa tikai no tabulas pēc dzinēja koda.
 * 17.12.2026 (6): kanonā «nobraukuma samazinājums pēc ievešanas» īstam kritumam (visi +~75).
 * 17.12.2026 (5): ODOMETRA ANOMĀLIJA - korekcija ar augstu ticamību pirmā, alternatīvas «nevar pilnībā izslēgt» (visi +~250).
 * 25.12.2026: visi +~2 150 zīmes (~540 tokeni; lauku aģentam vārdu krājums ir 2x, +~4 350) - PROVIN VĀRDNĪCA un stils
 *   (Nils: kaite, tunelis u.c.; lib/provin-client-wording.ts), viens avots promptam un pēc-AI aizvietošanai.
 * 23.12.2026: visi +~115 zīmes (~30 tokeni) - «SĪKS KRITUMS» līdz 1 000 km nav korekcija (Nils).
 * 01.01.2027: source_dealer +~50 zīmes - atsaukumi un kampaņas tikai dīlera datos par šo auto (Nils).
 * 29.12.2026: visi +~440 zīmes (~110 tokeni; kopsavilkums +~680) - starpība līdz 1 000 km nekad nav korekcija, eļļas atruna
 *   tieši aiz pārsnieguma teikuma, kopsavilkums ~1 500-2 000 bez griestiem + obligātie brīdinājumi (dīkstāves).
 * 29.12.2026 (2): visi +~390 zīmes (~100 tokeni) - vārdnīcā «ātrumkārba», «šosejas režīms», apgalvojumi tikai ar faktiem;
 *   riskiem + ieteikumu intervālu bloks (tikai ar kārbas / KB datiem), bez atsaukumu meklēšanas.
 * 31.12.2026: Audi A3 mācības - riski +~400, klātiene +~400, kopsavilkums +~500, nobraukums +~750, portrets +~200 zīmes
 *   (~50-190 tokeni); CSDD, dīlera un eļļas prompti nav auguši (locījumus labo kods).
 */
const PROMPT_CHAR_CEILINGS: Record<string, number> = {
  source_csdd: 40_100, // 17.12: ODOMETRA ANOMĀLIJA kanons (visi +~260); 16.12: dīlera formulējumi / tikai risks (Nils)
  source_dealer: 46_200,
  technical_risks_v1: 103_050, // 17.12: bez km diapazoniem kaitēm, bez «Stiprās puses» (reālais tests)
  inspection: 94_650, // 17.12: AI_RISK_NO_KM_RANGE_RULES
  summary: 94_300, // 17.12: bez «pirms lēmuma par iegādi», bez kategoriska termiņa
  mileage: 93_650, // 02.12: odometra korekcijas noteikums (#1413)
  incidents: 94_100,
  price: 37_250,
  seller: 88_950,
  oil_intervals: 43_650,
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
