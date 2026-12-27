/**
 * Klienta teksta vārdnīca un stila noteikumi (Nils 25.12, BMW 530d FlashMax pret Nila gala versiju).
 *
 * VIENA vieta: (1) prompts - `buildClientWordingPromptRules()` iet visos lauku promptos caur
 * `buildBannedVocabularyPromptRules` (PROVIN_REPORT_COPY_VOCABULARY) un FlashMax noslēguma pārbaudē;
 * (2) pēc AI - `applyClientWordingReplacements` droši aizvieto ģenerēto tekstu (visi FlashMax / ✨ lauki);
 * (3) pirms PDF - `findClientWordingHits` tikai brīdina (ar roku labotu tekstu NEMAINA).
 *
 * Jaunu vārdu pievieno tikai šeit + tests `provin-client-wording.test.ts` (visi locījumi).
 * Fails bez importiem - lieto arī pārlūks.
 */

export type ClientWordingKind =
  | "sarunvaloda"
  | "burtisks tulkojums"
  | "žargons"
  | "pārāk sarežģīti"
  | "liekvārdība";

export type ClientWordingEntry = {
  id: string;
  /** Slikti (cilvēkam lasāms; rāda promptā un brīdinājumā). */
  bad: string;
  /** Pareizi (ieteikums; promptā un brīdinājumā). */
  good: string;
  kind: ClientWordingKind;
  /** Atrod visus locījumus (u - unicode, i - lielie/mazie burti). */
  pattern: RegExp;
  /**
   * Droša aizvietošana. Atgriež aizstājēju vai `null` (atstāj, tikai brīdina).
   * Nav - vārds tikai brīdinājumam (nozīme atkarīga no konteksta, cilvēks / AI pārraksta).
   */
  replace?: (match: string) => string | null;
};

const L = "\\p{L}";

/** Lielais burts saglabājas: «Kaite» -> «Problēma». */
function keepCase(src: string, out: string): string {
  return /^\p{Lu}/u.test(src) ? out.charAt(0).toUpperCase() + out.slice(1) : out;
}

/** Galotņu tabula: vārda sākums tiek atpazīts pēc saknes, galotne - pēc tabulas. */
function byEnding(stem: RegExp, table: Record<string, string>, newStem: string) {
  return (m: string): string | null => {
    const s = stem.exec(m);
    if (!s) return null;
    const end = m.slice(s[0].length).toLowerCase();
    const to = table[end];
    return to == null ? null : keepCase(m, newStem + to);
  };
}

/** kaite (5. dekl.) -> problēma (4. dekl.), abas sieviešu dzimtē - īpašības vārds paliek. */
const KAITE_ENDINGS: Record<string, string> = {
  e: "a",
  es: "as",
  ei: "ai",
  i: "u",
  ēm: "ām",
  // «kaitē» un «kaitēs» ir arī darbības vārds («sāls kaitē virsbūvei») - tikai brīdinājums.
};

/** tunelis -> mezgls (vīriešu dzimte abiem): galotne pēc «tune». */
const TUNELIS_TO_MEZGLS: Record<string, string> = {
  lis: "s",
  "ļa": "a",
  lim: "am",
  li: "u",
  "lī": "ā",
  "ļi": "i",
  "ļu": "u",
  "ļiem": "iem",
  "ļus": "us",
  "ļos": "os",
};

function tunelisToMezgls(m: string): string | null {
  if (!/^tune/iu.test(m)) return null;
  const to = TUNELIS_TO_MEZGLS[m.slice(4).toLowerCase()];
  return to == null ? null : keepCase(m, `mezgl${to}`);
}

/** sajūga ķeršana -> sajūga saķere */
const KERSANA_ENDINGS: Record<string, string> = { a: "e", as: "es", ai: "ei", u: "i", ā: "ē" };

