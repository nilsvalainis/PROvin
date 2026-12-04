/**
 * Valstu reģistru (DK / SE / FI / NL / EE) tehniskās apskates trūkumu teksti oriģinālvalodā -> klienta valodā.
 *
 * 03.12 (Nils, Saab 9-3 YS3FD5AD8B1313185): PDF laika joslā palika dāņu teksts
 * `Šasija vai rāmis (da: "Bagbro, tæret …")`. Vārdnīca (`vin-sources/translate-lv.ts`) nepārklāj visu, tāpēc
 * neatpazītos tekstus tulko saglabātā AI tulkošana (`auction-text-translate`, kešs pasūtījumam) -
 * klientam: tulkojums + «(oriģināls: …)» iekavās. Tīras funkcijas, klienta drošas.
 */
import type { ClientReportLang } from "@/lib/client-report-i18n";
import { translateTextLv } from "@/lib/vin-sources/translate-lv";

const MARKER_LANGS = "da|sv|fi|nl|et|no|nb|de";
/** `Grupa (da: "oriģināls")` */
const PAREN_RE = new RegExp(`\\s*\\((?:${MARKER_LANGS}): "([^"]+)"\\)`, "g");
/** `da: "oriģināls"` bez iekavām (grupa nezināma). */
const BARE_RE = new RegExp(`(?<![(\\p{L}])(?:${MARKER_LANGS}): "([^"]+)"`, "gu");
/** `Trūkumi: <teksts>` līdz nākamajam « · » vai beigām. */
const FAULTS_RE = /Trūkumi: ([^·]+?)(?=\s·\s|$)/g;

const LV_DIACRITICS_RE = /[āčēģīķļņšūžĀČĒĢĪĶĻŅŠŪŽ]/;
const LV_STEMS_RE =
  /(?:^|[^\p{L}])(?:un|vai|ir|nav|bojāt|trūkst|ass|puse|pie|daļ|iekārt|sistēm|stāvok|riep|bremz|gaism|virsb|durv|stikl|spogu|dzin|izplūd|piedzi|stūr|rūsa|korozij|nodilum|noplūd|būtisk|nopietn|mazāk|nav konstatēt)\p{L}*/iu;

/** Vai `Trūkumi:` aste izskatās kā nepārtulkota (nav latviski): bez LV diakritikas un LV pamatvārdiem, vismaz 2 vārdi. */
export function looksUntranslatedFaultText(text: string): boolean {
  const t = text.trim();
  if (t.length < 6) return false;
  if (LV_DIACRITICS_RE.test(t) || LV_STEMS_RE.test(t)) return false;
  const words = t.match(/\p{L}{3,}/gu) ?? [];
  return words.length >= 2;
}

/** Oriģināla etiķete iekavās atskaites valodā. */
export function registryOriginalLabel(lang: ClientReportLang): string {
  return lang === "en" ? "original" : lang === "ru" ? "оригинал" : lang === "de" ? "Original" : "oriģināls";
}

/* ---------- Igauņu (mnt.ee / lkf.ee) teksti - 03.12 (Lexus JTHADAAD905005103) ---------- */

/** Igauņu valodas pazīmes: burts õ (tikai igauņu valodā) vai tipiski reģistra vārdi. */
const ET_HINT_RE =
  /[õÕ]|(?<![\p{L}])(?:registreeri\w*|tasutakse|nõue\w*|kontroll\w*|väljast\w*|numbrimärk\w*|tellitud|korraline|järgmis\w*|omanikuvahetus\w*|eesti\w*|kiiruse|piirang\w*|sõiduk\w*|tehnoülevaatus\w*|kehtiv\w*|esmane|vahetus|väljastamine)(?![\p{L}])/iu;
const PIECE_SPLIT_RE = /(\n| · |: |, |; )/;

function keepFirstCase(orig: string, out: string): string {
  const first = orig.trim().charAt(0);
  if (!first || first !== first.toLocaleUpperCase("lv") || first === first.toLocaleLowerCase("lv")) return out;
  const i = out.search(/\p{L}/u);
  return i < 0 ? out : out.slice(0, i) + out.charAt(i).toLocaleUpperCase("lv") + out.slice(i + 1);
}

