/**
 * 04.12 (Nils, Audi RS6 WUAZZZF21MN901013): car.info «Vehicle history» teksti klientam.
 *
 * - «Model added to EU:s risk database, Read more» ir paziņojums par MODELI (ES bīstamo produktu datubāze),
 *   nevis notikums ar konkrēto auto: laika joslā to nerāda (`carinfoEventIsModelNotice`), avota tabulā - latviski.
 * - Neiztulkotās angļu frāzes («Assumed change of ownership», «To an individual in Netherlands», «Insured, X»,
 *   «Inspected, in Lithuania») - latviski (īpašnieka maiņa iekavās, lai personu vārdu filtrs to neizdzēš); lapas artefakti («Read more», «Show classified», pēdiņas) - prom.
 *
 * Darbojas gan jaunajam parserim (`carinfo-parse`), gan jau saglabātajām rindām (PDF / laika josla).
 */
import { countryLabelToIso2, countryNameLvLocative, iso2ToLvDisplayName } from "@/lib/country-names-lv";
import { translateCarfaxExtraEvent } from "@/lib/carfax-client-text";

/** Latviskais teksts modeļa paziņojumam (avota tabulā; EN/RU/DE - `client-report-lv-terms-i18n`). */
export const CARINFO_MODEL_RISK_NOTICE_LV = "Modelis iekļauts ES bīstamo produktu datubāzē";

const MODEL_NOTICE_RE = /\bmodel\s+added\s+to\s+eu\S*\s+risk\s+database|bīstamo produktu datubāzē/i;

/** car.info «Reģistra ieraksts (car.info: "…")» ietinums ap neatpazītu oriģinālu. */
const WRAPPED_RE = /^Reģistra ieraksts \(car\.info:\s*"?([\s\S]*?)"?\s*\)?\s*$/i;

/** Lapas pogas / saites, kas nav notikuma daļa. */
const PAGE_ARTIFACT_RE = /(?:^|,\s*)(?:read more|show classified|show more|log in)\s*(?=,|$)/gi;

/** Modeļa līmeņa paziņojums (nav notikums ar konkrēto auto). */
export function carinfoEventIsModelNotice(text: string): boolean {
  return MODEL_NOTICE_RE.test(text ?? "");
}

