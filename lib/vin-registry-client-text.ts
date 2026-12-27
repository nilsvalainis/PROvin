import { translateLeakedSourceTerms } from "@/lib/report-language-fixes";

/**
 * Publisko reģistru (tjekbil / mnt / lkf / car.info) faktu teksts klientam:
 * īsas latviešu rindas, bez ikonām, RED FLAG birkām un avota kājenes.
 */

const JUNK_LINE =
  /last updated|next update|transportstyrelsen|log in|become a professional|responsible publisher|car\.info logo|give feedback|search model|cookie|privacy policy|user agreement|^number of owners\b|^in traffic\b|inspections was last updated/i;

/** Norāde operatoram («skat. RAW», «sk. admin», «pārbaudi RAW tekstu»), ne klientam. */
const INTERNAL_REF = String.raw`(?:(?:skat|sk)\.|skatīt|skati|see|pārbaud(?:i|īt))\s+(?:\p{L}+\s+)?(?:RAW|JSON|admin(?:a|u|ā|am|panel\p{L}*|paneļ\p{L}*)?)(?!\p{L})(?:\s+(?:lauk|tekst|dat|panel|sadaļ)\p{L}*)?`;
const INTERNAL_REF_PAREN_RE = new RegExp(String.raw`\s*[(\[]\s*${INTERNAL_REF}\s*[)\]]`, "giu");
const INTERNAL_REF_TAIL_RE = new RegExp(String.raw`\s*(?:[-,;:]\s*|(?<=[.!?])\s*|^)${INTERNAL_REF}`, "giu");

/**
 * Iekšējo norādi klienta tekstā noņem; pārējais teikums paliek. Lieto PDF izvadē (arī jau saglabātajiem
 * pasūtījumiem). Glabāto lauku nemaina - citādi «Pārskenēt» to uzskatītu par operatora labotu.
 */
export function stripInternalOperatorRefs(text: string): string {
  if (!/RAW|JSON|admin/i.test(text)) return text;
  return text.replace(INTERNAL_REF_PAREN_RE, "").replace(INTERNAL_REF_TAIL_RE, "");
}

/** Sargs gatavajam klienta PDF: iekšēja norāde vai izstrādes teksts, kam klientam nav nozīmes. */
export const CLIENT_INTERNAL_NOTE_RE = new RegExp(
  String.raw`(?<!\p{L})(?:${INTERNAL_REF}|RAW\s+(?:lauk|tekst|dat|žurnāl)\p{L}*|(?:TODO|FIXME|DEBUG)(?!\p{L}))|\((?:RAW|JSON|debug)\)`,
  "iu",
);

export function formatRegistryDateLv(raw: string): string {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (iso) return `${iso[3]}.${iso[2]}.${iso[1]}`;
  return raw.trim();
}

export function sanitizeVinRegistryClientText(raw: string): string {
  const lines: string[] = [];
  const seen = new Set<string>();
  for (const part of raw.split(/\n+/)) {
    const line = sanitizeVinRegistryClientLine(part);
    if (!line) continue;
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(line);
  }
  return lines.join("\n");
}

export function sanitizeVinRegistryClientLine(raw: string): string {
  let s = raw.replace(/\u00a0/g, " ").trim();
  if (!s) return "";
  if (/^ielasīts:/i.test(s)) return "";
  if (JUNK_LINE.test(s)) return "";
  s = s.replace(/^[⚠⚠️]\s*/u, "");
  s = s.replace(/\bRED FLAG:\s*/gi, "");
  s = s.replace(/^[·•*]\s+/u, "");
  s = s.replace(/\s*[—–]\s*/g, " - ");
  s = s.replace(/\s*→\s*/g, ", pēc tam ");
  s = s.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_m, y: string, mo: string, d: string) => `${d}.${mo}.${y}`);
  s = translateLeakedSourceTerms(s, "lv");
  s = s.replace(/\s{2,}/g, " ").trim();
  if (!s || /^[-:.,;]+$/.test(s)) return "";
  if (/^(īpašnieka maiņa:?|,)\s*$/i.test(s)) return "";
  return s;
}

/**
 * Personas / uzņēmuma vārdi pēc īpašnieka lomas („Pirmais īpašnieks: Jānis Bērziņš”,
 * car.info „04.09.2023 īpašnieka maiņa: Anna Svensson”) klienta PDF nenonāk - paliek tikai loma.
 */
const REGISTRY_OWNER_NAME_RE =
  /((?:^|[\s(,;])(?:(?:pirmais|otrais|trešais|ceturtais|piektais|sestais|cits|iepriekšējais|pašreizējais|esošais)\s+)?(?:īpašnieks|operators(?:\s*\(lietotājs\))?|lietotājs|turētājs)|īpašnieka\s+maiņa)\s*:\s*[^\n]*/giu;

export function stripRegistryPersonNames(raw: string): string {
  if (!raw) return "";
  return raw
    .split("\n")
    .map((line) => line.replace(REGISTRY_OWNER_NAME_RE, "$1").replace(/[ \t]+$/g, ""))
    .join("\n");
}
