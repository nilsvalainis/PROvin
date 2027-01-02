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
  /**
   * 29.12: citāti no avotiem («…», „…”, "…", rinda ar «(oriģināls)») netiek aiztikti - tie ir avota vārdi.
   */
  skipQuoted?: boolean;
  /**
   * 29.12 (Nils): nepamatota frāze - pēc AI izmet palīgteikumu ar to (ja teikums paliek pilns), citādi visu teikumu.
   */
  drop?: boolean;
  /** 31.12: labo tikai kods - promptā neliek (lai prompti neaug). */
  codeOnly?: boolean;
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
    // 29.12 (Nils «A»): vienmēr «ātrumkārba» (arī DSG: «divsajūgu ātrumkārba»); abi vārdi 4. deklinācijā - galotne paliek.
    id: "parnesumkarba",
    bad: "pārnesumkārba / pārnesumu kārba",
    good: "ātrumkārba",
    kind: "burtisks tulkojums",
    pattern: new RegExp(`(?<!${L})[Pp]ārnesum(?:u\\s+)?kārb(?:a|as|ai|u|ā|ām|ās|u)(?!${L})`, "u"),
    replace: (m) => {
      const end = /kārb(\p{L}*)$/u.exec(m)?.[1] ?? "";
      return keepCase(m, `ātrumkārb${end}`);
    },
    skipQuoted: true,
  },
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
  {
    // 02.01.2027 (Nils): «apvadrullīti - nav tāds vārds».
    id: "apvadrullitis",
    codeOnly: true,
    bad: "apvadrullītis",
    good: "vadrullītis",
    kind: "burtisks tulkojums",
    pattern: /(?<!\p{L})apvadrull\p{L}*/iu,
    replace: (m) => keepCase(m, m.slice(2).toLowerCase()),
  },
  {
    // 31.12 (Nils, Audi A3): «Dzinējs jāiedarbina pilnībā atdzisušam» - locījumi nesaskan.
    id: "iedarbinat_atdzisusam",
    codeOnly: true,
    bad: "dzinējs jāiedarbina pilnībā atdzisušam",
    good: "dzinēju vēlams iedarbināt pilnībā aukstu",
    kind: "burtisks tulkojums",
    pattern: /(?<!\p{L})(?:dzinēj|motor)(?:s|am|u)\s+(?:ir\s+)?(?:jāiedarbina|ieteicams\s+iedarbināt|vēlams\s+iedarbināt)\s+(?:pilnībā\s+|pilnīgi\s+)?atdzisuš(?:am|u|i|s)(?!\p{L})/iu,
    replace: (m) => keepCase(m, `${/^motor/iu.test(m) ? "motoru" : "dzinēju"} vēlams iedarbināt pilnībā aukstu`),
  },
  {
    id: "visu_n_parnesumu",
    codeOnly: true,
    bad: "jāpārbauda visu 5 pārnesumu pārslēgšanās",
    good: "jāpārbauda visu pārnesumu pārslēgšanās",
    kind: "liekvārdība",
    pattern: /(?<!\p{L})visu\s+\d{1,2}\s+pārnesumu(?!\p{L})/iu,
    replace: (m) => keepCase(m, "visu pārnesumu"),
  },
  {
    id: "galvenais_risks_vertejums",
    codeOnly: true,
    bad: "Tas ir galvenais šī dzinēja darbības risks.",
    good: "(neraksti - secība jau rāda svarīgumu)",
    kind: "liekvārdība",
    pattern: /(?<=^|[.!?]\s)(?:tas|šis)\s+ir\s+(?:galvenais|lielākais|būtiskākais)\s+(?:šī|šā)\s+(?:dzinēja|motora|auto|automašīnas)\s+(?:\p{L}+\s+)?risks(?!\p{L})/iu,
    drop: true,
  },
  {
    id: "sinhronizatori_bez_krakskiem",
    codeOnly: true,
    bad: "Sinhronizatoriem jādarbojas bez pretestības un krakšķiem.",
    good: "(neraksti - pārnesumu pārslēgšanās pārbaude to jau ietver)",
    kind: "liekvārdība",
    pattern: /(?<=^|[.!?]\s)sinhronizator\p{L}*\s+jādarbojas(?!\p{L})/iu,
    drop: true,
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
    // 29.12 (Nils): «šosejas režīms» nobraukumā / riskos - nepamatots secinājums no tempa; visiem produktiem.
    id: "sosejas_rezims",
    bad: "šosejas režīms / ekspluatēts pa šoseju",
    good: "(neraksti - temps vien to nepierāda)",
    kind: "liekvārdība",
    pattern:
      /(?<!\p{L})šosej\p{L}*\s+(?:režīm\p{L}*|braukšan\p{L}*|ekspluatācij\p{L}*|lietošan\p{L}*|darba\s+auto\p{L}*)|(?<!\p{L})(?:ekspluatēt\p{L}*|lietot\p{L}*|braukt\p{L}*)\s+(?:galvenokārt\s+|pamatā\s+|pārsvarā\s+|lielākoties\s+)(?:pa\s+)?šosej(?:u|ām|ā|as)(?!\p{L})|(?<!\p{L})(?:galvenokārt|pamatā|pārsvarā|lielākoties)\s+(?:ekspluatēt\p{L}*|lietot\p{L}*|braukt\p{L}*)\s+(?:pa\s+)?šosej(?:u|ām|ā|as)(?!\p{L})/iu,
    drop: true,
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
    out = out.replace(globalOf(e.pattern), (m: string, ...rest: unknown[]) => {
      if (keep && keep.includes(m.toLowerCase())) return m;
      const at = rest.find((x): x is number => typeof x === "number") ?? -1;
      if (e.skipQuoted && at >= 0 && isInsideSourceQuote(out, at)) return m;
      return rep(m) ?? m;
    });
  }
  for (const e of CLIENT_WORDING) {
    if (e.drop) out = dropPhraseClauses(out, e.pattern, keep);
  }
  return out;
}

