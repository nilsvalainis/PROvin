import "server-only";

import { readPrivateDraftText, writePrivateDraftText } from "@/lib/auction-text-translation-store";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import { translateEquipmentNamesWithAi } from "@/lib/equipment-translate-ai";
import {
  mergeEquipmentTranslations,
  parseEquipmentTranslationsDoc,
  resolveEquipmentTranslations,
  type EquipmentTranslationMap,
  type EquipmentTranslationsDoc,
} from "@/lib/equipment-translations";

/** Kopīgs visiem pasūtījumiem: `equipment_translations/<valoda>.json` (tikai rūpnīcas opciju nosaukumi, bez klienta datiem). */
const rel = (lang: ClientReportLang) => `equipment_translations/${lang}.json`;

async function load(lang: ClientReportLang): Promise<EquipmentTranslationsDoc> {
  const raw = await readPrivateDraftText(rel(lang));
  if (!raw) return parseEquipmentTranslationsDoc(null);
  try {
    return parseEquipmentTranslationsDoc(JSON.parse(raw));
  } catch {
    return parseEquipmentTranslationsDoc(null);
  }
}

export async function getOrCreateEquipmentTranslations(
  names: readonly string[],
  lang: ClientReportLang,
  canTranslate: () => Promise<boolean>,
): Promise<{ translations: EquipmentTranslationMap; generated: number }> {
  return resolveEquipmentTranslations(names, {
    load: () => load(lang),
    // Pirms rakstīšanas nolasa vēlreiz - paralēls PDF drīkst būt pievienojis savus nosaukumus.
    save: async (fresh) => writePrivateDraftText(rel(lang), JSON.stringify(mergeEquipmentTranslations(await load(lang), fresh))),
    translate: (missing) => translateEquipmentNamesWithAi(missing, lang),
    canTranslate,
  });
}