export const CLIENT_WORDING: readonly ClientWordingEntry[] = [
  {
    id: "kaite",
    bad: "kaite / kaites / kaišu",
    good: "problēma (vai bojājums, nodilums - pēc konteksta)",
    kind: "sarunvaloda",
    pattern: new RegExp(`(?<!${L})[Kk]ai(?:te|tes|tei|ti|tē|tēm|tēs|šu)(?!${L})`, "u"),
    replace: (m) => {
      if (/^kaišu$/iu.test(m)) return keepCase(m, "problēmu");
      return byEnding(/^[Kk]ait/u, KAITE_ENDINGS, "problēm")(m);
    },
  },
  {
    id: "tunelis_transmisijas",
    bad: "transmisijas tunelis",
    good: "transmisijas mezgls / transmisija",
    kind: "burtisks tulkojums",
    pattern: new RegExp(`(?<!${L})transmisijas\\s+tune(?:lis|ļa|lim|li|lī|ļi|ļu|ļiem|ļus|ļos)(?!${L})`, "iu"),
    replace: (m) => {
      const w = /tune\p{L}*$/iu.exec(m);
      if (!w) return null;
      const to = tunelisToMezgls(w[0]);
      return to == null ? null : m.slice(0, w.index) + to;
    },
  },
  {
    id: "tunelis",
    bad: "tunelis (centrālais / grīdas tunelis)",
    good: "transmisija / centrālā konsole / virsbūves apakšdaļa - pēc nozīmes",
    kind: "burtisks tulkojums",
    pattern: new RegExp(`(?<!${L})(?<!transmisijas\\s)[Tt]une(?:lis|ļa|lim|li|lī|ļi|ļu|ļiem|ļus|ļos)(?!${L})`, "u"),
  },
  {
    id: "mikro",
    bad: "mikrogrūdieni / mikrovibrācijas / mikroraustīšanās",
    good: "grūdieni / vibrācijas / raustīšanās",
    kind: "pārāk sarežģīti",
    pattern: new RegExp(`(?<!${L})[Mm]ikro(?:grūdien|vibrācij|raustī|triecien)${L}*`, "u"),
    replace: (m) => keepCase(m, m.slice(5)),
  },
  {
    id: "elektriski_darbinams",
    bad: "elektriski darbināmais (bagāžnieka vāks u.c.)",
    good: "elektriskais",
    kind: "liekvārdība",
    pattern: new RegExp(`(?<!${L})[Ee]lektriski\\s+darbinām(${L}+)`, "u"),
    replace: (m) => {
      const end = /darbinām(\p{L}+)$/u.exec(m)?.[1];
      return end ? keepCase(m, `elektrisk${end}`) : null;
    },
  },
  {
    id: "paklajins",
    bad: "paklājiņi",
    good: "paklāji",
    kind: "sarunvaloda",
    pattern: new RegExp(`(?<!${L})[Pp]aklājiņ(?:š|i|u|us|iem|os|a|am|ā)(?!${L})`, "u"),
    replace: (m) => {
      const end = m.slice("paklājiņ".length).toLowerCase();
      return keepCase(m, end === "š" ? "paklājs" : `paklāj${end}`);
    },
  },
  {
    id: "virspuseji_izvertejot",
    bad: "Virspusēji izvērtējot",
    good: "Izvērtējot",
    kind: "liekvārdība",
    // Nila pogas «Nav vizuālo defektu» teksts (22.10) paliek burtiski - citādi atzīmi vairs neatpazīst.
    pattern: /(?<!\p{L})[Vv]irspusēji\s+izvērtējot(?!\p{L})(?!\s+sludinājuma\s+fotogrāfijas,\s+būtiski)/u,
    replace: (m) => keepCase(m, "izvērtējot"),
  },
  {
    id: "sajuga_kersana",
    bad: "sajūga ķeršana",
    good: "sajūga saķere",
    kind: "burtisks tulkojums",
    pattern: /(?<!\p{L})sajūga\s+ķeršan(?:a|as|ai|u|ā)(?!\p{L})/iu,
    replace: (m) => {
      const end = /ķeršan(\p{L}+)$/u.exec(m)?.[1]?.toLowerCase() ?? "";
      const to = KERSANA_ENDINGS[end];
      return to == null ? null : `${m.slice(0, m.length - `ķeršan${end}`.length)}saķer${to}`;
    },
  },
  // --- Tikai brīdinājums (nozīme atkarīga no konteksta) ---
  {
    id: "trokšņu_onomatopeja",
    bad: "žvadzoņa / graboņa / švīkstoņa / klaboņa",
    good: "metālisks troksnis / klaudzieni / troksnis (konkrēti, kur un kad)",
    kind: "sarunvaloda",
    pattern: /(?<!\p{L})(?:žvadzoņ|graboņ|švīkstoņ|klaboņ)\p{L}*/iu,
  },
  {
    id: "akseleracija",
    bad: "akselerācija",
    good: "paātrinājums",
    kind: "burtisks tulkojums",
    pattern: /(?<!\p{L})akselerācij\p{L}*/iu,
  },
  {
    id: "resurss",
    bad: "resurss (eļļas maiņas resurss, darbības resursa noslēgums)",
    good: "nolietojums / stāvoklis",
    kind: "žargons",
    pattern: /(?<!\p{L})resurs(?:s|a|am|u|ā|i|iem|us)(?!\p{L})/iu,
  },
  {
    id: "kalposanas_laiks",
    bad: "kalpošanas laiks",
    good: "nolietojums",
    kind: "pārāk sarežģīti",
    pattern: /(?<!\p{L})kalpošanas\s+laik\p{L}*/iu,
  },
  {
    id: "noberze",
    bad: "noberze (klaņa gultņu noberze)",
    good: "nodilums",
    kind: "burtisks tulkojums",
    pattern: /(?<!\p{L})noberz(?:e|es|ei|i|ē|ēm|ēs)(?!\p{L})/iu,
  },
  {
    id: "bloķēšanas_sajūgs",
    bad: "hidrotransformatora bloķēšanas sajūgs",
    good: "hidrotransformators",
    kind: "pārāk sarežģīti",
    pattern: /hidrotransformatora\s+bloķēšanas\s+sajūg\p{L}*/iu,
  },
  {
    id: "pirmsimporta",
    bad: "pirmsimporta",
    good: "pirms ievešanas",
    kind: "burtisks tulkojums",
    pattern: /(?<!\p{L})pirmsimporta(?!\p{L})/iu,
  },
  {
    id: "lineārs",
    bad: "nobraukuma līkne ir lineāra",
    good: "nobraukums pieaug vienmērīgi",
    kind: "burtisks tulkojums",
    pattern: /(?<!\p{L})(?:lineār\p{L}*|nobraukuma\s+līkn\p{L}*)/iu,
  },
  {
    id: "wholesale",
    bad: "wholesale segments",
    good: "vairumtirdzniecība",
    kind: "žargons",
    pattern: /(?<!\p{L})wholesale(?!\p{L})/iu,
  },
] as const;

