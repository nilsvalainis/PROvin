/**
 * Odometra anomālijas teksta (lib/odometer-isolated-low.ts, lib/odometer-isolated-entry-typo.ts) tulkojumi EN / RU / DE.
 *
 * Teikumus raksta kods, tāpēc arī tulko kods: pirms AI tulkošanas teikumu aizstāj ar zīmi [[PV1]], pēc tam ieliek
 * gatavo tulkojumu. Tā «ievades kļūda» nevar kļūt par galveno versiju un skaitļi / datumi nevar mainīties.
 * Mainot latvisko teikumu, jāmaina arī šeit - tests pārbauda, ka neviens koda teikums nepaliek bez tulkojuma.
 *
 * Tīrs fails.
 */

export type OdometerTextLang = "en" | "ru" | "de";

const N = "(\\d[\\d ]*)";
const D = "(\\S+)";

type Shown = Record<string, string>;
const SHOWN_POSSIBLE: Record<OdometerTextLang, Shown> = {
  en: { "sludinājumā norādīto": "stated in the listing", rādīto: "shown on the odometer" },
  ru: { "sludinājumā norādīto": "указано в объявлении", rādīto: "показывает одометр" },
  de: { "sludinājumā norādīto": "im Inserat angegeben", rādīto: "am Tacho angezeigt" },
};
const S = "(sludinājumā norādīto|rādīto)";

type Rule = { re: RegExp; to: Record<OdometerTextLang, (g: string[]) => string> };
const rule = (src: string, to: Rule["to"]): Rule => ({ re: new RegExp(`(?<![\\p{L}\\p{N}.])${src}`, "gu"), to });

