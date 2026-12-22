/**
 * Oficiālā dīlera aprīkojuma nosaukumu tulkojumi klienta PDF - tīras funkcijas (22.12.2026, Nils apstiprināja ~0,01 €/pasūtījums).
 *
 * Kešs ir pēc NOSAUKUMA, kopīgs visiem pasūtījumiem: «Seat heating for driver and front passenger» tulko vienreiz.
 * AI sauc tikai nosaukumiem, kuru kešā nav. Kļūda vai pazudis skaitlis - PDF paliek oriģināls.
 */
import type { ClientReportLang } from "@/lib/client-report-i18n";
import {
  EQUIPMENT_OTHER_MAX,
  buildEquipmentLayout,
  equipmentDisplayName,
  type EquipmentItem,
} from "@/lib/pdf-equipment-groups";

/** Griesti vienam PDF (dīlera sarakstos parasti 40-90 redzamas opcijas). */
export const EQUIPMENT_TRANSLATE_MAX_NAMES = 120;
export const EQUIPMENT_NAME_MAX_LEN = 200;
/** Keša griesti vienai valodai; vecākie izkrīt pirmie. */
export const EQUIPMENT_CACHE_MAX_ITEMS = 8_000;

export type EquipmentTranslationMap = Record<string, string>;
export type EquipmentTranslationsDoc = { v: 1; items: { name: string; text: string }[] };

export function equipmentNameKey(name: string): string {
  return name.replace(/\s+/g, " ").trim().toLowerCase();
}

/** Nosaukums jau ir mērķvalodā vai tajā nav ko tulkot (tikai kods / zīmols). */
function alreadyInLanguage(name: string, lang: ClientReportLang): boolean {
  if (!/\p{Ll}{3}/u.test(name)) return true;
  if (lang === "lv") return /[āčēģīķļņšū]/iu.test(name);
  if (lang === "ru") return /[а-яё]/iu.test(name);
  return false;
}

/** Tikai tas, ko klients PDF tiešām redz (bez «Without …», tehniskajiem kodiem un paslēptās «Citi kodi» daļas). */
export function equipmentNamesToTranslate(items: readonly EquipmentItem[], makeModel: string, lang: ClientReportLang): string[] {
  const layout = buildEquipmentLayout(items, makeModel);
  const shown = [
    ...layout.highlights,
    ...layout.groups.flatMap((g) => g.items),
    ...layout.other.filter((i) => !i.tech).slice(0, EQUIPMENT_OTHER_MAX),
  ];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const i of shown) {
    const name = equipmentDisplayName(i);
    const key = equipmentNameKey(name);
    if (!key || seen.has(key) || name.length > EQUIPMENT_NAME_MAX_LEN || alreadyInLanguage(name, lang)) continue;
    seen.add(key);
    out.push(name);
  }
  return out.slice(0, EQUIPMENT_TRANSLATE_MAX_NAMES);
}

export function parseEquipmentTranslationsDoc(raw: unknown): EquipmentTranslationsDoc {
  const items = (raw as { items?: unknown } | null)?.items;
  const out = new Map<string, { name: string; text: string }>();
  for (const x of Array.isArray(items) ? items : []) {
    const r = x as { name?: unknown; text?: unknown } | null;
    if (typeof r?.name !== "string" || typeof r.text !== "string" || !r.name.trim() || !r.text.trim()) continue;
    out.set(equipmentNameKey(r.name), { name: r.name.trim(), text: r.text.trim() });
  }
  return { v: 1, items: [...out.values()] };
}

/** Jaunie tulkojumi kešam; esošos nepārraksta. */
export function mergeEquipmentTranslations(doc: EquipmentTranslationsDoc, fresh: ReadonlyMap<string, string>): EquipmentTranslationsDoc {
  const have = new Set(doc.items.map((i) => equipmentNameKey(i.name)));
  const added = [...fresh].filter(([n]) => !have.has(equipmentNameKey(n))).map(([name, text]) => ({ name, text }));
  return { v: 1, items: [...doc.items, ...added].slice(-EQUIPMENT_CACHE_MAX_ITEMS) };
}

export type ResolveEquipmentTranslationsDeps = {
  load: () => Promise<EquipmentTranslationsDoc>;
  /** Pievieno kešam (krātuve pirms rakstīšanas to nolasa vēlreiz). */
  save: (fresh: ReadonlyMap<string, string>) => Promise<boolean>;
  translate: (names: string[]) => Promise<Map<string, string>>;
  /** Vai drīkst saukt AI (atslēga, demo sargs) - prasa tikai, ja kešā kaut kā trūkst. */
  canTranslate?: () => Promise<boolean>;
};

export async function resolveEquipmentTranslations(
  names: readonly string[],
  deps: ResolveEquipmentTranslationsDeps,
): Promise<{ translations: EquipmentTranslationMap; generated: number }> {
  const doc = await deps.load().catch(() => parseEquipmentTranslationsDoc(null));
  const byKey = new Map(doc.items.map((i) => [equipmentNameKey(i.name), i.text]));
  const missing = names.filter((n) => !byKey.has(equipmentNameKey(n)));
  let generated = 0;
  if (missing.length > 0 && (await (deps.canTranslate?.() ?? Promise.resolve(true)).catch(() => false))) {
    try {
      const fresh = await deps.translate(missing);
      for (const [n, t] of fresh) byKey.set(equipmentNameKey(n), t);
      generated = fresh.size;
      if (generated > 0) await deps.save(fresh).catch(() => false);
    } catch {
      /* PDF ar oriģinālajiem nosaukumiem */
    }
  }
  const translations: EquipmentTranslationMap = {};
  for (const n of names) {
    const t = byKey.get(equipmentNameKey(n));
    if (t) translations[n] = t;
  }
  return { translations, generated };
}
