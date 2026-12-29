/**
 * Kopsavilkuma brīdinājumi KODĀ (Nils 27.12.2026, Multivan): beigusies tehniskā apskate, kamēr auto stāv tirdzniecībā,
 * būtisks cenas kritums, rūsas pazīmes fotogrāfijās un (29.12) dīkstāves (servisā / pirms pārdošanas, > 3 nedēļas).
 * Uzvedne cenu kopsavilkumā aizliedz un garums bija 1 000 zīmes, tāpēc AI tos izlaida; tagad rindkopu ieliek kods.
 * Tikai privātpircējam.
 *
 * Tīrs fails (klients + serveris).
 */
import { parseDotOrIsoDateToMs } from "@/lib/clean-date-str";
import { listingHistoryFacts } from "@/lib/listing-history-facts";
import type { TirgusPriceHistoryRow } from "@/lib/adify-listing-history";
import { splitIntoSentences } from "@/lib/lv-sentences";
import { standstillSentenceLv, textMentionsStandstill, type Standstill } from "@/lib/service-standstill";

export type SummaryAlert = {
  id: "inspection" | "price" | "rust" | "standstill";
  sentence: string;
  keyRe: RegExp;
  /** Ja dots - «jau pateikts» nosaka šī funkcija (dīkstāvei abi datumi), nevis `keyRe`. */
  present?: (text: string) => boolean;
};

/** Kopsavilkumā ne vairāk kā tik dīkstāves (pārējās - nobraukuma laukā). */
export const SUMMARY_STANDSTILL_MAX = 2;

/** Zem šī sliekšņa cenas kritums ir parasta tirgošanās. */
export const PRICE_DROP_ALERT_PCT = 10;

const MONTHS_GEN = ["janvāra", "februāra", "marta", "aprīļa", "maija", "jūnija", "jūlija", "augusta", "septembra", "oktobra", "novembra", "decembra"];
const MONTHS_LOC = ["janvārī", "februārī", "martā", "aprīlī", "maijā", "jūnijā", "jūlijā", "augustā", "septembrī", "oktobrī", "novembrī", "decembrī"];

