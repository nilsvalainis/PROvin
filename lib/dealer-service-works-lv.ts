/**
 * Dīlera servisa darbu AI tulkojums latviski (pēc vārdnīcas palikušie EN/DE nosaukumi).
 *
 * Struktūru (datumi, km, vieta) nosaka teksta slāņa parseris — šis slānis tikai
 * pārtulko „Veiktie darbi” pēc nozīmes, neizdomājot jaunas pozīcijas.
 */

import { JsonType, type AiJsonSchema } from "@/lib/ai-json-schema";
import {
  applyServiceWorkTranslations,
  collectUntranslatedServiceWorks,
} from "@/lib/service-work-term-lv";
import type { VendorServiceEntry } from "@/lib/vendor-service-history";
import { DEALER_WORK_LV_STYLE_RULES } from "@/lib/dealer-work-lv-polish";

export const DEALER_SERVICE_WORKS_LV_SYSTEM = `You are the PROVIN.LV translator for official dealer / factory service-history work items (BMW ETK, Mercedes, VW workshop printouts, etc.).

TASK
- Translate each listed work / part name into polished, grammatical Latvian for a vehicle history report („Veiktie darbi”).
- Translate by MEANING, not word-for-word. Workshop catalogue English/German should become what a Latvian technician would write.
- Keep the same items, same order, same count. Never invent, merge, drop or split items. Never add dates, odometers, dealer names or part numbers.

STYLE
- Natural Latvian: „Eļļas filtra komplekts”, not „Komplekts eļļas filtra elements”.
- Always „automašīna” / „Automašīnas” — never „automobilis”, „automobīlis”, „Automobiļa”.
- Qualifiers in parentheses: front → (priekšā), rear → (aizmugurē), ventilated → (ventilēts).
- „Vehicle check additional scope” / „additional vehicle check” → „Automašīnas pārbaudes papildu apjoms”; hood/bonnet gas spring check → „Motora pārsega gāzes atsperu pārbaude”; pre-delivery inspection → „Pirmspiegādes apskate”.
- Keep brand names and oil/fluid specifications as printed (Castrol, BMW Group LL-04, 5W-30, DOT4, AGM, Service Inclusive).
- Internal workshop notes still get a clear Latvian meaning: „Kundenloyalisierung siehe Mail” → „Klienta lojalitātes akcija (sk. e-pastu)”; „Nachrüstung Service-Inclusive” → „Service Inclusive pievienošana”; „Ölzuschlag für Service Inclusive” → „Eļļas piemaksa (Service Inclusive)”.
- Do not leave English or German words except brands/specs.
- TERM GLOSSARY (use exactly; meaning and direction, not word-for-word):
  „Sommerreifenrückrüstung” = „Vasaras riepu uzlikšana (maiņa uz vasaras riepām)”; „Winterreifen…rüstung” = „Ziemas riepu uzlikšana (maiņa uz ziemas riepām)” (never reverse the direction);
  „Präventivmaßnahme / PRAEVENTIVMASSNAHME / Vorsorgemaßnahme” = „Profilaktisks pasākums (ražotāja kampaņa)”;
  „Pneumatic spring / Air spring / Luftfeder” = „Pneimobalons” (it is NOT a shock absorber / amortizators);
  „Roadside Recovery” = „Palīdzība uz ceļa (evakuācija)”; „Customer Maintenance Plan” = „Plānotā apkope (ražotāja apkopes plāns)”;
  „Zahnriemen - Austausch” = „Zobsiksnas maiņa” (a separate item from „Zahnriemenspanner” = „Zobsiksnas spriegotājs” and „Umlenkrolle” = „apvadrullītis”; keep all of them);
  „7. Inspektion” = „7. kārtējā apkope” (ordinal and name stay on one line); „Scheinwerfer” = „priekšējais lukturis”; „Softwarestand” = „programmatūras versija” (not an update); „Auslassrohr Ladeluftkühler” = „starpdzesētāja (interkūlera) izplūdes caurule”; „Getriebe” = „ātrumkārba” (never „pārnesumkārba”);
  „Keilrippenriemen” = „Ķīļrievu siksna”; „Exhaust gas radiator / exhaust cooler / AGR-Kühler” = „EGR dzesētājs”; „Grundierfüller / primer / primed” = „Grunts pildviela / gruntēts” (paint material).
- Keep one item per line exactly as in the source: never split one item at a comma inside parentheses or inside the item name (e.g. „Brake fluid DOT4, low viscosity” is ONE item: „Bremžu šķidrums DOT4, zemas viskozitātes”).
- A part / position name without an action verb stays a name (no „nomainīts”, „pārbaudīts”).
${DEALER_WORK_LV_STYLE_RULES}
- Never use *, ** or em/en dashes (— –). ASCII hyphen only if a hyphen is needed.

Return JSON only.`;

export const DEALER_SERVICE_WORKS_LV_SCHEMA: AiJsonSchema = {
  type: JsonType.OBJECT,
  properties: {
    items: {
      type: JsonType.ARRAY,
      items: {
        type: JsonType.OBJECT,
        properties: {
          original: { type: JsonType.STRING },
          lv: { type: JsonType.STRING },
        },
        required: ["original", "lv"],
      },
    },
  },
  required: ["items"],
};

export function parseDealerServiceWorksLvPayload(raw: string): Record<string, string> {
  let data: unknown;
  try {
    data = JSON.parse(raw) as unknown;
  } catch {
    throw new Error("ai_invalid_json");
  }
  const root = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  const items = Array.isArray(root.items) ? root.items : [];
  const out: Record<string, string> = {};
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const original = String(row.original ?? "").replace(/\s+/g, " ").trim();
    const lv = String(row.lv ?? "").replace(/\s+/g, " ").trim();
    if (!original || !lv) continue;
    out[original] = lv;
  }
  return out;
}

export function applyDealerServiceWorksLvPayload(
  entries: VendorServiceEntry[],
  raw: string,
): VendorServiceEntry[] {
  return applyServiceWorkTranslations(entries, parseDealerServiceWorksLvPayload(raw));
}

export { collectUntranslatedServiceWorks };
