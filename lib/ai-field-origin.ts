/**
 * Manuālo lauku aizsardzība (Nils 17.12): ja operators vai asistents lauku labojis ar roku, FLASH MAX un ✨
 * to NEpārraksta. Režīms pēc noklusējuma - PAPILDINĀT: manuālais teksts ir bāze, AI drīkst uzlabot valodu,
 * noformēt pēc lauka standarta un papildināt ar jauniem avotu faktiem, bet nedrīkst izmest manuālos faktus.
 * «Pārrakstīt pilnībā» tikai ar operatora ķeksi (FLASH MAX logā).
 *
 * Kā zina, ka lauks labots ar roku: katru reizi, kad AI darbs ieraksta lauku, serveris saglabā lauka teksta
 * nospiedumu (`FieldOriginStamp`, sk. lib/ai-field-origin-store.ts). Ja tagadējais teksts nesakrīt ar pēdējo AI
 * nospiedumu - lauks labots ar roku (admin redaktors, PATCH, asistents, pieņemts ieteikums). Vecie pasūtījumi bez
 * nospieduma: aizpildīts lauks = «nav zināms», aizsargāts tāpat kā manuāls (drošāk, nekā pārrakstīt).
 *
 * Tīrs fails (bez servera importiem) - lieto arī pārlūks un testi.
 */

export type FieldOriginKind = "empty" | "ai" | "manual" | "unknown";

/** Pēdējais AI ieraksts laukā (tikai nospiedums, ne teksts - personas dati glabātuvē nenonāk divreiz). */
export type FieldOriginStamp = {
  source: "ai";
  /** `fieldTextFingerprint` no lauka teksta tieši pēc AI ieraksta. */
  hash: string;
  at: string;
  /**
   * AI papildināja ar roku labotu lauku (papildināšanas režīms) - manuālie fakti tagad ir šajā tekstā, tāpēc lauks
   * paliek aizsargāts arī nākamajā FLASH MAX, līdz operators izvēlas «pārrakstīt pilnībā».
   */
  manualBase?: true;
  /** 25.12: operators AI tekstu pieņēma bez labojumiem - skaitās kā cilvēka teksts. */
  reviewed?: true;
};

export type FieldOriginStamps = Record<string, FieldOriginStamp>;

