/**
 * Ar roku aizpildīta lauka slīpēšana (Nils 27.12.2026): viss, ko operators ierakstījis pirms FLASH MAX, pēc tam ir
 * jābūt pārskatītam un sakārtotam - arī tad, ja avota datu vai bilžu nav. Faktus pazaudēt vai pielikt klāt nedrīkst.
 *
 * Tīrs fails: prompts un pārbaude pēc AI (bez servera importiem).
 */
import { findLostManualFacts, normalizeFieldPlain } from "@/lib/ai-field-origin";

export const MANUAL_POLISH_SYSTEM = [
  "Tu slīpē auto pārbaudes atskaites tekstu latviešu valodā. Tekstu uzrakstīja cilvēks, kurš pats redzēja auto datus un bildes.",
  "UZDEVUMS: izlabo pareizrakstību, gramatiku un pieturzīmes, sakārto teikumus loģiskā secībā un padari tekstu skaidru un lietišķu.",
  "OBLIGĀTI: saglabā VISUS faktus - katru defektu, vietu, detaļu, skaitli, datumu, noliegumu un piesardzības vārdu («iespējams», «nav redzams»). Neko neizlaid un nesaīsini.",
  "AIZLIEGTS: pielikt jaunus faktus, vērtējumus vai ieteikumus; mainīt nozīmi; rakstīt virsrakstu vai ievadu; pieminēt, ka teksts ir labots.",
  "Lieto tikai īso defisi «-». Ja teksts jau ir labs, atdod to gandrīz nemainītu. Atbildē tikai gatavais teksts.",
].join("\n");

/** Labošanas uzdevums, ja papildinātajā versijā pazuda operatora fakti: abas versijas -> viena pilna. */
export const MANUAL_REPAIR_SYSTEM = [
  "Tu apvieno divas viena auto atskaites lauka versijas latviešu valodā vienā tekstā.",
  "BĀZE ir cilvēka teksts: visi tās fakti (defekti, vietas, skaitļi, datumi, valstis, noliegumi, «nav zināms») obligāti paliek.",
  "PAPILDINĀTĀ VERSIJA ir sakārtota, bet tajā daļa bāzes faktu pazuda. Ņem tās jaunos faktus un noformējumu un ieliec atpakaļ pazudušo.",
  "Ja versijas ir pretrunā, paliek bāze. Neko trešo klāt neliec. Tikai īsā defise «-». Atbildē tikai gatavais teksts.",
].join("\n");

/** ✨ logā ierakstītais teksts vai norādes šim laukam (Nils 27.12: komentārs jāģenerē uz tā pamata, arī ja lauks tukšs). */
export const OWN_NOTES_SYSTEM = [
  "Tu raksti auto pārbaudes atskaites lauku latviešu valodā no cilvēka ierakstītā. Cilvēks pats redzēja auto datus un bildes.",
  "OPERATORA IERAKSTĪTAIS ir vai nu gatavs teksts (sakārto un noslīpē), vai norādes (izpildi tās: ko rakstīt, ko mainīt, ko izņemt). Ja ir arī LAUKA TEKSTS, iznākums ir viens kopīgs teksts.",
  "OBLIGĀTI: visi ierakstītie fakti paliek - defekti, vietas, skaitļi, datumi, noliegumi, pieņēmumi un atrunas («iespējams», «tas ir pieņēmums»). Neīsini, ja to neprasa.",
  "AIZLIEGTS: pielikt faktus, kuru cilvēka tekstā nav; rakstīt virsrakstu vai ievadu; pieminēt norādes vai to, ka teksts ir labots.",
  "Lietišķs, skaidrs stils, pareiza gramatika, tikai īsā defise «-». Atbildē tikai gatavais teksts.",
].join("\n");

const FENCE = "=====";

export function ownNotesPrompt(label: string, manual: string, notes: string): string {
  return [`Lauks: ${label}`, ...(manual.trim() ? [`${FENCE} LAUKA TEKSTS`, manual.trim()] : []), `${FENCE} OPERATORA IERAKSTĪTAIS`, notes.trim(), FENCE].join("\n");
}

export function manualPolishPrompt(label: string, text: string, notes?: string | null): string {
  const n = (notes ?? "").trim();
  return [`Lauks: ${label}`, n ? `Operatora norāde (ievēro, ja attiecas uz šo lauku): ${n}` : "", FENCE, text.trim(), FENCE].filter(Boolean).join("\n");
}