/** Pozīcija ir avota citātā: neaizvērtas pēdiņas pirms tās tajā pašā rindā vai rinda ar «(oriģināls)». */
export function isInsideSourceQuote(text: string, at: number): boolean {
  const lineStart = text.lastIndexOf("\n", at - 1) + 1;
  const lineEndRaw = text.indexOf("\n", at);
  const line = text.slice(lineStart, lineEndRaw < 0 ? text.length : lineEndRaw);
  if (/\(oriģināls\)|\(original\)/iu.test(line)) return true;
  const head = text.slice(lineStart, at);
  const opens = (head.match(/[«„]/gu) ?? []).length;
  const closes = (head.match(/[»”]/gu) ?? []).length;
  if (opens > closes) return true;
  return ((head.match(/"/g) ?? []).length % 2) === 1;
}

/**
 * Teikumi ar nepamatotu frāzi: ja frāze ir palīgteikumā aiz komata / defises un pārējais teikums ir pilns (≥ 4 vārdi) -
 * izmet palīgteikumu; citādi visu teikumu. `keep` (mazie burti) - operatora teksts, to neaiztiek.
 */
function dropPhraseClauses(text: string, pattern: RegExp, keep: string): string {
  const re = new RegExp(pattern.source, pattern.flags.replace("g", ""));
  return text
    .split("\n")
    .map((line) => {
      if (!re.test(line)) return line;
      const sentences = line.split(/(?<=[.!?])\s+(?=[\p{Lu}„"«(])/u);
      const kept = sentences
        .map((s) => {
          if (!re.test(s) || (keep && keep.includes(s.toLowerCase().trim()))) return s;
          const parts = s.split(/(,\s+|\s+-\s+)/u);
          for (let i = 2; i < parts.length; i += 2) {
            if (!re.test(parts[i]!)) continue;
            // Palīgteikums līdz nākamajam komatam / teikuma beigām.
            const rest = [...parts.slice(0, i - 1), ...parts.slice(i + 1)].join("").replace(/\s*[.!?]?$/u, "");
            const words = rest.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;
            if (words >= 4 && !re.test(rest)) return `${rest.replace(/[,\s-]+$/u, "")}${/[!?]$/.test(s) ? s.slice(-1) : "."}`;
          }
          return "";
        })
        .filter((s) => s.trim());
      return kept.join(" ");
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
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
  "Apgalvo tikai to, ko var pierādīt ar faktiem (Nils 29.12): kategoriski («ir nolietots», «ir sagaidāms», «ir bojāts») tikai, ja teikumā ir fakts no datiem (ieraksts, datums, mērījums); citādi varbūtības formā («var būt sagaidāms», «iespējams», «var liecināt»).",
  "Termins «ātrumkārba» (arī «divsajūgu ātrumkārba»), nekad «pārnesumkārba»; avotu citātus nemaini.",
].join(" ");

/** Viens bloks promptā: vārdnīca + stils. */
export function buildClientWordingPromptRules(): string {
  const words = CLIENT_WORDING.filter((e) => !e.codeOnly).map((e) => `„${e.bad}” → ${e.good}`).join("; ");
  return `PROVIN VĀRDNĪCA (klienta tekstā nekad): ${words}. STILS: ${CLIENT_STYLE_RULES_LV}`;
}