/** Atstarpes, nbsp un rindu beigas vienādas - redaktora HTML pārveide nedrīkst lauku padarīt «manuālu». */
export function normalizeFieldPlain(text: string | null | undefined): string {
  return (text ?? "")
    .replace(/[  ]/g, " ")
    .replace(/[—–]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/** FNV-1a 32 bitu nospiedums (pārlūkā un serverī vienāds, bez crypto). */
export function fieldTextFingerprint(text: string | null | undefined): string {
  const s = normalizeFieldPlain(text);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${s.length.toString(36)}-${h.toString(16).padStart(8, "0")}`;
}

export function makeFieldOriginStamp(
  text: string,
  at = new Date().toISOString(),
  opts: { manualBase?: boolean; reviewed?: boolean } = {},
): FieldOriginStamp {
  return {
    source: "ai",
    hash: fieldTextFingerprint(text),
    at,
    ...(opts.manualBase ? { manualBase: true as const } : {}),
    ...(opts.reviewed ? { reviewed: true as const } : {}),
  };
}

export function parseFieldOriginStamps(raw: unknown): FieldOriginStamps {
  if (!raw || typeof raw !== "object") return {};
  const out: FieldOriginStamps = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!k || k.length > 120 || !v || typeof v !== "object") continue;
    const o = v as Record<string, unknown>;
    if (o.source !== "ai" || typeof o.hash !== "string" || !o.hash) continue;
    out[k] = {
      source: "ai",
      hash: o.hash.slice(0, 40),
      at: typeof o.at === "string" ? o.at.slice(0, 40) : "",
      ...(o.manualBase === true ? { manualBase: true as const } : {}),
      ...(o.reviewed === true ? { reviewed: true as const } : {}),
    };
  }
  return out;
}

export function classifyFieldOrigin(currentPlain: string | null | undefined, stamp: FieldOriginStamp | null | undefined): FieldOriginKind {
  if (!normalizeFieldPlain(currentPlain)) return "empty";
  if (!stamp) return "unknown";
  if (stamp.manualBase || stamp.reviewed) return "manual";
  return stamp.hash === fieldTextFingerprint(currentPlain) ? "ai" : "manual";
}

/** Manuāls un «nav zināms» (vecs pasūtījums ar aizpildītu lauku) - papildināšanas režīms. */
export function isProtectedFieldOrigin(kind: FieldOriginKind): boolean {
  return kind === "manual" || kind === "unknown";
}

export const FIELD_ORIGIN_LABEL: Record<FieldOriginKind, string> = {
  empty: "",
  ai: "",
  manual: "manuāli labots - papildināt",
  unknown: "aizpildīts agrāk - papildināt",
};

// ---------------------------------------------------------------------------------------------
// Papildināšanas režīma prompts
// ---------------------------------------------------------------------------------------------

/** Augšējā robeža manuālajam tekstam promptā (garāks lauks klientam nav reāls). */
export const MANUAL_AUGMENT_TEXT_MAX = 12_000;

export const MANUAL_AUGMENT_HEADER = "=== OPERATORA IEVADĪTAIS TEKSTS (LAUKS LABOTS AR ROKU - PAPILDINĀŠANAS REŽĪMS) ===";

/**
 * Instrukcija ģeneratoram (iet kā operatora komanda pirms konteksta). Manuālais teksts ir bāze: visi tā fakti un
 * teikumu saturs paliek; drīkst labot valodu, noformēt pēc lauka standarta un papildināt ar jauniem avotu faktiem.
 */
export function buildManualAugmentInstruction(manualPlain: string): string {
  const text = manualPlain.trim().slice(0, MANUAL_AUGMENT_TEXT_MAX);
  if (!text) return "";
  return [
    MANUAL_AUGMENT_HEADER,
    "Šo lauku operators ir labojis ar roku. Tas ir BĀZES TEKSTS, nevis melnraksts, ko pārrakstīt.",
    "OBLIGĀTI SAGLABĀ: visus tā faktus (skaitļus, km, datumus, gadus, valstis, īpašnieku skaitu, virsbūves tipu, nosaukumus) un katra teikuma nozīmi, arī formulējumus «nav droši zināms», «nav zināms», «viens īpašnieks». Nedzēs teikumus un neaizstāj operatora faktus ar citiem.",
    "DRĪKST: (1) labot latviešu valodu un terminus, nemainot nozīmi; (2) KOREKTI NOFORMĒT pēc šī lauka standarta formāta - virsraksts savā rindā, tad rindkopa; saraksti, ja laukā tie ir standarts; pareizas pieturzīmes un atstarpes; skaitļi ar tūkstošu atstarpi un vienību («4 500 km», «125 000 km»), gadi bez atstarpes («2019»), datumi «DD.MM.GGGG»; tikai īsā defise «-», nekad garā domuzīme (U+2014 / U+2013); (3) papildināt ar JAUNIEM faktiem no šī pasūtījuma avotu datiem, kuru tekstā vēl nav.",
    "Ja avotu dati ir pretrunā ar operatora tekstu - operatora teksts paliek, pretrunu neizšķir pats.",
    "",
    text,
    "=== BEIGAS OPERATORA IEVADĪTAJAM TEKSTAM ===",
  ].join("\n");
}

/** Papildināšanas instrukcija + operatora piezīmes (piezīmes paliek beigās - tās ir konkrētākas). */
export function withManualAugmentNotes(operatorNotes: string | null | undefined, manualPlain: string): string {
  const augment = buildManualAugmentInstruction(manualPlain);
  const notes = (operatorNotes ?? "").trim();
  return [augment, notes].filter(Boolean).join("\n\n");
}

// ---------------------------------------------------------------------------------------------
// Faktu saglabāšanas pārbaude (deterministiska, pēc ģenerēšanas)
// ---------------------------------------------------------------------------------------------

/** Atslēgas frāzes, kuras operators parasti ievada ar roku un kuras AI mēdz «izlabot» (17.12 Golf). */
const KEY_PHRASES: ReadonlyArray<{ label: string; re: RegExp }> = [
  { label: "nav droši zināms", re: /nav\s+droši\s+zināms/iu },
  { label: "nav zināms", re: /(?<!droši\s)nav\s+zināms/iu },
  { label: "viens īpašnieks", re: /\b(?:viens|1)\s+īpašniek\p{L}*|vienam\s+īpašniekam|vien[sa]\s+īpašniek\p{L}*/iu },
  { label: "pirmais īpašnieks", re: /pirm\p{L}*\s+īpašniek\p{L}*/iu },
  { label: "hečbeks", re: /hečbek\p{L}*/iu },
  { label: "universāls", re: /universāl\p{L}*/iu },
  { label: "sedans", re: /sedan\p{L}*/iu },
  { label: "kupeja", re: /kupej\p{L}*/iu },
  { label: "kabriolets", re: /kabriolet\p{L}*/iu },
  { label: "minivens", re: /miniven\p{L}*/iu },
  { label: "noņemts no uzskaites", re: /noņemt\p{L}*\s+no\s+uzskaites/iu },
  { label: "nav reģistrēts", re: /nav\s+reģistrēt\p{L}*/iu },
];

/** Valstu saknes (LV) - operatora ievadīta valsts ir fakts. */
const COUNTRY_STEMS: ReadonlyArray<string> = [
  "Latvij", "Lietuv", "Igaunij", "Somij", "Zviedrij", "Norvēģ", "Dānij", "Vācij", "Nīderland", "Holandē", "Beļģij",
  "Francij", "Itālij", "Spānij", "Austrij", "Šveic", "Polij", "Čehij", "Slovākij", "Ungārij", "Rumānij",
  "Lielbritānij", "Īrij", "Luksemburg", "Portugāl", "Slovēnij", "Horvātij", "Bulgārij", "Grieķij", "ASV", "Kanād",
  "Japān",
];

export type ManualKeyFact = { kind: "number" | "date" | "phrase" | "country"; label: string; key: string };

/** Datumi DD.MM.GGGG / MM.GGGG (arī ar atstarpēm) -> kanoniskā forma. */
function dateKeys(text: string): Array<{ label: string; key: string }> {
  const out: Array<{ label: string; key: string }> = [];
  const re = /(?<!\d)(?:(\d{1,2})\.\s?)?(\d{1,2})\.\s?((?:19|20)\d{2})(?!\d)/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const d = m[1] ? String(Number(m[1])).padStart(2, "0") : "";
    const mo = String(Number(m[2])).padStart(2, "0");
    out.push({ label: m[0].trim(), key: `${d ? `${d}.` : ""}${mo}.${m[3]}` });
  }
  return out;
}

/** Skaitļi (≥ 2 cipari) bez tūkstošu atstarpēm: «4500km», «4 500 km», «4.500 km» -> «4500». */
function numberKeys(textWithoutDates: string): Array<{ label: string; key: string }> {
  const joined = textWithoutDates.replace(/(\d)[\s  .](?=\d{3}(?!\d))/g, "$1");
  const out: Array<{ label: string; key: string }> = [];
  for (const m of joined.matchAll(/\d+(?:[.,]\d+)?/g)) {
    const raw = m[0].replace(",", ".");
    if (raw.replace(/\D/g, "").length < 2) continue;
    out.push({ label: m[0], key: raw });
  }
  return out;
}

const DATE_STRIP_RE = /(?<!\d)(?:\d{1,2}\.\s?)?\d{1,2}\.\s?(?:19|20)\d{2}(?!\d)/g;

/** Manuālā teksta galvenie fakti (unikāli pēc atslēgas). */
export function extractManualKeyFacts(text: string): ManualKeyFact[] {
  const t = (text ?? "").replace(/[  ]/g, " ");
  const out: ManualKeyFact[] = [];
  const seen = new Set<string>();
  const push = (f: ManualKeyFact) => {
    const id = `${f.kind}:${f.key}`;
    if (seen.has(id)) return;
    seen.add(id);
    out.push(f);
  };
  for (const d of dateKeys(t)) push({ kind: "date", ...d });
  for (const n of numberKeys(t.replace(DATE_STRIP_RE, " "))) push({ kind: "number", ...n });
  for (const p of KEY_PHRASES) if (p.re.test(t)) push({ kind: "phrase", label: p.label, key: p.label });
  for (const stem of COUNTRY_STEMS) {
    if (new RegExp(`(?<!\\p{L})${stem}`, "u").test(t)) push({ kind: "country", label: stem, key: stem });
  }
  return out;
}

/** Fakti no manuālā teksta, kuru ģenerētajā tekstā vairs nav (tūkstošu atstarpes un datuma forma neietekmē). */
export function findLostManualFacts(manualPlain: string, generatedPlain: string): ManualKeyFact[] {
  const manual = extractManualKeyFacts(manualPlain);
  if (manual.length === 0) return [];
  const gen = extractManualKeyFacts(generatedPlain);
  const have = new Set(gen.map((f) => `${f.kind}:${f.key}`));
  // Datums ģenerētajā tekstā var būt arī kā skaitlis - pietiek ar gadu + mēnesi.
  const genDates = gen.filter((f) => f.kind === "date").map((f) => f.key);
  return manual.filter((f) => {
    if (have.has(`${f.kind}:${f.key}`)) return false;
    if (f.kind === "date") return !genDates.some((g) => g.endsWith(f.key) || f.key.endsWith(g));
    // Gads «2019» manuālajā tekstā kā skaitlis: der arī, ja ģenerētajā tas ir datuma daļa.
    if (f.kind === "number" && /^(?:19|20)\d{2}$/.test(f.key)) return !genDates.some((g) => g.endsWith(f.key));
    return true;
  });
}

export function formatLostManualFacts(lost: readonly ManualKeyFact[], max = 6): string {
  const labels = lost.slice(0, max).map((f) => `«${f.label}»`);
  return lost.length > max ? `${labels.join(", ")} u.c.` : labels.join(", ");
}

/** Darba kļūdas teksta sākums - FLASH MAX to rāda kā «izlaists», ne kā kļūdu (ķēde neapstājas). */
export const MANUAL_FACTS_KEPT_PREFIX = "Ar roku labots lauks nav mainīts";

export function manualFactsKeptMessage(lost: readonly ManualKeyFact[]): string {
  return `${MANUAL_FACTS_KEPT_PREFIX}: AI versija izmeta ${formatLostManualFacts(lost)}. Papildini ar roku vai FLASH MAX logā ieķeksē «pārrakstīt pilnībā».`;
}

/** Teikumi salīdzināšanai: bez atstarpju, defises un beigu punkta atšķirībām. */
function manualSentences(text: string): string[] {
  return (text ?? "")
    .split(/\n+/)
    .flatMap((l) => l.split(/(?<=[.!?])\s+(?=[\p{Lu}„"«(\d])/u))
    .map((s) => normalizeFieldPlain(s).replace(/[.!?:]+$/u, ""))
    .filter(Boolean);
}

/** Operatora teikumi, kuru ģenerētajā tekstā vairs nav burtiski (25.12: foto analīzē Nila tekstu neīsina). */
export function findLostManualSentences(manualPlain: string, generatedPlain: string): string[] {
  const have = normalizeFieldPlain(generatedPlain);
  return manualSentences(manualPlain).filter((s) => !have.includes(s));
}

/** No ✨ logā ierakstītā nesanāca drošs teksts. */
export const OWN_NOTES_FAILED_MESSAGE = `${MANUAL_FACTS_KEPT_PREFIX}: AI mainīja Tevis ierakstīto saturu vai neatbildēja. Spied ✨ vēlreiz vai ieliec tekstu tieši laukā.`;

/** Slīpējums mainīja saturu vai AI neatbildēja - operatora teksts paliek. */
export function manualPolishKeptMessage(): string {
  return `${MANUAL_FACTS_KEPT_PREFIX}: AI slīpējums nebija drošs, Tavs teksts palika. Mēģini vēlreiz ar ✨.`;
}

export function manualTextKeptMessage(): string {
  return `${MANUAL_FACTS_KEPT_PREFIX}: AI versija īsināja vai mainīja ar roku rakstīto tekstu. Papildini ar roku vai FLASH MAX logā ieķeksē «pārrakstīt pilnībā».`;
}

/**
 * 17.12 (6. kārta): kopsavilkums papildināšanas režīmā pārbauda manuālos faktus PIRMS garuma saīsināšanas
 * (cietie griesti 1 200 drīkst izmest operatora teikumu - tas nav AI «izlabojums»).
 */
export class ManualFactsLostError extends Error {
  constructor(public readonly lost: readonly ManualKeyFact[]) {
    super(manualFactsKeptMessage(lost));
    this.name = "ManualFactsLostError";
  }
}

export function isManualFactsKeptError(error: string | null | undefined): boolean {
  return (error ?? "").startsWith(MANUAL_FACTS_KEPT_PREFIX);
}
