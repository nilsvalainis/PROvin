/**
 * Pretrunas starp atskaites sadaļām (R8, 26.12.2026): ko klients redz 1. lapas kartītēs (koda aprēķins), pret to, ko
 * par to pašu saka teksta lauki un avotu komentāri. Piemērs: kartītē «Īpašnieki 4», tekstā «5 reģistrēti īpašnieki».
 *
 * Tīra funkcija, izsauc `checkPrePdfContradictions` (tā pati vieta pirms PDF un pirms sūtīšanas). Tekstu nekad nemaina.
 * Galvenais princips: MAZ viltus brīdinājumu. Ja teikums nav droši nolasāms (noliegums, nosacījums, «ap / vismaz / līdz»,
 * sludinājuma vai pārdevēja vārdi, cits avots, posms, cita valsts) - klusē.
 *
 * Ko pārbauda citur (šeit neatkārto): vienkāršs «5 īpašnieki» pret faktu lapu, «bojājumu nav» pret esošiem ierakstiem un
 * par lielu negadījumu skaitu - `comment-contradiction-check`; pirmās reģistrācijas VALSTI, eļļas maiņu skaitu un
 * intervālu diapazonu - `source-consistency`.
 */
import { SOURCE_BLOCK_LABELS, type CsddFormFields } from "@/lib/admin-source-blocks";
import { autoRecordsRowHasData } from "@/lib/auto-records-paste-parse";
import { parseDotOrIsoDateToMs } from "@/lib/clean-date-str";
import { countryIsoFromLvLocative, countryLabelToIso2 } from "@/lib/country-names-lv";
import { ownerFirstRegistrationInLatvia } from "@/lib/csdd-extended-parse";
import { SMALL_ODOMETER_DROP_MAX_KM } from "@/lib/odometer-small-drop";
import { formatOwnerCountCountryStats, formatOwnerCountTileFacts, synthesizeOwnerCountsFromPdfInput } from "@/lib/owner-count-synthesis";
import { resolvePdfLatestOdometerReading, type PdfSummaryInput, type PdfSummaryTile } from "@/lib/pdf-report-summary";
import type { FactCheckFlag } from "@/lib/unit-facts/types";
import { collectUnifiedMileageRows, isListingMileageSource, parseOdometerKm } from "@/lib/unified-mileage";
import type { LifecycleEvent } from "@/lib/vehicle-lifecycle-timeline";

export type SectionTextField = { field: string; label: string; text: string };

export type SectionCheckInput = {
  summaryInput: PdfSummaryInput;
  tiles: readonly PdfSummaryTile[];
  events: readonly LifecycleEvent[];
  fields: readonly SectionTextField[];
};

/** Lauki, kas runā par visu auto (ne par vienu avotu). */
const CROSS_FIELDS = new Set(["summary", "technical_risks", "inspection", "mileage", "incidents"]);

/* ---------- teksta lasīšana ---------- */

const NUM_WORDS: Record<string, number> = {
  vien: 1, div: 2, "trīs": 3, "trij": 3, "četr": 4, piec: 5, "seš": 6, "septiņ": 7, "astoņ": 8, "deviņ": 9, desmit: 10,
};
const NUM = `(\\d{1,2}|(?:vien|div|četr|piec|seš|septiņ|astoņ|deviņ)(?:s|a|i|as|us|u|os|ās|iem|ām|am|ai|ei)|trīs|trijos|trijās|trim|desmit)`;
const KM = `(\\d{1,3}(?:[ \\u00a0\\u202f.]\\d{3})+|\\d{1,7})\\s*km(?![\\p{L}/])`;
const MONTHS = ["janvār", "februār", "mart", "aprīl", "maij", "jūnij", "jūlij", "august", "septembr", "oktobr", "novembr", "decembr"];
/** Datuma grupas: 1-3 «06.04.2011», 4-6 «2011. gada 6. aprīlī» (diena neobligāta), 7-8 «04.2011», 9 «2011. gadā». */
const DATE =
  `(?:(?<![\\d.])(\\d{1,2})\\.(\\d{1,2})\\.((?:19|20)\\d{2})|((?:19|20)\\d{2})\\.\\s*gada\\s+(?:(\\d{1,2})\\.\\s*)?(${MONTHS.join("|")})\\p{L}*` +
  `|(?<![\\d.])(\\d{1,2})\\.((?:19|20)\\d{2})(?!\\d)|((?:19|20)\\d{2})\\.\\s*gad(?:ā|a|am)(?!\\p{L}))`;

/** Sludinājuma / pārdevēja vārdi, iepriekšējā stāvokļa citāti un teikumi, kas paši runā par atšķirību. */
const QUOTED_RE =
  /sludināj|pārdevēj|reklām|(?:iepriekš|agrāk)\p{L}*\s+(?:atskait|versij|pārbaud|tekst|norādī|rakstī)|(?<!\p{L})kļūd|nepareiz|pretrun|nesakr[iī]t|neatbil|atšķir/iu;
