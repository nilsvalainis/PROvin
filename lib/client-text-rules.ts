/**
 * Klienta tekstu noteikumi (messages/*, e-pastu un WhatsApp šabloni). Pārbauda CI: lib/client-text-rules.test.ts.
 * Šeit tikai tīras pārbaudes; apzinātie izņēmumi ar pamatojumu ir testā.
 */
export type ClientTextRule = "dash" | "expert" | "slang" | "verdict";

const EXPERT = /ekspert|expert|эксперт/i;
const SLANG = /(?<!\p{L})čom(?:i|s|a|am|u|iem|us|os)(?!\p{L})/iu;

/** Slēdziens «pirkt / nepirkt». Pogas «Pirkt atskaites» un «pirms pirkšanas» nav slēdziens par auto. */
const VERDICT: readonly RegExp[] = [
  /(?<!\p{L})nep(?:irkt|ērc|ērciet|ērkam)(?!\p{L})/iu,
  /(?<!\p{L})(?:iesak(?:ām|u)|vērts|der|drīkst|var droši|droši var)\s+(?:šo\s+(?:auto|automašīnu)\s+)?(?:pirkt|iegādāties\s+šo\s+auto)(?!\p{L})/iu,
  /\b(?:do not|don't|should not|shouldn't|never)\s+buy\b/i,
  /\b(?:worth buying|recommend(?:ed)?\s+(?:to\s+)?buy(?:ing)?|safe to buy|buy or not)\b/i,
  /\b(?:nicht\s+kaufen|kaufen\s+oder\s+nicht|kaufempfehlung|empfehlen(?:\s+\S+){0,4}\s+(?:zu\s+kaufen|zum\s+kauf))\b/i,
  /(?<!\p{L})не\s+(?:стоит\s+)?покупа(?:йте|й|ть)(?!\p{L})/iu,
  /(?<!\p{L})(?:стоит|рекомендуем|советуем|можно смело)\s+(?:покупать|купить)(?!\p{L})/iu,
];

export function clientTextViolations(text: string): ClientTextRule[] {
  const out: ClientTextRule[] = [];
  if (/[\u2013\u2014]/.test(text)) out.push("dash");
  if (EXPERT.test(text)) out.push("expert");
  if (SLANG.test(text)) out.push("slang");
  if (VERDICT.some((re) => re.test(text))) out.push("verdict");
  return out;
}

/** Visi skaitļi tekstā salīdzināšanai starp valodām (bez VIN, saitēm un mainīgajiem): tūkstošu atdalītājs un decimālzīme nav svarīga. */
export function textNumbers(text: string): string[] {
  return (
    text
      .replace(/\{\{[^}]*\}\}|\{[^}]*\}|https?:\/\/\S+|\b[A-Z0-9]{17}\b/g, " ")
      .replace(/(?<=\d)[ \u00a0\u202f.,](?=\d{3}(?!\d))/g, "")
      .match(/\d+/g) ?? []
  ).sort();
}

/** JSON lapas ar pilnu ceļu: `faq.Faq.items[0].a` -> teksts. */
export function flattenTexts(value: unknown, path = ""): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (v: unknown, p: string) => {
    if (typeof v === "string") out.set(p, v);
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${p}[${i}]`));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, p ? `${p}.${k}` : k);
  };
  walk(value, path);
  return out;
}
