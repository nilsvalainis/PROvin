/**
 * Nila 17.12.2026 likums: ja auto ievests caur starpniekiem (vairākas valstis, LV neregistrēts vai nesen
 * reģistrēts, pārdevējs tirgotājs / autoplacis / pārpircējs), AI neiesaka «pajautāt pārdevējam» par vēsturiskiem
 * notikumiem (remonti, negadījumi, nobraukums pirms ievešanas) - pārdevējs iepriekšējos īpašniekus nav redzējis.
 * Tā vietā: fiziska pārbaude un pieejamie dokumenti.
 *
 * Prompta daļa: `AI_INTERMEDIARY_IMPORT_RULES` (lib/provin-style-canon.ts). Šis ir deterministisks pēcfiltrs
 * (klātienes apskate, kopsavilkums, negadījumu kopsavilkums); strādā TIKAI, ja kontekstā droši redzams starpnieks.
 * Privātpersonas-ilggadēja īpašnieka gadījumā neko nemaina.
 */
import { splitIntoSentences } from "@/lib/lv-sentences";

const P = String.raw`\p{L}`;

/** Valstu saknes (LV locījumi): vismaz divas dažādas ārvalstis = vairāku valstu ķēde. */
const FOREIGN_COUNTRY_STEMS = [
  "Slovēnij", "Vācij", "Francij", "Itālij", "Nīderland", "Beļģij", "Polij", "Zviedrij", "Dānij", "Somij",
  "Norvēģij", "Čehij", "Austrij", "Šveic", "Spānij", "Portugāl", "Lielbritānij", "Igaunij", "Lietuv",
  "Horvātij", "Ungārij", "Slovākij", "Rumānij", "Bulgārij", "ASV", "Kanād", "Īrij", "Luksemburg",
];

const DEALER_SELLER_RE = new RegExp(
  String.raw`(?<!${P})(?:autoplac|autosalon|pārpircēj|starpniek|tirgotāj|komersant)${P}*`,
  "iu",
);
const PRIVATE_SELLER_RE = /privātperson|privāts\s+pārdevēj|ilggadēj\p{L}*\s+īpašnieks|pirmais\s+īpašnieks/iu;
const LV_UNREGISTERED_RE = new RegExp(
  [
    String.raw`(?:Latvij${P}*|\bLV\b|CSDD)[^.\n]{0,40}?(?:nav\s+reģistrēt|nereģistrēt|neregistrēt|nav\s+reģistr)`,
    String.raw`(?:neregistrēt|nereģistrēt)${P}*[^.\n]{0,30}?(?:Latvij|\bLV\b)`,
    String.raw`nav\s+reģistrēt${P}*\s+Latvijā`,
  ].join("|"),
  "iu",
);
const LV_RECENT_FIRST_REG_RE = /pirmā\s+reģistrācij\p{L}*\s+Latvijā[^.\n]{0,30}?\b(20\d{2})\b/iu;

function foreignCountryCount(text: string): number {
  let n = 0;
  for (const stem of FOREIGN_COUNTRY_STEMS) {
    if (new RegExp(`(?<!${P})${stem}`, "u").test(text)) n += 1;
  }
  return n;
}

/**
 * Vai kontekstā droši redzams, ka auto nāk caur starpniekiem. Vajag vismaz 2 no 3 pazīmēm
 * (tirgotājs/autoplacis, vairākas ārvalstis, LV neregistrēts vai nesen reģistrēts) un vismaz vienu no
 * «tirgotājs» vai «LV neregistrēts» (tikai vairākas valstis vēl nav starpnieks).
 */
export function detectIntermediaryImport(text: string | null | undefined, now = new Date()): boolean {
  if (!text) return false;
  const dealer = DEALER_SELLER_RE.test(text);
  if (!dealer && PRIVATE_SELLER_RE.test(text)) return false;
  const multi = foreignCountryCount(text) >= 2;
  const recent = LV_RECENT_FIRST_REG_RE.exec(text);
  const lvUnreg =
    LV_UNREGISTERED_RE.test(text) || (recent != null && Number(recent[1]) >= now.getFullYear() - 1);
  if (!dealer && !lvUnreg) return false;
  return Number(dealer) + Number(multi) + Number(lvUnreg) >= 2;
}

const ASK_VERB = String.raw`(?:pajaut|jaut|vaic|pavaic|uzprasi|noskaidro|precizē|lūdz|lūg)${P}*`;
const ASK_EXPLAIN = String.raw`(?:paskaidro|izskaidro|pastāst|komentē|apstiprin|precizē|atbild)${P}*`;
const SELLER = String.raw`(?:pārdevēj|tirgotāj|autoplac|komersant|pārpircēj|starpniek)${P}*`;
const HISTORY = String.raw`(?:remont|negadījum|bojājum|pretenzij|avārij|nobraukum|servis|vēstur|īpašnieku|krāsoj|nomaiņ|trieciens|trieciena|(?:19|20)\d{2})`;
const DOCUMENT = /dokument|grāmatiņ|apliecīb|līgum|rēķin|akt[su]?\b|pārbaudes\s+protokol|uzrād/iu;

const SELLER_ASK_RE = new RegExp(
  [
    String.raw`(?<!${P})${ASK_VERB}[^.!?\n]{0,60}?(?<!${P})${SELLER}`,
    String.raw`(?<!${P})${SELLER}[^.!?\n]{0,60}?(?<!${P})${ASK_EXPLAIN}`,
  ].join("|"),
  "iu",
);
const HISTORY_RE = new RegExp(`(?<![\\p{L}\\p{N}])${HISTORY}`, "iu");

