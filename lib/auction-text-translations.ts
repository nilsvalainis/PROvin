/**
 * Izsoļu aprakstu (AUTO1 / Openlane / BCA … pārdevēja teksti) saglabātie tulkojumi - tīras funkcijas.
 *
 * 02.12 (Nils, A): ārvalstu izsoļu aprakstus tulko ar AI, BET tulkojums tiek SAGLABĀTS (nevis ģenerēts katrā PDF),
 * oriģināls paliek pieejams adminā. Viens dokuments pasūtījumam (`auction_text_translations/<sessionId>.json`):
 * katram (valoda, oriģinālais teksts) - tulkojums, modelis, laiks; adminā labotais (`edited`) nekad netiek pārrakstīts.
 *
 * Krātuve - `lib/auction-text-translation-store.ts` (server-only); AI - `translateAuctionArchiveTexts`.
 */
import type { ClientReportLang } from "@/lib/client-report-i18n";

export type AuctionTextTranslationItem = {
  lang: ClientReportLang;
  /** Oriģinālais izsoles teksts (kā avotā, apgriezts). */
  source: string;
  /** Tulkojums atskaites valodā. */
  text: string;
  /** AI modelis vai «admin» (ja labots ar roku). */
  model: string;
  /** ISO laiks. */
  at: string;
  /** Labots adminā - automātika to nepārraksta. */
  edited?: boolean;
};

export type AuctionTextTranslationsDoc = { v: 1; items: AuctionTextTranslationItem[] };

const LANGS: readonly ClientReportLang[] = ["lv", "en", "ru", "de"];
/** Griesti vienam pasūtījumam (vecākie, nelabotie izkrīt pirmie). */
export const AUCTION_TEXT_TRANSLATIONS_MAX_ITEMS = 400;
export const AUCTION_TEXT_SOURCE_MAX_LEN = 2000;
export const AUCTION_TEXT_TRANSLATION_MAX_LEN = 2400;

export function emptyAuctionTextTranslationsDoc(): AuctionTextTranslationsDoc {
  return { v: 1, items: [] };
}

function isLang(v: unknown): v is ClientReportLang {
  return typeof v === "string" && (LANGS as readonly string[]).includes(v);
}

/** Atslēga: valoda + oriģināls ar saspiestām atstarpēm (tas pats teksts no AUTO1 un Openlane = viens tulkojums). */
export function auctionTextTranslationKey(lang: ClientReportLang, source: string): string {
  return `${lang}\u0000${source.replace(/\s+/g, " ").trim()}`;
}

/**
 * Nedalāmā atstarpe (U+00A0) starp tūkstošu grupām un pirms mērvienības - «142 300 km» PDF nepārlūzt divās rindās.
 * Idempotenta; skaitļa vērtību nemaina.
 */
export function nbspAuctionNumbers(text: string): string {
  return text
    .replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u00a0")
    .replace(/(\d) (?=(?:km\/h|km|mm|cm|µm|kW|ZS|Nm|EUR|€|%)(?![\p{L}\d]))/gu, "$1\u00a0");
}

/** Tulkojuma tīrīšana: garās domuzīmes -> «-», bez liekām atstarpēm malās, skaitļi ar nedalāmo atstarpi. */
export function cleanAuctionTextTranslation(text: string): string {
  return nbspAuctionNumbers(text.replace(/[–—]/g, "-").trim().slice(0, AUCTION_TEXT_TRANSLATION_MAX_LEN));
}

/** Naudas summa: «1.200 EUR», «€ 1 200», «ca. 850,- Euro», «1 200 eiro». */
const MONEY_NUM_SRC = String.raw`(?:\d{1,3}(?:[  .']\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)`;
const MONEY_AMOUNT_SRC = String.raw`(?:(?:€|EUR)\s?${MONEY_NUM_SRC}|${MONEY_NUM_SRC}(?:,-)?\s?(?:€|(?:EUR|eiro|euro|евро)(?![\p{L}])))`;
const MONEY_LEAD_SRC = String.raw`(?:\s*[:\-]|\s+(?:ir|ap|apm\.|aptuveni|ca\.|līdz|virs|vismaz|about|approx\.|circa|etwa|rund|около|примерно))*\s*`;
/** Remonts / tāme / rezerves daļas (LV, EN, DE, RU - PDF mērķvalodas). */
const REPAIR_CONTEXT_RE =
  /remont|tām[eiēu]|rezerves\s+daļ|labošan|repair|estimate|spare\s+part|reparatur|kostenvoranschlag|instandsetzung|ersatzteil|ремонт|смет|запчаст/i;