export function manualRepairPrompt(label: string, base: string, augmented: string, lost: readonly string[]): string {
  return [
    `Lauks: ${label}`,
    lost.length ? `Pazuda: ${lost.join("; ")}` : "",
    `${FENCE} BĀZE`,
    base.trim(),
    `${FENCE} PAPILDINĀTĀ VERSIJA`,
    augmented.trim(),
    FENCE,
  ]
    .filter(Boolean)
    .join("\n");
}

const STOP = new Set(["tika", "tikai", "kuras", "kuru", "šobrīd", "pašlaik", "attiecīgi", "savukārt", "tomēr", "turklāt", "tādējādi"]);

/** Satura vārdu saknes (4 burti): locījums un galotne nemaina, izmests fakts maina. */
function stems(text: string): Set<string> {
  const out = new Set<string>();
  for (const w of normalizeFieldPlain(text).toLowerCase().match(/\p{L}{5,}/gu) ?? []) if (!STOP.has(w)) out.add(w.slice(0, 4));
  return out;
}

const NEGATION_RE = /(?<!\p{L})(?:nav|nebij\p{L}*|netik\p{L}*|bez|neviens|neviena|neveik\p{L}*|nekonstat\p{L}*|nefiks\p{L}*|neredz\p{L}*)(?!\p{L})/giu;
const negations = (t: string) => (t.match(NEGATION_RE) ?? []).length;

/** Zem šī skaita satura vārdu īsumā attiecība neko nepasaka (viens vārds = 25 %). */
const MIN_STEMS = 6;

/** Cik liela daļa operatora satura vārdu ir arī jaunajā tekstā (1 = visi). */
export function manualContentKept(manualPlain: string, generatedPlain: string): number {
  const base = stems(manualPlain);
  if (base.size < MIN_STEMS) return 1;
  const have = stems(generatedPlain);
  return [...base].filter((s) => have.has(s)).length / base.size;
}

/** Ko papildinātā versija ir pazaudējusi (tukšs = nekas). */
export function lostManualContent(manualPlain: string, augmentedPlain: string): string[] {
  const facts = findLostManualFacts(manualPlain, augmentedPlain).map((f) => `«${f.label}»`);
  if (facts.length) return facts;
  return manualContentKept(manualPlain, augmentedPlain) < 0.5 ? ["daļa operatora teksta satura"] : [];
}

/** Norāde drīkst likt kaut ko izņemt vai saīsināt - tad lauka agrākais teksts nav jāsaglabā viss. */
const REMOVE_RE = /(?<!\p{L})(?:izņem|dzēs|izdzēs|noņem|svītro|saīsin|īsāk|tikai\s+par|aizstāj|nomain)\p{L}*/iu;

/** Vai no operatora ierakstītā uzrakstītais teksts satur visu viņa rakstīto un neko izdomātu. */
export function isFaithfulToNotes(manualPlain: string, notesPlain: string, out: string): boolean {
  if (!out.trim()) return false;
  if (findLostManualFacts(out, `${manualPlain}\n${notesPlain}`).some((f) => f.kind !== "phrase")) return false;
  if (REMOVE_RE.test(notesPlain)) return true;
  if (findLostManualFacts(notesPlain, out).length || manualContentKept(notesPlain, out) < 0.5) return false;
  return !manualPlain.trim() || lostManualContent(manualPlain, out).length === 0;
}

/** Vai slīpētais teksts ir tas pats saturs: nekas nav pazudis un nav pielikts klāt. */
export function isFaithfulPolish(manualPlain: string, polishedPlain: string): boolean {
  if (!polishedPlain.trim() || lostManualContent(manualPlain, polishedPlain).length) return false;
  // Skaitļi, datumi, valstis, kuru operatora tekstā nebija = izdomāts fakts.
  if (findLostManualFacts(polishedPlain, manualPlain).some((f) => f.kind !== "phrase")) return false;
  const [a, b] = [normalizeFieldPlain(manualPlain).length, normalizeFieldPlain(polishedPlain).length];
  if (a >= 60 && (b < a * 0.7 || b > a * 1.6)) return false;
  // Noliegums, kas pazudis, apgriež nozīmi («rūsas nav» -> «rūsa»).
  if (negations(manualPlain) > 0 && negations(polishedPlain) === 0) return false;
  return manualContentKept(manualPlain, polishedPlain) >= 0.7;
}

