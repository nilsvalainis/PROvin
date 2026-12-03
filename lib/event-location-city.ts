/**
 * Notikuma vietas pilsēta (03.12, Nils: variants A - «Jelgava, Latvija» laika joslā).
 *
 * Avotu `location` ir brīvs teksts: «Jelgava» (AutoDNA), «Niederlassung Essen BMW AG, Essen» (dīleris),
 * «Moller Auto Krasta, Krasta iela 54, Riga, LV-1003, Latvia», «Pon Center Volkswagen Utrecht, Landzigt 22,
 * 3454 PE De Meern, Netherlands», «Jack Demmer Lincoln, Dearborn, MI».
 *
 * Princips - konservatīvi (labāk nerādīt pilsētu nekā rādīt nepareizu):
 * 1) teksts sadalīts pa komatiem; beigās esošā valsts / ASV štats / tīrs pasta indekss tiek nomests
 *    (valsts ISO tiek atgriezta, lai pilsētu var salīdzināt ar notikuma valsti);
 * 2) «pasta indekss + pilsēta» («67363 Lustadt», «HR-10360 Zagreb», «LV1046 Rīga») - pilsēta ir droša;
 * 3) citādi pēdējā daļa der tikai tad, ja izskatās pēc vietvārda: tikai burti, ≤ 4 vārdi, ≤ 32 zīmes,
 *    bez cipariem, bez uzņēmuma / ielas / dīlera vārdiem («GmbH», «Autohaus», «iela», «dīleris», «ID»).
 * Ja nekas neder - tukšs (nekādu minējumu).
 */

import { countryLabelToIso2 } from "@/lib/country-names-lv";

export type EventLocationCity = { city: string; countryIso: string | null };

const POSTAL_CITY_RE =
  /^(?:[A-Z]{1,2}[- ]?)?\d{3,5}(?:[ -]?\d{2,3})?(?:\s+[A-Z]{2})?\s+(['’]?\p{L}[\p{L}\p{M} .'’-]{1,40})$/u;
const POSTAL_ONLY_RE = /^(?:(?:[A-Z]{1,2}[- ]?)?\d{3,5}(?:[ -]?\d{2,3})?(?:\s+[A-Z]{2})?|[A-Z]{2}\s+\d{5}(?:-\d{4})?)$/u;
const CITY_CHARS_RE = /^['’]?\p{L}[\p{L}\p{M} '’-]*\p{L}$/u;

/** Uzņēmumu / dīleru / ielu vārdi - šāda daļa nav pilsēta. */
const NOT_CITY_RE =
  /(?<![\p{L}\p{N}])(?:gmbh|kg|ag|ab|as|sa|nv|bv|sia|ltd|llc|inc|oy|srl|spa|d\.o\.o|mbh|co|autohaus|auto|autos|automobile|automobil|motors?|garage|garāža|service|serviss|servisa|center|centre|centrs|dealer|dīler\p{L}*|dealership|niederlassung|filiale|branch|outlet|station|bmw|mini|mercedes|benz|audi|volkswagen|vw|skoda|škoda|seat|cupra|porsche|toyota|lexus|renault|ford|opel|volvo|peugeot|citroen|fiat|kia|hyundai|nissan|mazda|honda|tesla|straße|strasse|str|iela|gatve|šoseja|prospekts|street|road|avenue|weg|laan|rue|allee|ring|platz|ulica|vej|vägen|gade|id|nav|unknown|nezināma|autobid|openlane|adesa|auto1|mobile|autoscout\w*|ebay|copart|iaai|bca|marktplaats|otomoto|carvertical|autodna|carfax|online|internet|maakond|county|novads|region)(?![\p{L}\p{N}])/iu;

function cleanPart(p: string): string {
  return (
    p
      .replace(/&shy;|\u00ad/g, "")
      // «Neustadt (Hessen)», «Nienburg/Weser» -> «Neustadt», «Nienburg».
      .replace(/\s*\([^)]*\)\s*/g, " ")
      .replace(/\/.*$/, "")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^[\s,;:.|-]+|[\s,;:.|-]+$/g, "")
  );
}

function looksLikeCity(raw: string): boolean {
  const t = raw.trim();
  if (t.length < 2 || t.length > 32) return false;
  if (!CITY_CHARS_RE.test(t)) return false;
  if (t.split(/\s+/).length > 4) return false;
  // «AutoJuta Vilnius» - uzņēmuma nosaukums, ne pilsēta.
  if (/\p{Ll}\p{Lu}/u.test(t)) return false;
  if (NOT_CITY_RE.test(t)) return false;
  return true;
}

/** «RIGA» -> «Riga»; jaukto reģistru atstāj kā avotā. */
function tidyCase(city: string): string {
  if (city !== city.toUpperCase()) return city;
  return city.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a: string, b: string) => `${a}${b.toUpperCase()}`);
}

export function eventLocationCity(raw: string | null | undefined): EventLocationCity | null {
  const parts = String(raw ?? "")
    .split(/[,;\n]/)
    .map(cleanPart)
    .filter(Boolean);
  if (parts.length === 0) return null;
  let countryIso: string | null = null;
  // Beigu valsts / štats / indekss.
  while (parts.length > 0) {
    const last = parts[parts.length - 1]!;
    if (POSTAL_ONLY_RE.test(last)) {
      parts.pop();
      continue;
    }
    if (!/\d/.test(last) && last.length <= 32) {
      const iso = countryLabelToIso2(last);
      // Viena daļa, kas ir valsts nosaukums («Latvija») - pilsētas nav.
      if (iso) {
        countryIso = countryIso ?? iso;
        parts.pop();
        continue;
      }
    }
    break;
  }
  const last = parts[parts.length - 1];
  if (!last) return null;
  const postal = last.match(POSTAL_CITY_RE);
  if (postal) {
    // «5222 AH 's-Hertogenbosch» - burtu daļa pieder indeksam.
    const city = cleanPart(postal[1]!).replace(/^[A-Z]{2}\s+(?=\S)/, "");
    return looksLikeCity(city) ? { city: tidyCase(city), countryIso } : null;
  }
  // Viena daļa bez komata («Jelgava») vai pēdējā daļa aiz uzņēmuma nosaukuma («…, Essen»).
  if (/\d/.test(last)) return null;
  return looksLikeCity(last) ? { city: tidyCase(last), countryIso } : null;
}

/** Tikai pilsēta (tukšs, ja nav droša). */
export function eventLocationCityName(raw: string | null | undefined): string {
  return eventLocationCity(raw)?.city ?? "";
}