function ym(ms: number, months: readonly string[]): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}. gada ${months[d.getUTCMonth()]}`;
}
function eur(n: number): string {
  return `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} €`;
}

const RUST_RE = /(?<!\p{L})(?:rūs(?:a|as|u|ā|ēj\p{L}*)|korozij\p{L}*)(?!\p{L})/iu;
const RUST_NEGATED_RE = /(?<!\p{L})(?:nav|nevar|neredz\p{L}*|nekonstat\p{L}*|nefiks\p{L}*|bez|risk\p{L}*|iespējam\p{L}*|jāpārbaud\p{L}*)(?!\p{L})/iu;

export function photoTextShowsRust(photoPlain: string): boolean {
  return splitIntoSentences(photoPlain ?? "").some((s) => RUST_RE.test(s) && !RUST_NEGATED_RE.test(s));
}

export function buildSummaryAlerts(input: {
  registrationStatus?: string | null;
  nextInspectionDate?: string | null;
  lastInspectionDate?: string | null;
  priceHistory?: readonly TirgusPriceHistoryRow[] | null;
  photoPlain?: string | null;
  /** 29.12: situācijas kartes dīkstāves (`collectStandstills`) - tās pašas, ko prasa nobraukuma laukā. */
  standstills?: readonly Standstill[] | null;
  now?: Date;
}): SummaryAlert[] {
  const out: SummaryAlert[] = [];
  const now = (input.now ?? new Date()).getTime();
  const listing = listingHistoryFacts({ priceHistory: input.priceHistory });
  const status = input.registrationStatus ?? "";
  const allowed = /atļauts\s+piedalīties[^.]*?līdz\s+(\d{1,2}\.\d{1,2}\.\d{4})/iu.exec(status)?.[1] ?? "";
  const until = Math.max(parseDotOrIsoDateToMs(input.nextInspectionDate ?? "") || 0, parseDotOrIsoDateToMs(allowed) || 0);
  const last = parseDotOrIsoDateToMs(input.lastInspectionDate ?? "") || 0;
  if (until > 0 && until < now && last < until) {
    const lastTxt = last > 0 ? `Pēdējā zināmā tehniskā apskate veikta ${ym(last, MONTHS_LOC)}, un tās termiņš` : "Tehniskās apskates termiņš";
    const sale = listing && listing.start.t < now ? `; auto kopš ${ym(listing.start.t, MONTHS_GEN)} ir tirdzniecībā un, iespējams, maz lietots` : "";
    out.push({
      id: "inspection",
      sentence: `${lastTxt} beidzies ${ym(until, MONTHS_LOC)}, bet jaunas apskates datos nav${sale}.`,
      keyRe: /(?:apskat\p{L}*)[^.]*(?:beidz|beigu|nav\s+(?:iziet|veikt|iegūt|derīg)|jaunas)|derīgas\s+(?:tehniskās\s+)?apskates/iu,
    });
  }
  const from = listing?.start.price;
  const to = listing?.end.price;
  if (listing && from && to && from > to) {
    const pct = Math.round(((from - to) / from) * 100);
    if (pct >= PRICE_DROP_ALERT_PCT) {
      out.push({
        id: "price",
        sentence: `Sludinājuma cena kopš ${ym(listing.start.t, MONTHS_GEN)} samazināta no ${eur(from)} līdz ${eur(to)} (par ${pct} %), tāpēc ir vērts noskaidrot iemeslu.`,
        keyRe: /cen(?:a|as|u)(?!\p{L})[^.]*(?:samazin|pazemin|krit)|(?:samazin|pazemin|krit)[^.]*(?<!\p{L})cen(?:a|as|u)(?!\p{L})/iu,
      });
    }
  }
  for (const st of (input.standstills ?? []).slice(0, SUMMARY_STANDSTILL_MAX)) {
    out.push({
      id: "standstill",
      sentence: standstillSentenceLv(st),
      keyRe: /(?!)/u,
      present: (text) => textMentionsStandstill(text, st),
    });
  }
  if (photoTextShowsRust(input.photoPlain ?? "")) {
    out.push({
      id: "rust",
      sentence: "Sludinājuma fotogrāfijās redzamas rūsas pazīmes, tāpēc klātienē īpaši jāapskata sliekšņi, riteņu arkas un virsbūves apakša.",
      keyRe: /(?<!\p{L})(?:rūs(?:a|as|u|ā)|korozij\p{L}*)(?!\p{L})/iu,
    });
  }
  return out;
}

const ALERT_SENTENCE_RES: readonly RegExp[] = [
  /^(?:Pēdējā zināmā tehniskā apskate veikta .+, un tās|Tehniskās apskates) termiņš beidzies .+, bet jaunas apskates datos nav/u,
  /^Sludinājuma cena kopš .+ samazināta no [\d ]+ € līdz [\d ]+ € \(par \d+ %\)/u,
  /^Sludinājuma fotogrāfijās redzamas rūsas pazīmes, tāpēc klātienē/u,
  /^Starp (?:dīlera ierakstiem|pirmo reģistrāciju Latvijā) \d{2}\.\d{2}\.\d{4} un (?:sludinājumu )?\d{2}\.\d{2}\.\d{4} ir \d+ nedēļas/u,
];

/** Vai brīdinājums jau ir tekstā. */
export function summaryAlertPresent(text: string, a: SummaryAlert): boolean {
  return a.present ? a.present(text) : a.keyRe.test(text);
}

export function isSummaryAlertSentence(s: string): boolean {
  const t = s.replace(/\s+/g, " ").trim();
  return ALERT_SENTENCE_RES.some((re) => re.test(t));
}

/** Teksts bez brīdinājumu rindkopas - garuma griestiem. */
export function withoutSummaryAlerts(text: string): string {
  return (text ?? "").split(/\n\s*\n/).filter((p) => !isSummaryAlertSentence(p)).join("\n\n");
}

/** Trūkstošos brīdinājumus ieliek vienā rindkopā pirms pēdējās (tehniskā riska). Idempotents. */
export function insertSummaryAlerts(text: string, alerts: readonly SummaryAlert[], beforeLast: boolean): string {
  const missing = alerts.filter((a) => !summaryAlertPresent(text, a));
  if (missing.length === 0) return text;
  const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  paras.splice(beforeLast && paras.length >= 3 ? paras.length - 1 : paras.length, 0, missing.map((a) => a.sentence).join(" "));
  return paras.join("\n\n");
}