export type ClientWordingHit = { id: string; bad: string; good: string; kind: ClientWordingKind; match: string };

function globalOf(re: RegExp): RegExp {
  return new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
}

/**
 * Pēc AI: droši aizvieto vārdnīcas vārdus ģenerētajā tekstā. Izsauc TIKAI AI izvadei ģenerēšanas brīdī -
 * nekad uz saglabātu operatora tekstu. `keep` - teksts, kura vārdus nedrīkst mainīt (operatora bāze,
 * ko AI papildina): ja tieši tas pats vārds tur ir, tas paliek.
 */
export function applyClientWordingReplacements(text: string, opts: { keep?: string } = {}): string {
  if (!text) return text;
  const keep = (opts.keep ?? "").toLowerCase();
  let out = text;
  for (const e of CLIENT_WORDING) {
    if (!e.replace) continue;
    const rep = e.replace;
    out = out.replace(globalOf(e.pattern), (m) => {
      if (keep && keep.includes(m.toLowerCase())) return m;
      return rep(m) ?? m;
    });
  }
  return out;
}

/** Vārdnīcas trāpījumi (tikai brīdinājumam - tekstu nemaina). */
export function findClientWordingHits(text: string): ClientWordingHit[] {
  if (!text) return [];
  const out: ClientWordingHit[] = [];
  for (const e of CLIENT_WORDING) {
    const m = e.pattern.exec(text);
    if (m) out.push({ id: e.id, bad: e.bad, good: e.good, kind: e.kind, match: m[0] });
  }
  return out;
}