export const INTERMEDIARY_REPLACEMENT_SENTENCE =
  "Notikumus, kas bijuši pirms auto nonākšanas pie pārdevēja, nevajag balstīt uz pārdevēja stāstu: tie jāpārbauda fiziski (krāsas biezuma mērītājs, šuves un spraugas, nesošās daļas, diagnostika servisā), un jālūdz pieejamie dokumenti (ārzemju reģistrācijas apliecība, importa un eksporta dokumenti, servisa grāmatiņa, ja ir).";

const REPLACEMENT_MARKER = "pirms auto nonākšanas pie pārdevēja";

/** Teikums iesaka jautāt pārdevējam par vēsturisku notikumu (ne par dokumentiem). */
export function sentenceAsksSellerAboutHistory(sentence: string): boolean {
  if (sentence.includes(REPLACEMENT_MARKER)) return false;
  if (DOCUMENT.test(sentence)) return false;
  return SELLER_ASK_RE.test(sentence) && HISTORY_RE.test(sentence);
}

export function findSellerHistoryAsks(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split("\n")) {
    for (const raw of splitIntoSentences(line)) {
      const s = raw.trim();
      if (s && sentenceAsksSellerAboutHistory(s)) out.push(s);
    }
  }
  return out;
}

/** Lūguma daļā pašā ir nobraukuma fakts («… kāpēc nobraukti tikai 5 000 km») - izņemot lūgumu, fakts pazustu. */
const ASK_CARRIES_FACT_RE = /\d\s*(?:tūkst\.?\s*)?km(?!\p{L})|manipulācij|kritum|samazināj/iu;
/** Palīgteikums, kas bez lūguma nav patstāvīgs. */
const DEPENDENT_LEAD_RE = /^(?:ja|lai|kad|jo|par|pirms|pēc|klātienē|papildus|vienlaikus|tāpēc|tādēļ|ieteicam\p{L}*|iesakām|vērts)(?!\p{L})/iu;

/**
 * Sadala teikumu: fakts pirms lūguma / pats lūgums / fakts aiz «;». Fakts paliek vārds vārdā.
 * `null` - lūgumu nevar izņemt, nepazaudējot faktu; tad teikumu nemaina (par to brīdina critic un pārbaude pirms PDF).
 */
export function splitSellerAsk(sentence: string): { before: string; after: string } | null {
  const s = sentence.trim();
  const at = SELLER_ASK_RE.exec(s)?.index;
  if (at == null) return null;
  const head = s.slice(0, at);
  const sep = [...head.matchAll(/\s+-\s+|[;:]\s+|,\s+/gu)].pop();
  const start = sep ? sep.index : 0;
  const tailAt = s.indexOf("; ", at);
  const ask = s.slice(start, tailAt < 0 ? undefined : tailAt);
  // Gads PIRMS lūguma tajā pašā daļā ir fakts («Auto 2019. gadā bijis negadījumā un ieteicams pajautāt …»).
  if (ASK_CARRIES_FACT_RE.test(ask) || /(?<!\d)(?:19|20)\d{2}(?!\d)/.test(s.slice(start, at))) return null;
  let before = s.slice(0, start).trim().replace(/^Tā\s+kā\s+/iu, "");
  if (!before || DEPENDENT_LEAD_RE.test(before)) {
    if (ASK_CARRIES_FACT_RE.test(before) || /\d{4}/.test(before)) return null;
    before = "";
  }
  const after = tailAt < 0 ? "" : s.slice(tailAt + 2).trim();
  const full = (x: string) => (x ? `${x[0]!.toUpperCase()}${x.slice(1).replace(/[.!?]+$/, "")}.` : "");
  return { before: full(before), after: full(after) };
}

/** Teikums ar izņemtu lūgumu; `withReplacement` - pievieno fizisko pārbaužu teikumu. */
export function rewriteSellerAskSentence(sentence: string, withReplacement: boolean): string | null {
  const parts = splitSellerAsk(sentence);
  if (!parts) return null;
  return [parts.before, withReplacement ? INTERMEDIARY_REPLACEMENT_SENTENCE : "", parts.after].filter(Boolean).join(" ");
}

/**
 * Pārraksta «pajautājiet pārdevējam par … (vēsturisks notikums)» uz fizisko pārbaužu + dokumentu teikumu
 * (tikai pirmo reizi tekstā; tālākos šādus teikumus izmet). Ja `intermediary` nav true - neko nemaina.
 * `keep` - ar roku rakstīts teksts: tā teikumus nemaina.
 */
export function rewriteSellerHistoryAsks(text: string, intermediary: boolean, keep = ""): string {
  if (!text || !intermediary) return text;
  if (findSellerHistoryAsks(text).length === 0) return text;
  let used = text.includes(REPLACEMENT_MARKER);
  return text
    .split("\n")
    .map((line) => {
      const parts = splitIntoSentences(line);
      const out: string[] = [];
      let changed = false;
      for (const part of parts) {
        if (!sentenceAsksSellerAboutHistory(part.trim()) || keep.includes(part.trim())) {
          out.push(part);
          continue;
        }
        const next = rewriteSellerAskSentence(part, !used);
        if (next == null) {
          out.push(part);
          continue;
        }
        changed = true;
        used = true;
        const lead = /^\s*/.exec(part)?.[0] ?? "";
        const tail = /\s*$/.exec(part)?.[0] ?? "";
        if (next) out.push(`${lead}${next}${tail}`);
      }
      const joined = out.join("");
      return changed ? joined.trimEnd() : joined;
    })
    .filter((line, i, all) => line.trim() !== "" || (all[i - 1] ?? "x").trim() !== "" || i === 0)
    .join("\n");
}