const HEDGE_RE =
  /(?:^|[\s,;(])(?:ja|vai|lai|varētu|varēja|iespējams|iespējam\p{L}*|visticamāk|droši\s+vien|šķiet|jānoskaidro|noskaidro\p{L}*|jāpārbauda|pārliecin\p{L}*|parasti|mēdz|tipiski)(?=[\s,;.)]|$)/iu;
const NEGATION_RE = /(?<!\p{L})(?:nav|bez|nevien\p{L}*|netika|nebija|nekād\p{L}*|nevis|nenozīmē|neatrada)(?!\p{L})/iu;

/** Teikumi: rindas + «. » pirms lielā burta (ne pēc gadskaitļa vai dienas: «2020. gada 14. jūlijā»). */
export function sectionSentences(text: string): string[] {
  return (text ?? "")
    .replace(/[  ]/g, " ")
    .split(/\n+|(?<=[.!?])\s+(?=[\p{Lu}«„"(])/u)
    .map((s) => s.trim())
    .filter(Boolean);
}

function toNum(raw: string): number {
  const t = raw.toLowerCase();
  if (/^\d+$/.test(t)) return Number(t);
  for (const [stem, n] of Object.entries(NUM_WORDS)) if (t.startsWith(stem)) return n;
  return t === "trim" ? 3 : Number.NaN;
}

const kmNum = (raw: string) => Number(raw.replace(/[^\d]/g, ""));
const fmtKm = (n: number) => `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} km`;
const short = (s: string) => (s.length > 170 ? `${s.slice(0, 169)}…` : s);

type Bound = "exact" | "min" | "vague";
/** Kas stāv tieši pirms skaitļa: «vismaz 4» (min), «ap / līdz / gandrīz» (neskaidrs) vai precīzs skaits. */
function boundBefore(before: string): Bound {
  if (/(?:vismaz|vairāk\s+(?:nekā|par|kā)|ne\s+mazāk\s+(?:kā|par))\s*$/iu.test(before)) return "min";
  if (/(?:(?<!\p{L})(?:ap|līdz|aptuveni|apmēram|gandrīz|ne\s+vairāk\s+(?:kā|par)|mazāk\s+(?:nekā|par)|vēl|starp|nevis|nav|[īi]paš|katr\p{L}*)|[~≈<>/-])\s*$/iu.test(before)) return "vague";
  if (/\d\s*(?:-|–|līdz|vai)\s*$/u.test(before)) return "vague";
  return "exact";
}

/** Valstis lokatīvā («Dānijā») - ISO; «ārvalstīs» = «XX». */
function locativeCountries(s: string): string[] {
  const out = new Set<string>();
  for (const m of s.matchAll(/(?<!\p{L})(\p{Lu}[\p{L}]+(?:ā|ē)|ASV)(?!\p{L})/gu)) {
    const iso = countryIsoFromLvLocative(m[1]!);
    if (iso) out.add(iso);
  }
  if (/ārvalst|ārzem|ārpus\s+latvij|citās?\s+valst/iu.test(s)) out.add("XX");
  return [...out];
}

type ParsedDate = { ms: number; precision: "day" | "month" | "year"; label: string };
function parseTextDate(g: readonly (string | undefined)[], label: string): ParsedDate | null {
  const [d, mo, y, y2, d2, mName, mo3, y3, y4] = g;
  const mk = (yy: number, mm: number, dd: number | null): ParsedDate | null =>
    mm >= 1 && mm <= 12 && (dd == null || (dd >= 1 && dd <= 31))
      ? { ms: Date.UTC(yy, mm - 1, dd ?? 1), precision: dd == null ? "month" : "day", label }
      : null;
  if (y) return mk(+y, +mo!, +d!);
  if (y2) return mk(+y2, MONTHS.findIndex((x) => mName!.toLowerCase().startsWith(x)) + 1, d2 ? +d2 : null);
  if (y3) return mk(+y3, +mo3!, null);
  if (y4) return { ms: Date.UTC(+y4, 0, 1), precision: "year", label };
  return null;
}
/** Avota datums «06.04.2011», «2011-04-06», «04.2011», «2011-04», «2011». */
function parseDataDate(raw: string | null | undefined): ParsedDate | null {
  const t = (raw ?? "").trim().replace(/\.$/, "");
  const ms = parseDotOrIsoDateToMs(t.slice(0, 10));
  if (ms > 0 && /^(?:\d{1,2}\.\d{1,2}\.\d{4}|\d{4}-\d{2}-\d{2})/.test(t)) return { ms, precision: "day", label: t };
  const my = /^(\d{1,2})\.(\d{4})$/.exec(t) ?? (/^(\d{4})-(\d{2})$/.exec(t) ? ["", t.slice(5), t.slice(0, 4)] : null);
  if (my) return { ms: Date.UTC(+my[2]!, +my[1]! - 1, 1), precision: "month", label: t };
  return /^(?:19|20)\d{2}$/.test(t) ? { ms: Date.UTC(+t, 0, 1), precision: "year", label: t } : null;
}
const monthIdx = (ms: number) => new Date(ms).getUTCFullYear() * 12 + new Date(ms).getUTCMonth();
const yearOf = (ms: number) => new Date(ms).getUTCFullYear();
/** Datumi nav savietojami: gads pret gadu, citādi vairāk par 1 mēnesi (avotos bieži mēneša precizitāte). */
function datesConflict(a: ParsedDate, b: ParsedDate): boolean {
  if (a.precision === "year" || b.precision === "year") {
    if (yearOf(a.ms) === yearOf(b.ms)) return false;
    // «2020» pret 03.01.2021 - reģistrācija gadu mijā.
    const [y, exact] = a.precision === "year" ? [a, b] : [b, a];
    if (exact.precision === "year") return true;
    return ![-1, 0, 1].some((o) => Math.floor((monthIdx(exact.ms) + o) / 12) === yearOf(y.ms));
  }
  return Math.abs(monthIdx(a.ms) - monthIdx(b.ms)) > 1;
}

/** Viens brīdinājums par vienu faktu; vairāki lauki - vienā rindā. */
class Collector {
  private readonly map = new Map<string, { id: string; msg: (where: string) => string; where: string[]; sentence: string }>();
  add(id: string, key: string, label: string, sentence: string, msg: (where: string) => string): void {
    const k = `${id}|${key}`;
    const cur = this.map.get(k);
    if (!cur) this.map.set(k, { id, msg, where: [label], sentence });
    else if (!cur.where.includes(label)) cur.where.push(label);
  }
  flags(): FactCheckFlag[] {
    return [...this.map.values()].map((x) => ({
      id: x.id,
      kind: "contradiction",
      level: "E",
      message: x.msg(x.where.map((w) => `„${w}”`).join(", ")),
      sentence: short(x.sentence),
    }));
  }
}

/* ---------- 1. Īpašnieku skaits ---------- */

const OWNER_RE = new RegExp(
  `(?<![\\p{L}\\d.,-])${NUM}\\s+((?:(?:reģistrēt|fiksēt|oficiāl|dažād|privāt)\\p{L}*\\s+)*)īpašniek(?:s|i|us|iem|u(?!\\s+\\p{Ll}))(?!\\p{L})`,
  "giu",
);
/** Daļa no vēstures (posms, īpašnieku veids) - mazāks skaits par kopējo ir pareizs. */
const OWNER_PART_RE = /posm|period|kopš|pirms|līdz|pēc\s|laikā|turētāj|līzing|dīler|uzņēmum|iepriekšēj|pēdēj|pirm(?:ais|ie|s)\s/iu;

function checkOwners(input: SectionCheckInput, out: Collector): void {
  const tile = input.tiles.find((t) => t.id === "owners");
  if (!tile) return;
  const syn = synthesizeOwnerCountsFromPdfInput(input.summaryInput);
  const auto = syn.totalCount > 0 ? formatOwnerCountTileFacts(syn.chosen) : null;
  const overridden = auto ? tile.value !== auto.value : /\d/.test(tile.value);
  const stats = overridden ? [] : formatOwnerCountCountryStats(syn.chosen);
  const cardNums = (`${tile.value} ${overridden ? "" : tile.note}`.match(/(?<!\d)\d{1,2}(?!\d)/g) ?? []).map(Number);
  const total = overridden ? cardNums.reduce((a, b) => a + b, 0) : syn.totalCount;
  // Operatora kartīte bez skaitļa («nav zināms» u.tml.) - nav ar ko salīdzināt.
  if (overridden && total === 0) return;
  const allowed = new Set<number>([total, ...cardNums]);
  for (const s of stats) {
    allowed.add(s.count);
    allowed.add(total - s.count);
    if (s.dealerCount) {
      allowed.add(s.count - s.dealerCount);
      allowed.add(total - s.dealerCount);
    }
  }
  // Kartītes skaits no maiņu ierakstiem (ne no nosaukta skaita) faktu lapā var nebūt.
  const fromEvents = Object.values(syn.chosen).some((c) => c.source === SOURCE_BLOCK_LABELS.carvertical && c.priority === 3);
  const inFactSheet = total > 0 && !overridden && !fromEvents;
  const card = total > 0 ? [tile.value, overridden ? "" : tile.note].filter(Boolean).join(", ") : tile.value;
  for (const f of input.fields) {
    for (const s of sectionSentences(f.text)) {
      if (QUOTED_RE.test(s) || HEDGE_RE.test(s)) continue;
      for (const m of s.matchAll(OWNER_RE)) {
        const n = toNum(m[1]!);
        const bound = boundBefore(s.slice(0, m.index));
        if (!(n > 0) || bound === "vague") continue;
        // Vienkāršu «5 īpašnieki» pret faktu lapu jau pārbauda lauka faktu pārbaude (`owner_count`) - neatkārto.
        if (inFactSheet && !m[2] && /^\d/.test(m[1]!)) continue;
        const countries = locativeCountries(s);
        const part = OWNER_PART_RE.test(s);
        let bad: boolean;
        if (total === 0) bad = !part || n > 1;
        else if (bound === "min") bad = n > total;
        else if (n > total) bad = true;
        else if (allowed.has(n) && !(countries.length === 1 && !part)) bad = false;
        else if (part) bad = false;
        else if (countries.length === 0) bad = !syn.candidates.some((c) => c.count === n);
        else if (countries.length === 1) {
          // Viena valsts: salīdzina ar šīs valsts skaitu kartītē; ja kartītē valsts nav - klusē.
          const own = stats.find((x) => x.iso === countries[0]);
          bad = Boolean(
            own && n !== own.count && n !== own.count - (own.dealerCount ?? 0) && n !== total && !syn.candidates.some((c) => c.count === n),
          );
        } else bad = false;
        if (!bad) continue;
        out.add("sec_owner_count", String(n), f.label, s, (w) =>
          total > 0
            ? `Īpašnieku skaits nesakrīt: 1. lapas kartītē ${card}${stats.length > 1 ? ` (kopā ${total})` : ""}, tekstā ${n} (${w}).`
            : `Īpašnieku skaits nesakrīt: 1. lapas kartītē „${card}”, tekstā ${n} (${w}).`,
        );
      }
    }
  }
}

/* ---------- 2. Pēdējais odometra rādījums ---------- */

const LAST_KM_RE = new RegExp(
  `(?:pēdēj|jaunāk)\\p{L}*\\s+(?:(?:fiksēt|reģistrēt|zinām|apstiprināt|oficiāl|neatkarīg)\\p{L}*\\s+)*(?:odometra\\s+)?(?:rādījum|nobraukum)\\p{L}*[^\\d.;]{0,30}?${KM}(?:\\s*\\(\\s*${DATE}\\s*\\)|\\s+${DATE})?`,
  "giu",
);
/** Rādījums konkrētā avotā, valstī vai darbā nav visas atskaites pēdējais. */
const KM_SCOPE_RE =
  /dīler|servis|apkop|avot|datubāz|reģistr(?!ēt)|csdd|autodna|carvertical|carfax|mnt|apskat|izsol|eļļ|maiņ|pirms|līdz\s+(?:\d|tam|šim)|grāmat|protokol|bojājum|negadījum/iu;

function mileageRows(input: SectionCheckInput) {
  const i = input.summaryInput;
  return collectUnifiedMileageRows({
    csddForm: i.csddForm ?? undefined,
    autoRecordsBlock: i.autoRecordsBlock ?? undefined,
    oneautoBlock: i.oneautoBlock ?? undefined,
    ccVinBlock: i.ccVinBlock ?? null,
    asvBlock: i.asvBlock ?? null,
    manualVendorBlocks: i.manualVendorBlocks ?? undefined,
    citiAvotiBlock: i.citiAvoti ?? null,
    tirgusForm: i.tirgusForm ?? null,
    listingUrl: i.listingUrl ?? null,
  });
}

type KmPoint = { km: number; date: ParsedDate; label: string; listing: boolean };
function kmPoints(input: SectionCheckInput): KmPoint[] {
  const out: KmPoint[] = [];
  const add = (km: number | null, date: string, label: string, listing: boolean) => {
    const d = parseDataDate(date);
    if (km != null && km > 0 && d) out.push({ km, date: d, label, listing });
  };
  for (const r of mileageRows(input)) add(parseOdometerKm(r.odometer), r.date, r.sourceLabel, isListingMileageSource(r));
  for (const w of input.summaryInput.autoRecordsBlock?.serviceWorks ?? []) add(parseOdometerKm(w.odometer ?? ""), w.date ?? "", "Dīlera dati", false);
  return out;
}

function checkLastOdometer(input: SectionCheckInput, points: readonly KmPoint[], out: Collector): void {
  const latest = resolvePdfLatestOdometerReading(input.summaryInput);
  const tile = input.tiles.find((t) => t.id === "mileage");
  // Ne `parseOdometerKm`: tas mazus skaitļus (jauna auto 15 km) par rādījumu neuzskata, bet 1. lapā tie ir.
  const shownKm = (v: string) => kmNum(/[\d\s\u00a0\u202f.]*\d\s*km/iu.exec(v)?.[0] ?? "");
  const latestKm = latest ? shownKm(latest.odometer) : null;
  // Operatora kartīte ar savu skaitli: 1. lapā ir tas, nevis aprēķinātais.
  const tileKm = tile ? shownKm(tile.value) : null;
  const headerKms = [tileKm, latestKm].filter((x): x is number => x != null && x > 0);
  const headerDate = parseDataDate(latest?.date);
  const readings = points.filter((p) => !p.listing);
  if (tile && headerKms.length === 0 && readings.length > 0) {
    const top = [...readings].sort((a, b) => b.date.ms - a.date.ms)[0]!;
    out.add("sec_odometer_none", "table", "Nobraukuma vēsture", `${top.date.label} ${fmtKm(top.km)}`, (w) =>
      `Pēdējais odometrs: 1. lapā „Nav datu”, bet tabulā ir ${fmtKm(top.km)} (${top.date.label}, ${top.label}; ${w}).`,
    );
  }
  for (const f of input.fields) {
    if (!CROSS_FIELDS.has(f.field)) continue;
    for (const s of sectionSentences(f.text)) {
      if (QUOTED_RE.test(s) || HEDGE_RE.test(s) || KM_SCOPE_RE.test(s) || locativeCountries(s).length > 0) continue;
      for (const m of s.matchAll(LAST_KM_RE)) {
        const km = kmNum(m[1]!);
        const before = s.slice(m.index, m.index! + m[0].indexOf(m[1]!));
        const rough = /(?:(?<!\p{L})(?:ap|aptuveni|apmēram|gandrīz|virs|līdz|vismaz)|~|≈)\s*$/iu.test(before);
        if (!(km > 0) || /(?<!\p{L})(?:par|uz)\s*$/iu.test(before) || /starpīb|pieaug|kritum/iu.test(before)) continue;
        if (points.some((p) => p.listing && Math.abs(p.km - km) <= SMALL_ODOMETER_DROP_MAX_KM)) continue;
        if (headerKms.length === 0) {
          if (tile && readings.length === 0)
            out.add("sec_odometer_none", String(km), f.label, s, (w) => `Pēdējais odometrs: 1. lapā „Nav datu”, tekstā ${fmtKm(km)} (${w}).`);
          continue;
        }
        const tol = rough ? Math.max(SMALL_ODOMETER_DROP_MAX_KM, km * 0.03) : SMALL_ODOMETER_DROP_MAX_KM;
        if (headerKms.every((h) => Math.abs(h - km) > tol)) {
          out.add("sec_last_odometer", String(km), f.label, s, (w) =>
            `Pēdējais odometrs nesakrīt: 1. lapā ${fmtKm(headerKms[0]!)}${latest?.date ? ` (${latest.date})` : ""}, tekstā ${fmtKm(km)} (${w}).`,
          );
          continue;
        }
        const g = m.slice(2);
        const date = parseTextDate(g.slice(0, 9), "") ?? parseTextDate(g.slice(9, 18), "");
        if (!date || !headerDate || !datesConflict(date, headerDate)) continue;
        // To pašu km cits avots var rādīt citā mēnesī.
        if (points.some((p) => Math.abs(p.km - km) <= SMALL_ODOMETER_DROP_MAX_KM && !datesConflict(p.date, date))) continue;
        const said = new RegExp(DATE, "iu").exec(m[0])?.[0] ?? "";
        out.add("sec_last_odometer_date", said, f.label, s, (w) =>
          `Pēdējā odometra datums nesakrīt: 1. lapā ${latest!.date} (${fmtKm(headerKms[0]!)}), tekstā ${said} (${w}).`,
        );
      }
    }
  }
}

/* ---------- 3. Pirmā reģistrācija, reģistrācija Latvijā, ievešana ---------- */

const FIRST_REG_DATE_RE = new RegExp(
  `(?:(?<!\\p{L})pirm(?:ā|ās|o|ajā)\\s+reģistrācij\\p{L}*|pirmo\\s*reiz\\p{L}*\\s+reģistrēt\\p{L}*|pirmoreiz\\s+reģistrēt\\p{L}*|reģistrēt\\p{L}*\\s+pirmo\\s*reiz\\p{L}*)([^\\d;()]{0,45}?)${DATE}`,
  "giu",
);
const LV_REG_DATE_RE = new RegExp(
  `(?:reģistrēt\\p{L}*\\s+Latvijā|Latvijā\\s+(?:auto\\s+|tā\\s+|tas\\s+)?reģistrēt(?:s|a))(\\s+(?:kopš\\s+)?)${DATE}`,
  "giu",
);
/** Starp «pirmā reģistrācija» un datumu cits notikums - datums ir par to, ne par reģistrāciju. */
const OTHER_EVENT_RE = /(?<!\p{L})(?:un|līdz|pēc|pirms|vēlāk|savukārt|bet|kad|starp|apskat|nobrauk|izgatavo|ražo)/iu;
const IMPORT_FROM_RE = /(?<!\p{L})(?:ievest|importēt)\p{L}*\s+(?:Latvijā\s+)?no\s+(\p{Lu}\p{L}+)(?!\p{L})/gu;

function csddLatviaDates(csdd: CsddFormFields | null | undefined): ParsedDate[] {
  const first = [csdd?.firstRegistrationLatvia, ownerFirstRegistrationInLatvia(csdd?.ownerRegistrationEvents)?.date];
  if (!first.some((x) => parseDataDate(x))) return [];
  return [...first, ...(csdd?.ownerRegistrationEvents ?? []).map((e) => e.date)].flatMap((x) => parseDataDate(x) ?? []);
}

function checkRegistration(input: SectionCheckInput, out: Collector): void {
  const csdd = input.summaryInput.csddForm;
  const first = input.events.filter((e) => e.kind === "first_registration" && e.time > 0).sort((a, b) => a.time - b.time)[0];
  const firstDate = parseDataDate(first?.date);
  const firstIso = first ? countryLabelToIso2(first.country.split("/")[0]!.trim()) : null;
  const lvDates = csddLatviaDates(csdd);
  const prevIso = countryLabelToIso2((csdd?.previousRegistrationCountry ?? "").trim());
  for (const f of input.fields) {
    for (const s of sectionSentences(f.text)) {
      if (QUOTED_RE.test(s) || HEDGE_RE.test(s)) continue;
      for (const m of s.matchAll(FIRST_REG_DATE_RE)) {
        const gap = m[1]!;
        const said = parseTextDate(m.slice(2, 11), new RegExp(DATE, "iu").exec(m[0])![0]);
        if (!said || OTHER_EVENT_RE.test(gap)) continue;
        const isos = locativeCountries(`${gap} ${s.slice(m.index! + m[0].length, m.index! + m[0].length + 25)} ${/pirm\p{L}*\s+reģistrācij/iu.test(m[0]) ? "" : s.slice(Math.max(0, m.index! - 25), m.index)}`);
        const lvOnly = isos.length === 1 && isos[0] === "LV" && firstIso !== "LV";
        if (lvOnly) {
          if (lvDates.length > 0 && lvDates.every((d) => datesConflict(d, said))) {
            out.add("sec_lv_registration", said.label, f.label, s, (w) => `Reģistrācija Latvijā nesakrīt: CSDD ${lvDates[0]!.label}, tekstā ${said.label} (${w}).`);
          }
          continue;
        }
        if (!firstDate || !datesConflict(firstDate, said)) continue;
        // Cita valsts nekā 1. lapā - to rāda valsts pārbaude; datums tad ir par citu notikumu.
        if (firstIso && isos.some((i) => i !== firstIso)) continue;
        // Kāds avots tiešām dod šo pirmās reģistrācijas datumu - avota komentārā tas ir pareizi atstāstīts.
        if (!CROSS_FIELDS.has(f.field) && input.events.some((e) => /reģistr/iu.test(e.title) && e.time > 0 && !datesConflict({ ...said }, { ms: e.time, precision: "month", label: e.date }))) continue;
        out.add("sec_first_registration", said.label, f.label, s, (w) =>
          `Pirmā reģistrācija nesakrīt: 1. lapā ${firstDate.label}${first!.country ? ` (${first!.country})` : ""}, tekstā ${said.label} (${w}).`,
        );
      }
      for (const m of s.matchAll(LV_REG_DATE_RE)) {
        const said = parseTextDate(m.slice(2, 11), new RegExp(DATE, "iu").exec(m[0])![0]);
        if (!said || /pirmo\s*reiz/iu.test(s.slice(0, m.index)) || lvDates.length === 0 || !lvDates.every((d) => datesConflict(d, said))) continue;
        out.add("sec_lv_registration", said.label, f.label, s, (w) => `Reģistrācija Latvijā nesakrīt: CSDD ${lvDates[0]!.label}, tekstā ${said.label} (${w}).`);
      }
      if (!prevIso || prevIso === "LV" || NEGATION_RE.test(s) || !(CROSS_FIELDS.has(f.field) || f.field === "csdd")) continue;
      for (const m of s.matchAll(IMPORT_FROM_RE)) {
        const iso = countryLabelToIso2(m[1]!.replace(/s$/u, "")) ?? countryLabelToIso2(m[1]!);
        // «ievests no ASV uz Vāciju», «caur Lietuvu» - ķēde, ne pēdējā valsts.
        const tail = s.slice(m.index! + m[0].length, m.index! + m[0].length + 60);
        if (!iso || iso === prevIso || /(?<!\p{L})(?:uz|caur|tranzīt)/iu.test(tail) || locativeCountries(tail).some((c) => c !== "LV")) continue;
        out.add("sec_import_country", iso, f.label, s, (w) => `Ievešanas valsts nesakrīt: CSDD iepriekšējā valsts ${csdd!.previousRegistrationCountry.trim()}, tekstā „${m[0]}” (${w}).`);
      }
    }
  }
}

/* ---------- 4. Bojājumu / negadījumu ieraksti ---------- */

const INCIDENT_NOUN = `(?:(?:ceļu\\s+satiksmes\\s+|satiksmes\\s+)?negadījum(?!\\p{L}*\\s+vēstur)|bojājum\\p{L}*\\s+(?:ierakst|gadījum|notikum)|zaudējum\\p{L}*\\s+(?:atlīdzīb\\p{L}*\\s+)?(?:ierakst|gadījum|notikum)|apdrošināšanas\\s+(?:zaudējum\\p{L}*\\s+)?gadījum)`;
const INCIDENT_COUNT_RE = new RegExp(`(?<![\\p{L}\\d.,-])${NUM}\\s+(?:(?:reģistrēt|fiksēt|neliel|būtisk)\\p{L}*\\s+)?(${INCIDENT_NOUN})`, "giu");
const INCIDENT_FACT_RE = new RegExp(`(?<!\\p{L})(?:fiksēt|reģistrēt)(?:s|i)\\s+(?:\\p{L}+\\s+){0,2}?${INCIDENT_NOUN}(?:s|i)(?!\\p{L})`, "iu");
/** Teikums par vienu gadu, valsti, avotu vai veidu - mazāks skaits ir pareizs. */
const INCIDENT_PART_RE =
  /(?<!\d)(?:19|20)\d{2}|avot|autodna|carvertical|carfax|ltab|csdd|csng|octa|datubāz|dīler|izsol|reģistr(?!ēt)|cits|cita|vēl(?!āk)|vēlāk|neliel|būtisk|nopietn|smag|ar\s+(?:bojājum|zon)|kas\s|kur[āaus]/iu;

function checkIncidents(input: SectionCheckInput, out: Collector): void {
  const tile = input.tiles.find((t) => t.id === "incidents");
  if (!tile) return;
  const none = /^nav\s+(?:ierakstu|fiksēt|datu)/iu.test(tile.value.trim());
  const count = Number(/^(\d{1,2})\s/.exec(tile.value.trim())?.[1] ?? 0);
  if (!none && count === 0) return;
  for (const f of input.fields) {
    if (/^(?:tirgus|listing)/u.test(f.field)) continue;
    for (const s of sectionSentences(f.text)) {
      if (QUOTED_RE.test(s) || HEDGE_RE.test(s)) continue;
      for (const clause of s.split(/[;,]\s+|\s+(?:bet|taču|savukārt)\s+/u)) {
        if (NEGATION_RE.test(clause)) continue;
        const m = [...clause.matchAll(INCIDENT_COUNT_RE)][0];
        const n = m ? toNum(m[1]!) : 0;
        if (none) {
          if (m ? !(n > 0) || boundBefore(clause.slice(0, m.index)) === "vague" : !INCIDENT_FACT_RE.test(clause)) continue;
          out.add("sec_incidents_none", "x", f.label, s, (w) =>
            `Negadījumi / bojājumi nesakrīt: 1. lapas kartītē „${tile.value}”, bet tekstā ieraksts ir${m ? `: „${m[0].trim()}…”` : ""} (${w}).`,
          );
          break;
        }
        // Mazāks skaits kopējā laukā - tikai, ja teksts runā par visu auto un to pašu ierakstu veidu.
        if (!m || !(n > 0) || n >= count || !CROSS_FIELDS.has(f.field) || boundBefore(clause.slice(0, m.index)) !== "exact") continue;
        if (INCIDENT_PART_RE.test(s) || locativeCountries(s).length > 0) continue;
        const stem = /negadījum/iu.test(m[2]!) ? /negadījum/iu : /bojājum|zaudējum/iu;
        if (!stem.test(tile.value)) continue;
        out.add("sec_incident_count", String(n), f.label, s, (w) => `Ierakstu skaits nesakrīt: 1. lapas kartītē ${tile.value}, tekstā „${m[0].trim()}…” (${w}).`);
      }
    }
  }
}

/* ---------- 5. Servisa vizītes ---------- */

const VISIT_RE = new RegExp(
  `(?<![\\p{L}\\d.,-])${NUM}\\s+(?:(?:reģistrēt|fiksēt|dokumentēt)\\p{L}*\\s+)?(?:(?:oficiāl\\p{L}*\\s+)?(?:dīlera\\s+|servisa\\s+){0,2}vizīt|(?:dīlera|servisa)\\s+(?:servisa\\s+)?ierakst)\\p{L}*`,
  "giu",
);

/** «Vizītes» un «ieraksti» likumīgi atšķiras (informatīvs ieraksts, pirmspārdošanas pārbaude), tāpēc brīdina tikai, ja tekstā ir VAIRĀK. */
function checkServiceVisits(input: SectionCheckInput, out: Collector): void {
  const tile = input.tiles.find((t) => t.id === "service");
  if (!tile) return;
  const card = /^nav\s+ierakst/iu.test(tile.value) ? 0 : Number(/^(\d{1,3})\s/.exec(tile.value)?.[1] ?? Number.NaN);
  if (!Number.isFinite(card)) return;
  const ar = input.summaryInput.autoRecordsBlock;
  const max = Math.max(
    card,
    (ar?.serviceHistory ?? []).filter(autoRecordsRowHasData).length,
    (ar?.serviceWorks ?? []).filter((r) => r.date?.trim()).length,
    (input.summaryInput.oneautoBlock?.serviceHistory ?? []).filter(autoRecordsRowHasData).length,
  );
  for (const f of input.fields) {
    const dealerField = f.field.startsWith("auto_records");
    if (!dealerField && !CROSS_FIELDS.has(f.field)) continue;
    for (const s of sectionSentences(f.text)) {
      if (QUOTED_RE.test(s) || HEDGE_RE.test(s) || (!dealerField && !/dīler|servisa\s+vēstur/iu.test(s))) continue;
      for (const m of s.matchAll(VISIT_RE)) {
        const n = toNum(m[1]!);
        if (!(n > max) || boundBefore(s.slice(0, m.index)) === "vague") continue;
        out.add("sec_service_count", String(n), f.label, s, (w) => `Servisa ierakstu skaits nesakrīt: 1. lapas kartītē ${card || `„${tile.value}”`}, tekstā „${m[0].trim()}” (${w}).`);
      }
    }
  }
}

/* ---------- 6. Viens notikums - divi km ---------- */

const DATE_KM_RE = new RegExp(`${DATE}(?:\\s*\\(\\s*|,?\\s+ar\\s+(?:nobraukumu|odometra\\s+rādījumu)\\s+)${KM}`, "giu");
const KM_DATE_RE = new RegExp(`${KM}(?:\\s*\\(\\s*|\\s+)${DATE}`, "giu");

function checkSameEventKm(input: SectionCheckInput, points: readonly KmPoint[], out: Collector): void {
  const said: { km: number; date: ParsedDate; label: string; sentence: string }[] = [];
  for (const f of input.fields) {
    for (const s of sectionSentences(f.text)) {
      if (QUOTED_RE.test(s)) continue;
      const push = (km: number, date: ParsedDate | null, before: string) => {
        if (!date || date.precision === "year" || !(km > 0)) return;
        if (/(?:(?<!\p{L})(?:par|pēc|ik|ap|aptuveni|apmēram|gandrīz|vēl|katr\p{L}*|virs)|[~≈+±-])\s*$/iu.test(before)) return;
        said.push({ km, date, label: f.label, sentence: s });
      };
      const used: [number, number][] = [];
      for (const m of s.matchAll(DATE_KM_RE)) {
        used.push([m.index!, m.index! + m[0].length]);
        push(kmNum(m[10]!), parseTextDate(m.slice(1, 10), new RegExp(DATE, "iu").exec(m[0])![0]), "");
      }
      for (const m of s.matchAll(KM_DATE_RE)) {
        const end = m.index! + m[0].length;
        if (used.some(([a, b]) => m.index! < b && end > a)) continue;
        push(kmNum(m[1]!), parseTextDate(m.slice(2, 11), new RegExp(DATE, "iu").exec(m[0])![0]), s.slice(0, m.index));
      }
    }
  }
  const sameDay = (a: ParsedDate, b: ParsedDate) => a.precision === "day" && b.precision === "day" && Math.floor(a.ms / 864e5) === Math.floor(b.ms / 864e5);
  const tol = SMALL_ODOMETER_DROP_MAX_KM;
  const sorted = [...points].filter((p) => p.date.precision !== "year").sort((a, b) => a.date.ms - b.date.ms);
  // «No 03.2021 līdz 07.2026 (13 846 km)», «lielākais intervāls 28.03.2024 (34 563 km)» - noskrējiens starp diviem rādījumiem.
  const isSpan = (km: number, date: ParsedDate) =>
    points.some((b) => !datesConflict(b.date, date) && points.some((a) => a.km < b.km && Math.abs(b.km - a.km - km) <= 100));
  for (const x of said) {
    if (/intervāl/iu.test(x.sentence)) continue;
    // Kaut viens avots šajā mēnesī (±1) rāda šo km - teksts to atstāsta pareizi.
    if (sorted.some((p) => Math.abs(p.km - x.km) <= tol && !datesConflict(p.date, x.date)) || isSpan(x.km, x.date)) continue;
    const mi = monthIdx(x.date.ms);
    const hit = x.date.precision === "day" ? sorted.filter((p) => sameDay(p.date, x.date)) : sorted.filter((p) => monthIdx(p.date.ms) === mi);
    if (hit.length > 0) {
      if (x.date.precision === "month" || hit.every((p) => p.date.precision !== "day")) {
        // Mēneša precizitāte: jābūt ārpus blakus rādījumiem, citādi mēneša laikā tiešām varēja būt tik daudz.
        const prev = sorted.filter((p) => monthIdx(p.date.ms) < mi).at(-1);
        const next = sorted.find((p) => monthIdx(p.date.ms) > mi);
        const lo = Math.min(prev?.km ?? 0, ...hit.map((p) => p.km));
        const hi = Math.max(next?.km ?? 0, ...hit.map((p) => p.km));
        if (x.km >= lo - tol && x.km <= hi + tol) continue;
      }
      const near = [...hit].sort((a, b) => Math.abs(a.km - x.km) - Math.abs(b.km - x.km))[0]!;
      out.add("sec_event_km", `${x.date.label}|${x.km}`, x.label, x.sentence, (w) => `Viens datums, divi nobraukumi: ${x.date.label} tabulā ${fmtKm(near.km)} (${near.label}), tekstā ${fmtKm(x.km)} (${w}).`);
      continue;
    }
    if (x.date.precision !== "day") continue;
    const other = said.find((y) => y !== x && sameDay(y.date, x.date) && Math.abs(y.km - x.km) > tol);
    if (!other || other.km < x.km) continue;
    out.add("sec_event_km", `${Math.floor(x.date.ms / 864e5)}`, x.label, x.sentence, (w) => `Viens datums, divi nobraukumi: ${x.date.label} tekstā ${fmtKm(x.km)} (${w}) un ${fmtKm(other.km)} („${other.label}”).`);
  }
}

/** Visas pārbaudes; viena ar negaidītiem datiem neaptur pārējās un nekad - PDF. */
export function checkPdfSectionContradictions(input: SectionCheckInput): FactCheckFlag[] {
  const out = new Collector();
  let points: KmPoint[] = [];
  const steps: (() => void)[] = [
    () => (points = kmPoints(input)),
    () => checkOwners(input, out),
    () => checkLastOdometer(input, points, out),
    () => checkRegistration(input, out),
    () => checkIncidents(input, out),
    () => checkServiceVisits(input, out),
    () => checkSameEventKm(input, points, out),
  ];
  for (const step of steps) {
    try {
      step();
    } catch {
      /* ignorē */
    }
  }
  return out.flags();
}
