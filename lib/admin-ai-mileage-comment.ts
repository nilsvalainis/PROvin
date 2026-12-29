import "server-only";

import { adminGenerateExpertText } from "@/lib/admin-ai-dispatch";
import { AI_MILEAGE_COMMENT_SYSTEM } from "@/lib/admin-ai-prompts";
import { appendAiOperatorNotesSection } from "@/lib/admin-ai-operator-notes";
import {
  buildAiCommentGenerationContext,
  type AiOrderContextInput,
} from "@/lib/admin-ai-order-context";
import { orderHasMileageDataForAi } from "@/lib/admin-ai-data-availability";
import { adminRichHtmlToPlainText } from "@/lib/admin-rich-comment-html";
import { ADMIN_MILEAGE_HISTORY_COMMENT_LABEL } from "@/lib/admin-workspace-field-labels";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { softenDealerAbsenceWording } from "@/lib/dealer-wording-guard";
import { dealerServiceRecordsMissing, stripDealerDataMentions } from "@/lib/dealer-data-absent-guard";
import { buildCanonicalFacts } from "@/lib/canonical-facts-sheet";
import { buildSituationMap } from "@/lib/ai-situation-map";
import { rewriteSellerHistoryAsks } from "@/lib/intermediary-import-guard";
import { fixMileageSourceDateMismatches } from "@/lib/mileage-source-date-guard";
import { enforceOdometerLowReadingText } from "@/lib/odometer-isolated-low";
import { enforceSmallOdometerDropText, rewriteSmallDifferenceCorrectionClaims } from "@/lib/odometer-small-drop";
import { enforceIsolatedEntryTypoText } from "@/lib/odometer-isolated-entry-typo";
import { enforceMileageRateAnomalyText } from "@/lib/mileage-rate-anomalies";

/** 17.12 (Vivaro): odometra anomālija -> kanonisks teksts; «manipulāciju pazīmju nav» ārā. */
export function applyOdometerLowReadingGuard(text: string, input: Pick<AiOrderContextInput, "sourceBlocks" | "vin">): string {
  try {
    const facts = buildCanonicalFacts({ vin: input.vin ?? null, sourceBlocks: input.sourceBlocks });
    return enforceOdometerLowReadingText(text, facts.odometerLowReadings ?? [], { insertParagraph: 0 });
  } catch {
    return text;
  }
}

/** 23.12 (Nils A, BMW 530d): izlaists cipars starp viena avota rādījumiem - neitrāls teksts ar aprēķinu, ne korekcija. */
export function applyIsolatedEntryTypoGuard(text: string, input: Pick<AiOrderContextInput, "sourceBlocks" | "vin">): string {
  try {
    const facts = buildCanonicalFacts({ vin: input.vin ?? null, sourceBlocks: input.sourceBlocks });
    // 23.12 (Nils): kritums līdz 1 000 km - viens neitrāls teikums, ne «iespējama korekcija».
    const small = enforceSmallOdometerDropText(text, facts.smallOdometerDrops ?? [], { insert: true });
    // 29.12 (Nils): jebkura starpība līdz 1 000 km nav «iespējama korekcija» (arī starp avotiem).
    return rewriteSmallDifferenceCorrectionClaims(enforceIsolatedEntryTypoText(small, facts.entryTypos ?? [], { insert: true }));
  } catch {
    return text;
  }
}

/** 08.12 (BMW M340d): avota nosaukums + datums + km jābūt no viena ieraksta (deterministisks labojums). */
export function applyMileageSourceDateGuard(text: string, input: Pick<AiOrderContextInput, "sourceBlocks" | "vin">): string {
  try {
    const facts = buildCanonicalFacts({ vin: input.vin ?? null, sourceBlocks: input.sourceBlocks });
    const { text: fixed, fixes } = fixMileageSourceDateMismatches(text, facts.mileageReadings ?? []);
    if (fixes.length > 0) console.warn("[ai/mileage-comment] source_date_fixed", fixes);
    return fixed;
  } catch {
    return text;
  }
}

/**
 * 18.12 (Nils, BMW 530d): tempa anomālija (piem. 06.2020-06.2022 tikai ap 5 000 km gadā pret 27 000 / 21 000)
 * jāpiemin; ja modelis to izlaida vai nosauca par «mierīgu lietošanu» - kods ieliek kanonisko teikumu.
 */
export function applyMileageRateAnomalyGuard(text: string, input: Pick<AiOrderContextInput, "sourceBlocks" | "vin">): string {
  try {
    const facts = buildCanonicalFacts({ vin: input.vin ?? null, sourceBlocks: input.sourceBlocks });
    return enforceMileageRateAnomalyText(text, facts.mileageRateAnomalies ?? [], { insertParagraph: 0 });
  } catch {
    return text;
  }
}