/** Saīsinājumu frāzes, kas laukā drīkst būt ne vairāk kā vienreiz (Nils izņēma atkārtojumus). */
const ONCE_PER_FIELD: ReadonlyArray<{ id: string; label: string; re: RegExp }> = [
  { id: "nemot_vera", label: "Ņemot vērā", re: /(?<!\p{L})ņemot\s+vērā(?!\p{L})/giu },
  { id: "vadibas_blokos", label: "salīdzināt nobraukumu vairākos vadības blokos", re: /vairākos\s+(?:elektroniskajos\s+)?vadības\s+blokos/giu },
  { id: "servisa_dokumentus", label: "pieprasīt servisa dokumentus", re: /pieprasīt\s+servisa\s+dokumentus/giu },
];

export type ClientRepeatHit = { id: string; label: string; count: number };

/** Atkārtota šablona frāze vienā laukā (≥2). Tikai brīdinājums. */
export function findRepeatedClientPhrases(text: string): ClientRepeatHit[] {
  if (!text) return [];
  return ONCE_PER_FIELD.map((p) => ({ id: p.id, label: p.label, count: text.match(p.re)?.length ?? 0 })).filter((h) => h.count >= 2);
}

/** Teikums, kas pārāk garš klientam (vārdi). Skaitļi un datumi skaitās kā vārdi. */
export const CLIENT_SENTENCE_MAX_WORDS = 40;

/** Pārāk gari teikumi (tikai brīdinājums; vārdu skaits ir uzticams, «sarežģītība» - nē). */
export function findLongClientSentences(text: string, maxWords = CLIENT_SENTENCE_MAX_WORDS): string[] {
  if (!text) return [];
  return text
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+(?=\p{Lu})/u))
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length > maxWords);
}

/** Stila noteikumi (Nila labojumi 25.12) - promptā vienreiz. */
export const CLIENT_STYLE_RULES_LV = [
  "Vienkārša, profesionāla autoservisa valoda: kā pieredzējis meistars skaidro klientam - īsi teikumi (līdz ~25 vārdiem), viena doma teikumā.",
  "Sāc ar faktu un skaitli, nevis ar ievadu («Ņemot vērā…», «Datu avotos ir fiksēts…»).",
  "Aprēķinu raksti saprotami: «lai rādījums būtu īsts, gada laikā būtu jānobrauc ap 161 000 km», ne «pieaudzis par 160 920 km (~170 000 km gadā)».",
  "Nedublē: ieteikumu (servisa dokumenti, vadības bloki, krāsas mērītājs) laukā raksti vienreiz; tas, kas ir citā sadaļā, šeit nav jāatkārto.",
  "Nav liekvārdības: «elektriskais bagāžnieka vāks», ne «elektriski darbināmais»; «grīda», ne «grīdas apdare»; «metāliski trokšņi», ne «metāliska žvadzoņa vai ritmisks troksnis».",
  "Pazīstami termini, ne burtiski tulkojumi: «hidrotransformators», «paātrinājums», «nodilums», «saķere».",
  "Nepārspīlē sekas (bez «vai pat dzinēja iestrēgšanas»), neizdomā aprīkojumu un vietas, ko dati nesaka.",
  "Foto analīzē tikai redzamais, 1-2 teikumi; neatkārto nobraukuma un bojājumu stāstu.",
  "Kritums ievešanas brīdī ir «odometra manipulācija» (Nils 18.11) - to nemīkstini uz «samazinājums».",
].join(" ");

/** Viens bloks promptā: vārdnīca + stils. */
export function buildClientWordingPromptRules(): string {
  const words = CLIENT_WORDING.map((e) => `„${e.bad}” → ${e.good}`).join("; ");
  return `PROVIN VĀRDNĪCA (klienta tekstā nekad): ${words}. STILS: ${CLIENT_STYLE_RULES_LV}`;
}