/**
 * CLAUDE.md 4.2: rezerves daļu un remontu EUR summas atskaitēs neraksta. Pārdevēja tekstā («Reparaturkosten ca. 1.200 EUR»)
 * fakts paliek, summa - nē. Summu izņem tikai tad, ja tuvumā (80 zīmes pirms / 40 pēc) ir remonta / tāmes vārds.
 */
export function stripAuctionRepairCostAmounts(text: string): string {
  const re = new RegExp(MONEY_LEAD_SRC + MONEY_AMOUNT_SRC, "giu");
  let changed = false;
  const out = text.replace(re, (m: string, offset: number) => {
    const around = text.slice(Math.max(0, offset - 80), offset) + " " + text.slice(offset + m.length, offset + m.length + 40);
    if (!REPAIR_CONTEXT_RE.test(around)) return m;
    changed = true;
    return "";
  });
  if (!changed) return text;
  return out
    .replace(/\(\s*\)/g, "")
    .replace(/[ \u00a0]{2,}/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/([,;:])(?=[.!?])/g, "")
    .trim();
}

/**
 * Skaitļu pārbaude: katram avota skaitlim (>= 2 cipari; naudas summas neskaita - remonta EUR tulkojumā izņem) jābūt arī
 * tulkojumā. Salīdzina ciparu virknes bez atdalītājiem, tāpēc «142.300» = «142 300» un «142 tkm» = «142 000 km».
 */
export function auctionTextTranslationKeepsNumbers(source: string, translation: string): boolean {
  const digits = translation.replace(/\D+/g, "");
  const runs = source.replace(new RegExp(MONEY_AMOUNT_SRC, "giu"), " ").match(/\d{2,}/g) ?? [];
  return runs.every((n) => digits.includes(n));
}

/**
 * AI tulkojuma pieņemšana: null = atmest (PDF rāda oriģinālu, nekas netiek saglabāts). Atmet tukšu, pārāk garu
 * (nogriezts teikuma vidū būtu pusgatavs teksts) un tādu, kurā pazudis avota skaitlis.
 */
export function acceptAuctionTextTranslation(source: string, raw: string): string | null {
  const t = raw.replace(/[–—]/g, "-").trim();
  if (!t || t.length > AUCTION_TEXT_TRANSLATION_MAX_LEN) return null;
  if (!auctionTextTranslationKeepsNumbers(source, t)) return null;
  const cleaned = cleanAuctionTextTranslation(stripAuctionRepairCostAmounts(t));
  return cleaned || null;
}

/** Uzticama normalizācija no saglabātā JSON. */
export function parseAuctionTextTranslationsDoc(raw: unknown): AuctionTextTranslationsDoc {
  const doc = emptyAuctionTextTranslationsDoc();
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  const items = Array.isArray(o?.items) ? (o!.items as unknown[]) : [];
  const seen = new Set<string>();
  for (const x of items) {
    const r = x && typeof x === "object" ? (x as Record<string, unknown>) : null;
    if (!r || !isLang(r.lang)) continue;
    const source = typeof r.source === "string" ? r.source.trim().slice(0, AUCTION_TEXT_SOURCE_MAX_LEN) : "";
    const text = typeof r.text === "string" ? cleanAuctionTextTranslation(r.text) : "";
    if (!source || !text) continue;
    const key = auctionTextTranslationKey(r.lang, source);
    if (seen.has(key)) continue;
    seen.add(key);
    doc.items.push({
      lang: r.lang,
      source,
      text,
      model: typeof r.model === "string" ? r.model.slice(0, 80) : "",
      at: typeof r.at === "string" ? r.at.slice(0, 40) : "",
      ...(r.edited === true ? { edited: true } : {}),
    });
  }
  return doc;
}

function indexDoc(doc: AuctionTextTranslationsDoc): Map<string, AuctionTextTranslationItem> {
  return new Map(doc.items.map((it) => [auctionTextTranslationKey(it.lang, it.source), it]));
}

/** Saglabātie tulkojumi šiem tekstiem (oriģināls -> tulkojums). */
export function savedAuctionTextTranslations(
  doc: AuctionTextTranslationsDoc,
  lang: ClientReportLang,
  texts: readonly string[],
): Map<string, string> {
  const idx = indexDoc(doc);
  const out = new Map<string, string>();
  for (const t of texts) {
    const hit = idx.get(auctionTextTranslationKey(lang, t));
    if (hit) out.set(t, hit.text);
  }
  return out;
}