export async function generateMileageCommentWithAi(
  input: AiOrderContextInput,
  opts: {
    /** Lauks labots ar roku (papildināšanas režīms) - kanonu neieliek, brīdinājumu rāda faktu pārbaude pirms PDF. */
    manualField?: boolean;
  } = {},
): Promise<string> {
  if (!orderHasMileageDataForAi(input.sourceBlocks)) {
    throw new Error("empty_mileage_data");
  }

  const orderContext = await buildAiCommentGenerationContext(
    { ...input, mileageComment: undefined },
    "summary",
  );

  const userPrompt = appendAiOperatorNotesSection(
    `Pasūtījuma ID: ${input.sessionId}

${orderContext}

Sagatavo komentāru laukam „${ADMIN_MILEAGE_HISTORY_COMMENT_LABEL}”.
Šis ir APKOPOJOŠAIS nobraukuma lauks: sintezē visu avotu odometra ainu (lineārums, periodi bez datiem, neatbilstības, motorstundas, ja dati ļauj).
Garums: **3–5 rindkopas**, koncentrēti. Tonis atturīgs, bez vārdiem „kritisks”, „anomālija”. KANONISKO FAKTU kritumu („Kritums”) nosauc par odometra manipulāciju (ne „korekcija”, ne „ievades kļūda”), IZŅĒMUMS: „Kritums” ar atzīmi „starp dažādu valstu reģistriem, neliels” = „iespējama odometra korekcija vai datu neatbilstība; jāpārbauda”, ne „norāda uz manipulāciju”; rādījumi ap valsts maiņu (imports/eksports) jāvērtē īpaši uzmanīgi. Tikai „Atsevišķs neatbilstošs rādījums” ir ievades kļūda (viens neitrāls teikums).
„SĪKS KRITUMS” faktos (līdz 1 000 km) nav korekcija: ieliec tā teikumu burtiski vienreiz, citu versiju nepiedāvā.
Ja KANONISKAJOS FAKTOS ir „Odometra korekcija (deterministisks aprēķins)”, tās klienta tekstu ieliec BURTISKI kā atsevišķu rindkopu uzreiz pēc krituma teikuma: skaitļus nepārrēķini, nenoapaļo un piezīmi „Tā ir datu interpretācija, nevis pierādījums.” neizlaid. Ja bloka nav, korekciju un „faktisko nobraukumu” pats NERĒĶINI.
Neatkārto avotu bojājumu/TA/dīlera komentāru tekstu, eļļas maiņas intervālu matemātiku, tehnisko risku eseju vai kopsavilkuma verdiktu — fokusējas uz nobraukumu — IZŅEMOT, ja OPERATORA KOMANDĀS iedots plašs materiāls: tad to saglabā pilnībā (pārkārto, neapgraizi).`,
    {
      operatorNotes: input.operatorNotes,
      existingDraftPlain:
        input.existingDraftPlain?.trim() ||
        adminRichHtmlToPlainText(input.mileageComment ?? "").trim() ||
        undefined,
    },
  );

  const raw = await adminGenerateExpertText({
    modelTier: input.modelTier,
    systemInstruction: AI_MILEAGE_COMMENT_SYSTEM,
    userPrompt,
    qualityField: "mileage",
    temperature: 0.35,
  });
  // 16.12 (Nils): «dīlera datos nav fiksēts» -> «mums pieejamajos dīlera ierakstos nav redzams».
  const softened = softenDealerAbsenceWording(applyMileageSourceDateGuard(raw, input));
  // 17.12 / 22.12 (Nils): starpnieku ķēdē nobraukuma vēsturi pārdevējam nejautā arī šajā laukā. PIRMS anomāliju sargiem -
  // tie pēc tam pārbauda, ka kritums / tempa anomālija tekstā ir.
  const asked = rewriteSellerHistoryAsks(softened, buildSituationMap(input).intermediaryImport, input.manualBasePlain ?? "");
  const lowGuarded = applyOdometerLowReadingGuard(asked, input);
  const guarded = opts.manualField
    ? lowGuarded
    : applyIsolatedEntryTypoGuard(applyMileageRateAnomalyGuard(lowGuarded, input), input);
  // 02.12 (Nils): dīlera ierakstu nav -> teikumi «dīlera datos ... nav fiksēts» ārā (mēs to nezinām).
  if (!dealerServiceRecordsMissing(mergeSourceBlocksWithDefaults(input.sourceBlocks))) return guarded;
  const cleaned = stripDealerDataMentions(guarded);
  return cleaned.trim() ? cleaned : guarded;
}