function stripArtifacts(raw: string): string {
  return raw
    .replace(PAGE_ARTIFACT_RE, "")
    .replace(/["“”]/g, "")
    .replace(/\s*,\s*,/g, ",")
    .replace(/^[\s,;:()]+|[\s,;:()]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** «Netherlands» → «Nīderlandē»; pašvaldība («Gävle municipality») → «Gävle». */
function placeLv(raw: string): string {
  const place = raw.replace(/\s+(?:municipality|kommun)$/i, "").trim();
  const iso = countryLabelToIso2(place);
  if (iso) return countryNameLvLocative(iso2ToLvDisplayName(iso)) || iso2ToLvDisplayName(iso);
  return place;
}

/**
 * 04.12 (Nils): angļu skaitļu formāts klientam nav - «76,750 EUR / 181,820 km» -> «76 750 € / 181 820 km»,
 * «99,000 SEK / 300,000 - 349,990 km» -> «99 000 SEK / 300 000 - 349 990 km». Tikai ar naudas / km kontekstu.
 */
export function formatCarinfoNumbers(text: string): string {
  if (!/(?:EUR|SEK|DKK|NOK|€|\bkm\b)/i.test(text)) return text;
  return text
    .replace(/\b(\d{1,3}(?:,\d{3})+)(?![\d,])/g, (_, n: string) => n.replace(/,/g, " "))
    .replace(/(\d) EUR\b/g, "$1 €");
}

/** Īsa oriģināla piezīme iekavās (≤ 60 zīmes); garāku nerāda. */
const ORIGINAL_NOTE_MAX = 60;

/** Zināmās car.info angļu frāzes (bez ietinuma) → latviski; "" = nav zināma. */
function knownPhraseLv(raw: string): string {
  const t = raw.trim();
  if (!t) return "";
  if (MODEL_NOTICE_RE.test(t)) return CARINFO_MODEL_RISK_NOTICE_LV;
  if (/^assumed change of owner(?:ship)?$/i.test(t)) return "Iespējama īpašnieka maiņa";
  const insp = /^inspected(?:,\s*in\s+([^,]+))?(?:,\s*(.+))?$/i.exec(t);
  if (insp) {
    const where = insp[1] ? countryLabelToIso2(insp[1]) : null;
    const tail = (insp[2] ?? "").trim();
    return ["Tehniskā apskate", where ? iso2ToLvDisplayName(where) : (insp[1] ?? "").trim(), tail].filter(Boolean).join(", ");
  }
  const ins = /^(insured|insurance ended)\s*,\s*(.+)$/i.exec(t);
  if (ins) return `${/ended/i.test(ins[1]!) ? "Apdrošināšana beigusies" : "Apdrošināšana sākta"}: ${ins[2]!.trim()}`;
  // Lietošanas veids, remonts, apskates defekti, importa / noņemšanas notikumi (tā pati vārdnīca kā CARFAX).
  const extra = translateCarfaxExtraEvent(t);
  if (extra) return extra.lv;
  const ad = /^(private|dealer|company|reseller)\s+(?:advertisement|ad|listing)$/i.exec(t);
  if (ad) return /^private/i.test(ad[1]!) ? "Privāts sludinājums" : "Tirgotāja sludinājums";
  return "";
}

/** «To an individual in Netherlands» → «privātpersonai Nīderlandē». */
function ownerTargetLv(raw: string): string {
  const m = /^to\s+(?:an?\s+)?(individual|private person|company|dealer)\s+in\s+(.+)$/i.exec(raw.trim());
  if (!m) return "";
  const who = /individual|private/i.test(m[1]!) ? "privātpersonai" : /dealer/i.test(m[1]!) ? "tirgotājam" : "uzņēmumam";
  const where = placeLv(m[2]!);
  const iso = countryLabelToIso2(m[2]!.trim());
  return iso ? `${who} ${where}` : `${who}, ${where}`;
}

/**
 * Notīra un iztulko vienu car.info reģistra notikuma tekstu. Nezināmu oriģinālu atstāj ietinumā
 * «Reģistra ieraksts (car.info: "…")», bet bez lapas artefaktiem.
 */
export function cleanCarinfoEventText(text: string): string {
  const raw = (text ?? "").trim();
  if (!raw) return raw;
  const owner = /^Īpašnieka maiņa:\s*(.+)$/i.exec(raw);
  if (owner) {
    const target = ownerTargetLv(owner[1]!);
    return target ? `Īpašnieka maiņa (${target})` : formatCarinfoNumbers(raw);
  }
  const wrapped = WRAPPED_RE.exec(raw);
  const inner = stripArtifacts(wrapped ? wrapped[1]! : raw);
  const known = knownPhraseLv(inner);
  if (known) return formatCarinfoNumbers(known);
  if (!wrapped) return formatCarinfoNumbers(raw);
  // 04.12: nezināma frāze - vispārīgs virsraksts, oriģināls iekavās tikai ja īss; avota nosaukuma klientam nav.
  if (!inner) return "Ieraksts reģistrā";
  return inner.length <= ORIGINAL_NOTE_MAX ? `Ieraksts reģistrā (${formatCarinfoNumbers(inner)})` : "Ieraksts reģistrā";
}

/** Vai teksts ir neatpazīts car.info ietinums - laika joslā virsraksts «Reģistra ieraksts», oriģināls zem tā. */
export function splitCarinfoWrappedEvent(text: string): { title: string; body: string } | null {
  const m = WRAPPED_RE.exec((text ?? "").trim());
  if (!m) return null;
  const body = stripArtifacts(m[1]!);
  return { title: "Ieraksts reģistrā", body: body.length <= ORIGINAL_NOTE_MAX ? `(${formatCarinfoNumbers(body)})` : "" };
}