/** Teksti, kuriem vēl nav saglabāta tulkojuma (unikāli, secība saglabāta). */
export function missingAuctionTextTranslations(
  doc: AuctionTextTranslationsDoc,
  lang: ClientReportLang,
  texts: readonly string[],
): string[] {
  const idx = indexDoc(doc);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of texts) {
    const t = raw.trim();
    if (!t || t.length > AUCTION_TEXT_SOURCE_MAX_LEN) continue;
    const key = auctionTextTranslationKey(lang, t);
    if (seen.has(key) || idx.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

function capItems(items: AuctionTextTranslationItem[]): AuctionTextTranslationItem[] {
  if (items.length <= AUCTION_TEXT_TRANSLATIONS_MAX_ITEMS) return items;
  const edited = items.filter((i) => i.edited);
  const auto = items.filter((i) => !i.edited);
  const room = Math.max(0, AUCTION_TEXT_TRANSLATIONS_MAX_ITEMS - edited.length);
  const keep = new Set(auto.slice(auto.length - room));
  return items.filter((i) => i.edited || keep.has(i));
}

/**
 * Jaunie AI tulkojumi dokumentā. Esošie ieraksti netiek pārrakstīti (īpaši `edited`); tukšs tulkojums vai
 * tulkojums = oriģināls (teksts jau mērķvalodā) arī tiek saglabāts, lai to nepieprasītu atkal.
 */
export function mergeAuctionTextTranslations(
  doc: AuctionTextTranslationsDoc,
  lang: ClientReportLang,
  translations: ReadonlyMap<string, string>,
  model: string,
  now: Date = new Date(),
): AuctionTextTranslationsDoc {
  const idx = indexDoc(doc);
  const items = [...doc.items];
  for (const [source, text] of translations) {
    const s = source.trim().slice(0, AUCTION_TEXT_SOURCE_MAX_LEN);
    // Pārāk garu tulkojumu nesaglabā (nogriezts būtu pusgatavs) - PDF rāda oriģinālu.
    if (text.trim().length > AUCTION_TEXT_TRANSLATION_MAX_LEN) continue;
    const t = cleanAuctionTextTranslation(text);
    if (!s || !t) continue;
    const key = auctionTextTranslationKey(lang, s);
    if (idx.has(key)) continue;
    const item: AuctionTextTranslationItem = { lang, source: s, text: t, model, at: now.toISOString() };
    idx.set(key, item);
    items.push(item);
  }
  return { v: 1, items: capItems(items) };
}

/** Admin labojums: tulkojums ar roku (`edited`), vai - tukšs teksts - ieraksta dzēšana (nākamais PDF tulkos no jauna). */
export function editAuctionTextTranslation(
  doc: AuctionTextTranslationsDoc,
  lang: ClientReportLang,
  source: string,
  text: string,
  now: Date = new Date(),
): AuctionTextTranslationsDoc {
  const key = auctionTextTranslationKey(lang, source);
  const rest = doc.items.filter((i) => auctionTextTranslationKey(i.lang, i.source) !== key);
  const t = cleanAuctionTextTranslation(text);
  if (!t) return { v: 1, items: rest };
  const s = source.trim().slice(0, AUCTION_TEXT_SOURCE_MAX_LEN);
  return { v: 1, items: [...rest, { lang, source: s, text: t, model: "admin", at: now.toISOString(), edited: true }] };
}

export type ResolveAuctionTextTranslationsDeps = {
  load: () => Promise<AuctionTextTranslationsDoc>;
  save: (doc: AuctionTextTranslationsDoc) => Promise<boolean>;
  translate: (texts: string[], lang: ClientReportLang) => Promise<{ map: Map<string, string>; model: string }>;
  now?: () => Date;
};

/**
 * Tulkojumi PDF būvei: saglabātie + tikai trūkstošie caur AI (vienreiz), jaunie uzreiz saglabāti.
 * AI kļūda nekad neaptur PDF - trūkstošie paliek oriģinālā (izsaucējs rāda oriģinālu).
 */
export async function resolveAuctionTextTranslations(
  texts: readonly string[],
  lang: ClientReportLang,
  deps: ResolveAuctionTextTranslationsDeps,
): Promise<{ translations: Map<string, string>; generated: number; saved: boolean }> {
  const doc = await deps.load().catch(() => emptyAuctionTextTranslationsDoc());
  const missing = missingAuctionTextTranslations(doc, lang, texts);
  let next = doc;
  let generated = 0;
  let saved = false;
  if (missing.length > 0) {
    try {
      const { map, model } = await deps.translate(missing, lang);
      const fresh = new Map([...map].filter(([k, v]) => missing.includes(k) && v.trim()));
      generated = fresh.size;
      if (generated > 0) {
        next = mergeAuctionTextTranslations(doc, lang, fresh, model, deps.now?.() ?? new Date());
        saved = await deps.save(next).catch(() => false);
      }
    } catch {
      /* PDF ar oriģinālu */
    }
  }
  return { translations: savedAuctionTextTranslations(next, lang, texts), generated, saved };
}