/** Igauņu gabals -> latviski pēc vārdnīcas (daļēji); gabals bez igauņu pazīmēm - null. */
function etPieceLocal(piece: string): { lv: string; stillEt: boolean } | null {
  if (!ET_HINT_RE.test(piece)) return null;
  const lv = keepFirstCase(piece, translateTextLv(piece, "et"));
  return { lv, stillEt: ET_HINT_RE.test(lv) };
}

/** Igauņu gabali, ko vārdnīca neaptver (jātulko ar AI). */
export function collectEstonianPieces(text: string): string[] {
  const out = new Set<string>();
  for (const piece of text.split(PIECE_SPLIT_RE)) {
    const loc = etPieceLocal(piece);
    if (loc?.stillEt) out.add(piece.trim());
  }
  return [...out].filter(Boolean);
}

/** Igauņu gabalus aizstāj: vārdnīca; ja neaptver - AI tulkojums no kartes; citādi paliek. */
function applyEstonianPieces(text: string, get: (src: string) => string): string {
  if (!ET_HINT_RE.test(text)) return text;
  return text
    .split(PIECE_SPLIT_RE)
    .map((piece) => {
      const loc = etPieceLocal(piece);
      if (!loc) return piece;
      if (!loc.stillEt) return loc.lv;
      return get(piece.trim()) || loc.lv;
    })
    .join("");
}

/** Visi oriģinālie teksti, kas jātulko (bez dublikātiem), no vienas virknes. */
export function collectRegistryForeignTexts(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(PAREN_RE)) out.add(m[1]!.trim());
  const rest = text.replace(PAREN_RE, "");
  for (const m of rest.matchAll(BARE_RE)) out.add(m[1]!.trim());
  const noMarkers = rest.replace(BARE_RE, "");
  for (const m of noMarkers.matchAll(FAULTS_RE)) {
    const tail = m[1]!.trim();
    if (looksUntranslatedFaultText(tail)) out.add(tail);
  }
  for (const piece of collectEstonianPieces(text)) out.add(piece);
  return [...out].filter(Boolean);
}

/** Aizstāj oriģinālus ar tulkojumu + «(oriģināls: …)». Teksts bez tulkojuma kartē paliek kā bija. */
export function applyRegistryForeignTranslations(
  text: string,
  translations: ReadonlyMap<string, string> | Record<string, string>,
  lang: ClientReportLang,
): string {
  const get = (src: string): string => {
    const v = translations instanceof Map ? translations.get(src) : (translations as Record<string, string>)[src];
    return (v ?? "").trim();
  };
  const label = registryOriginalLabel(lang);
  const withOrig = (tr: string, src: string) => (tr === src ? tr : `${tr} (${label}: ${src})`);
  let out = text.replace(PAREN_RE, (full, src: string) => {
    const tr = get(src.trim());
    return tr ? `: ${withOrig(tr, src.trim())}` : full;
  });
  out = out.replace(BARE_RE, (full, src: string) => {
    const tr = get(src.trim());
    return tr ? withOrig(tr, src.trim()) : full;
  });
  out = out.replace(FAULTS_RE, (full, tail: string) => {
    const src = tail.trim();
    if (!looksUntranslatedFaultText(src)) return full;
    const tr = get(src);
    return tr ? `Trūkumi: ${withOrig(tr, src)}` : full;
  });
  out = applyEstonianPieces(out, get);
  return out;
}

/** Rekursīvi izpilda `fn` uz visām virknēm (jauna kopija; objekti bez izmaiņām netiek klonēti). */
export function mapStringsDeep<T>(value: T, fn: (s: string) => string): T {
  if (typeof value === "string") return fn(value) as unknown as T;
  if (Array.isArray(value)) {
    let changed = false;
    const arr = value.map((v) => {
      const n = mapStringsDeep(v, fn);
      if (n !== v) changed = true;
      return n;
    });
    return (changed ? arr : value) as unknown as T;
  }
  if (value && typeof value === "object") {
    let changed = false;
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const n = mapStringsDeep(v, fn);
      if (n !== v) changed = true;
      o[k] = n;
    }
    return (changed ? o : value) as T;
  }
  return value;
}

/** Visi oriģinālie teksti no JSON līdzīga koka (piem. `manualVendorBlocks`). */
export function collectRegistryForeignTextsDeep(value: unknown): string[] {
  const out = new Set<string>();
  mapStringsDeep(value, (s) => {
    if (s.length < 700) for (const t of collectRegistryForeignTexts(s)) out.add(t);
    return s;
  });
  return [...out];
}