const RULES: readonly Rule[] = [
  rule(`${D} fiksēti ${N} km, bet ${D} tikai ${N} km - par ${N} km mazāk\\.`, {
    en: (g) => `${g[0]}: ${g[1]} km recorded, but on ${g[2]} only ${g[3]} km - ${g[4]} km less.`,
    ru: (g) => `${g[0]} зафиксировано ${g[1]} км, а ${g[2]} только ${g[3]} км - на ${g[4]} км меньше.`,
    de: (g) => `${g[0]}: ${g[1]} km erfasst, am ${g[2]} jedoch nur ${g[3]} km - ${g[4]} km weniger.`,
  }),
  rule(`Tā ir odometra manipulācija: turpmākie rādījumi pieaug no zemākā līmeņa, tātad nobraukums samazināts pirms (reģistrācijas Latvijā|\\d{2}\\.\\d{4})\\.`, {
    en: (g) => `This is odometer tampering: later readings increase from the lower level, so the mileage was reduced before ${/^\d/.test(g[0]!) ? g[0] : "registration in Latvia"}.`,
    ru: (g) => `Это манипуляция с одометром: последующие показания растут от более низкого уровня, значит, пробег уменьшен до ${/^\d/.test(g[0]!) ? g[0] : "регистрации в Латвии"}.`,
    de: (g) => `Es handelt sich um eine Tachomanipulation: Die späteren Werte steigen vom niedrigeren Stand aus, der Kilometerstand wurde also vor ${/^\d/.test(g[0]!) ? g[0] : "der Zulassung in Lettland"} reduziert.`,
  }),
  rule(`Faktiskais nobraukums ir lielāks par ${S}\\.`, {
    en: (g) => `The actual mileage is higher than ${SHOWN_POSSIBLE.en[g[0]!]}.`,
    ru: (g) => `Фактический пробег больше, чем ${SHOWN_POSSIBLE.ru[g[0]!]}.`,
    de: (g) => `Die tatsächliche Laufleistung ist höher als ${SHOWN_POSSIBLE.de[g[0]!]}.`,
  }),
  rule(`Tā var būt odometra korekcija pirms (\\S+), un faktiskais nobraukums var būt lielāks par ${S}\\.`, {
    en: (g) => `This may be an odometer rollback before ${g[0]}, and the actual mileage may be higher than ${SHOWN_POSSIBLE.en[g[1]!]}.`,
    ru: (g) => `Возможно, пробег был скручен до ${g[0]}, и фактический пробег может быть больше, чем ${SHOWN_POSSIBLE.ru[g[1]!]}.`,
    de: (g) => `Möglicherweise wurde der Tacho vor ${g[0]} zurückgedreht, und die tatsächliche Laufleistung kann höher sein als ${SHOWN_POSSIBLE.de[g[1]!]}.`,
  }),
  rule(`Iespējama odometra korekcija( vai datu neatbilstība starp valstu reģistriem)?(: turpmākie rādījumi pieaug no zemākā līmeņa)?, tāpēc faktiskais nobraukums var būt lielāks par ${S}\\.`, {
    en: (g) => `Possible odometer rollback${g[0] ? " or a data discrepancy between national registers" : ""}${g[1] ? ": later readings increase from the lower level" : ""}, so the actual mileage may be higher than ${SHOWN_POSSIBLE.en[g[2]!]}.`,
    ru: (g) => `Возможно, пробег скручен${g[0] ? " или данные реестров разных стран не совпадают" : ""}${g[1] ? ": последующие показания растут от более низкого уровня" : ""}, поэтому фактический пробег может быть больше, чем ${SHOWN_POSSIBLE.ru[g[2]!]}.`,
    de: (g) => `Möglicherweise wurde der Tacho zurückgedreht${g[0] ? " oder die Daten der Länderregister stimmen nicht überein" : ""}${g[1] ? ": Die späteren Werte steigen vom niedrigeren Stand aus" : ""}, daher kann die tatsächliche Laufleistung höher sein als ${SHOWN_POSSIBLE.de[g[2]!]}.`,
  }),
  rule(`Lai rādījums būtu īsts, no (\\d{2}\\.\\d{4}) līdz (\\d{2}\\.\\d{4}) būtu jānobrauc ap ${N} km(?: - ap ${N} km gadā)?\\.`, {
    en: (g) => `For this reading to be genuine, the car would have had to cover about ${g[2]} km from ${g[0]} to ${g[1]}${g[3] ? ` - about ${g[3]} km per year` : ""}.`,
    ru: (g) => `Чтобы это показание было верным, с ${g[0]} по ${g[1]} нужно было бы проехать около ${g[2]} км${g[3] ? ` - около ${g[3]} км в год` : ""}.`,
    de: (g) => `Damit dieser Wert stimmt, hätte das Fahrzeug von ${g[0]} bis ${g[1]} rund ${g[2]} km fahren müssen${g[3] ? ` - rund ${g[3]} km pro Jahr` : ""}.`,
  }),
  rule(`Ja, ievadot rādījumu, (izlaists viens cipars|viens cipars ierakstīts nepareizā vietā) \\(piemēram, ${N} km\\), (secība ir vienmērīga - ap|rādījums iekļaujas secībā - vidēji ap) ${N} km gadā\\.`, {
    en: (g) => `If one digit was ${g[0]!.startsWith("izlaists") ? "omitted" : "entered in the wrong place"} when the reading was entered (for example, ${g[1]} km), ${g[2]!.startsWith("secība") ? "the sequence is even - about" : "the reading fits the sequence - on average about"} ${g[3]} km per year.`,
    ru: (g) => `Если при вводе показания одна цифра была ${g[0]!.startsWith("izlaists") ? "пропущена" : "записана не на своём месте"} (например, ${g[1]} км), ${g[2]!.startsWith("secība") ? "последовательность равномерная - около" : "показание вписывается в последовательность - в среднем около"} ${g[3]} км в год.`,
    de: (g) => `Falls bei der Eingabe eine Ziffer ${g[0]!.startsWith("izlaists") ? "ausgelassen" : "an falscher Stelle eingetragen"} wurde (zum Beispiel ${g[1]} km), ${g[2]!.startsWith("secība") ? "ist der Verlauf gleichmäßig - rund" : "passt der Wert in den Verlauf - im Schnitt rund"} ${g[3]} km pro Jahr.`,
  }),
  rule(`Diagnostikā ieteicams salīdzināt nobraukumu vairākos vadības blokos\\.`, {
    en: () => "During diagnostics, we recommend comparing the mileage stored in several control units.",
    ru: () => "При диагностике рекомендуется сравнить пробег в нескольких блоках управления.",
    de: () => "Bei der Diagnose empfiehlt es sich, den Kilometerstand in mehreren Steuergeräten zu vergleichen.",
  }),
];

export const ODOMETER_TOKEN_PROMPT_RULE =
  "- Tokens like [[PV1]] stand for finished sentences. Copy every token unchanged, exactly once, in the same position. Never translate, explain or remove them.";

export type MaskedOdometerText = { text: string; sentences: string[] };

/** Koda odometra teikumi -> [[PVn]]; `sentences[n-1]` ir gatavais tulkojums. */
export function maskOdometerSentences(text: string, lang: OdometerTextLang): MaskedOdometerText {
  const sentences: string[] = [];
  // Lietotāja tekstā jau ir šāda zīme - nemaskē, lai nesajauktu.
  if (!text || text.includes("[[PV")) return { text, sentences };
  let out = text;
  for (const r of RULES) {
    out = out.replace(r.re, (...args: unknown[]) => {
      const groups = args.slice(1, args.findIndex((a, i) => i > 0 && typeof a === "number")) as string[];
      sentences.push(r.to[lang](groups));
      return `[[PV${sentences.length}]]`;
    });
  }
  return { text: out, sentences };
}

/** Zīmes atpakaļ uz teikumiem; `null`, ja kāda zīme pazudusi vai dublēta. */
export function unmaskOdometerSentences(text: string, sentences: readonly string[]): string | null {
  let out = text;
  for (let i = 0; i < sentences.length; i++) {
    const token = `[[PV${i + 1}]]`;
    if (out.split(token).length !== 2) return null;
    out = out.replace(token, () => sentences[i]!);
  }
  return out.includes("[[PV") && sentences.length > 0 ? null : out;
}
