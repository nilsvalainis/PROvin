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
import { dealerServiceRecordsMissing, stripDealerDataMentions } from "@/lib/dealer-data-absent-guard";

export async function generateMileageCommentWithAi(input: AiOrderContextInput): Promise<string> {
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
  // 02.12 (Nils): dīlera ierakstu nav -> teikumi «dīlera datos ... nav fiksēts» ārā (mēs to nezinām).
  if (!dealerServiceRecordsMissing(mergeSourceBlocksWithDefaults(input.sourceBlocks))) return raw;
  const cleaned = stripDealerDataMentions(raw);
  return cleaned.trim() ? cleaned : raw;
}
