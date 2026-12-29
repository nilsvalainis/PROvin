/**
 * Papildu modeļi no lauka «Komplektācija» (Nils 23.12.2026): «Trafic» pasūtījumā «Vivaro, Primastar» ir vēl divi modeļi.
 * Der tikai pilns kataloga nosaukums: tā paša ražotāja modelis vai viennozīmīgs cita ražotāja modelis.
 * «Highline», «M Sportpaket», «4x4» utt. paliek komplektācija.
 */

import {
  ecarstradeModelsForMake,
  impliedModelBrand,
  resolveEcarstradeMake,
  resolveMakeModelPairsFromBrand,
} from "@/lib/iriss-listings-ecarstrade-catalog";
import { listingTitleForModel, normListingText } from "@/lib/iriss-model-match";

const MAX_WORDS = 3;

/** Ražotāji, kam trīsciparu skaitlis viens pats ir modelis («645»). Citur tas var būt jauda vai kods. */
const NUMERIC_MODEL_MAKES = new Set(["BMW"]);

function looksLikeModelName(makeName: string, normName: string): boolean {
  if (/^\d+$/.test(normName)) return NUMERIC_MODEL_MAKES.has(makeName) && /^\d{3}$/.test(normName);
  if (/\d/.test(normName)) return /[a-z]/.test(normName);
  return normName.length >= 4 && normName !== "other";
}

export function extraModelsFromExtension(brandModel: string, modelExtension: string): string[] {
  const makes = resolveMakeModelPairsFromBrand(brandModel).map((p) => p.make);
  if (makes.length === 0 || !modelExtension.trim()) return [];
  const out: string[] = [];
  const push = (s: string) => {
    if (s && !out.includes(s)) out.push(s);
  };
  for (const chunk of listingTitleForModel(modelExtension).split(/[,;/\n()+&]+/)) {
    const words = chunk.trim().split(/\s+/).filter(Boolean);
    const lead = resolveEcarstradeMake(words[0] ?? "");
    const candidates = lead ? [lead] : makes;
    for (let i = lead ? 1 : 0; i < words.length; ) {
      let used = 0;
      for (let n = Math.min(MAX_WORDS, words.length - i); n > 0 && used === 0; n -= 1) {
        const key = normListingText(words.slice(i, i + n).join(" "));
        for (const make of candidates) {
          const hit = ecarstradeModelsForMake(make.id).find((m) => normListingText(m.name) === key);
          if (!hit || !looksLikeModelName(make.name, key)) continue;
          push(`${make.name} ${hit.name}`);
          used = n;
          break;
        }
        if (used === 0 && n === 1) {
          const implied = impliedModelBrand(words[i]!);
          if (implied) {
            push(implied);
            used = 1;
          }
        }
      }
      i += used || 1;
    }
  }
  return out;
}

/** Pasūtījuma marka/modelis meklēšanai un piesaistei: `brandModel` + papildu modeļi. Pašu pasūtījumu nemaina. */
export function irissOrderSearchBrandModel(brandModel: string, modelExtension: string | undefined): string {
  const base = brandModel.trim();
  const extra = extraModelsFromExtension(base, modelExtension ?? "");
  return extra.length > 0 ? [base, ...extra].join(", ") : base;
}
