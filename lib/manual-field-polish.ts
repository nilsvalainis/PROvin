import "server-only";

import { CLAUDE_MODEL_SONNET, aiGenerateText } from "@/lib/admin-ai";
import { applyProvinReportCopyVocabulary } from "@/lib/source-summary-comment-format";
import {
  isFaithfulPolish,
  isFaithfulToNotes,
  lostManualContent,
  MANUAL_POLISH_SYSTEM,
  MANUAL_REPAIR_SYSTEM,
  manualPolishPrompt,
  manualRepairPrompt,
  OWN_NOTES_SYSTEM,
  ownNotesPrompt,
} from "@/lib/manual-field-polish-core";

type Common = { label: string; manual: string; operatorNotes?: string | null };

/**
 * Tieši Sonnet (kā ✨ gramatikas poga), ne `adminGenerateExpertText`: tas pieliek lauka garuma griestus, bet operatora
 * tekstu īsināt nedrīkst. Kļūda -> tukšs teksts: lauks paliek, kā bija, un FLASH MAX ķēde turpinās.
 */
async function run(systemInstruction: string, userPrompt: string): Promise<string> {
  try {
    const out = await aiGenerateText({ model: CLAUDE_MODEL_SONNET, systemInstruction, userPrompt, temperature: 0.2, skipLatvianPolish: true });
    return applyProvinReportCopyVocabulary(out).trim();
  } catch (e) {
    console.warn("[manual-field-polish] neizdevās", { message: (e instanceof Error ? e.message : String(e)).slice(0, 160) });
    return "";
  }
}

/** Slīpē operatora tekstu bez avotu datiem. `null` - AI versija mainīja saturu (izsaucējs tekstu atstāj). */
export async function polishManualField(a: Common): Promise<string | null> {
  const out = await run(MANUAL_POLISH_SYSTEM, manualPolishPrompt(a.label, a.manual, a.operatorNotes));
  if (isFaithfulPolish(a.manual, out)) return out;
  // Kopējā FLASH MAX piezīme var būt par citu lauku - otrreiz bez tās.
  if (!a.operatorNotes?.trim()) return null;
  const plain = await run(MANUAL_POLISH_SYSTEM, manualPolishPrompt(a.label, a.manual));
  return isFaithfulPolish(a.manual, plain) ? plain : null;
}

/** ✨ logā ierakstītais (+ lauka teksts, ja ir) -> gatavs lauks. Divi mēģinājumi; `null` - neviens nav drošs. */
export async function writeFieldFromOwnNotes(a: { label: string; manual: string; notes: string }): Promise<string | null> {
  for (let i = 0; i < 2; i++) {
    const out = await run(OWN_NOTES_SYSTEM, ownNotesPrompt(a.label, a.manual, a.notes));
    if (isFaithfulToNotes(a.manual, a.notes, out)) return out;
  }
  return null;
}

/**
 * Papildinātā versija pazaudēja operatora faktus: vispirms tos ieliek atpakaļ, ja neizdodas - slīpē tikai operatora
 * tekstu. `null` - neviena versija nav droša.
 */
export async function recoverManualField(a: Common & { augmented: string; lost: readonly string[] }): Promise<string | null> {
  if (a.augmented.trim()) {
    const merged = await run(MANUAL_REPAIR_SYSTEM, manualRepairPrompt(a.label, a.manual, a.augmented, a.lost));
    if (merged && lostManualContent(a.manual, merged).length === 0) return merged;
  }
  return polishManualField(a);
}
