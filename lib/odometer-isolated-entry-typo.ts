/**
 * Izolēta odometra IEVADES kļūda starp viena avota rādījumiem (Nils 23.12.2026, BMW 530d, lēmums A).
 *
 * Gadījums: CSDD 169 214 km -> pēc 3 nedēļām 17 168 km -> pēc gada 178 088 km. Sistēma to sauca par otru korekciju
 * («~170 000 km gadā») un korekcijas km aprēķināja -264 832 km. Pareizi: izlaists viens cipars (170 168 km).
 *
 * «Bet skaties, lai mēs nepalaižam garām reālas manipulācijas!» - tāpēc izņēmums tikai tad, ja izpildās VISI nosacījumi:
 *  a) tuvākais rādījums pirms un pēc ir no TĀ PAŠA avota, tajā pašā valstī, un pēc >= pirms;
 *  b) ar VIENU izlaistu / pieliktu / pārvietotu ciparu rādījums iekrīt starp tiem;
 *  c) ja rādījums būtu īsts, temps līdz nākamajam būtu > 100 000 km gadā;
 *  d) neviens cits avots (arī sludinājums) zemo līmeni neapstiprina;
 *  e) tas nav pēdējais rādījums, un secība turpinās no VECĀ līmeņa: visi vēlākie ir virs tā un vismaz DIVI (nākamais
 *     un vēl viens, lielāks) to apstiprina - viens pats rādījums pēc krituma vēl nav secība.
 * Jebkurš «varbūt» (nav dienas datuma, tās pašas dienas otrs rādījums, cits avots tuvāk) = NAV izņēmums, kritums paliek.
 *
 * Tīrs fails.
 */

import { SMALL_ODOMETER_DROP_MAX_KM } from "@/lib/odometer-small-drop";

export type EntryTypoReading = {
  id: number;
  /** UTC ms. */
  t: number;
  km: number;
  /** Visi avoti, kas šo rādījumu uzrāda (apvienotā rindā vairāki). */
  sources: readonly string[];
  country?: string;
  listing?: boolean;
  /** Avotā tikai mēnesis. */
  monthOnly?: boolean;
};

export type IsolatedEntryTypo = {
  id: number;
  km: number;
  t: number;
  prevKm: number;
  prevT: number;
  nextKm: number;
  nextT: number;
  /** Iespējamais pareizais rādījums (viena cipara labojums, tuvākais vienmērīgai secībai). */
  correctedKm: number;
  /** km gadā līdz nākamajam rādījumam, ja zemais būtu īsts. */
  impliedKmPerYear: number;
};

export const ENTRY_TYPO_MIN_IMPLIED_KM_PER_YEAR = 100_000;
/** Vēlākais rādījums drīkst būt mazliet zemāks (cita avota noapaļošana). */
const LEVEL_SLACK_KM = 200;
/** Tas pats rādījums citā avotā (AutoDNA pārkopē CSDD) - km un dienu pielaide. */
const MIRROR_KM = 150;
const DAY_MS = 86_400_000;
const MIRROR_MS = 62 * DAY_MS;
const YEAR_MS = 365.25 * DAY_MS;

function norm(s: string): string {
  return s.trim().toLocaleLowerCase("lv");
}

/** Visi skaitļi, kas rodas, `km` labojot VIENU izlaistu, lieku vai pārvietotu ciparu. */
export function singleDigitSlipCandidates(km: number): number[] {
  const s = String(Math.round(km));
  const out = new Set<number>();
  const add = (v: string) => {
    if (v && !v.startsWith("0")) out.add(Number(v));
  };
  for (let pos = 0; pos <= s.length; pos++) for (let d = 0; d <= 9; d++) add(`${s.slice(0, pos)}${d}${s.slice(pos)}`);
  for (let i = 0; i < s.length; i++) {
    const rest = s.slice(0, i) + s.slice(i + 1);
    add(rest);
    for (let pos = 0; pos <= rest.length; pos++) add(`${rest.slice(0, pos)}${s[i]}${rest.slice(pos)}`);
  }
  out.delete(Math.round(km));
  return [...out];
}

function sameCountry(a: string | undefined, b: string | undefined): boolean {
  const split = (c: string | undefined) => (c ?? "").split("/").map(norm).filter((x) => x && !x.startsWith("nezinām"));
  const x = split(a);
  const y = split(b);
  return x.length === 0 || y.length === 0 || x.some((c) => y.includes(c));
}

export function findIsolatedEntryTypos(readings: readonly EntryTypoReading[]): IsolatedEntryTypo[] {
  const all = readings.filter((r) => Number.isFinite(r.t) && r.t > 0 && r.km > 0);
  const official = all.filter((r) => !r.listing).sort((a, b) => a.t - b.t || a.km - b.km);
  const out: IsolatedEntryTypo[] = [];
  for (const cur of official) {
    const own = new Set(cur.sources.map(norm).filter(Boolean));
    if (own.size !== 1 || cur.monthOnly) continue;
    const isOwn = (r: EntryTypoReading) => r.sources.some((s) => own.has(norm(s)));
    if (official.some((r) => r !== cur && r.t === cur.t)) continue;

    // a) tuvākie kaimiņi no tā paša avota (vai tas pats rādījums, ko tuvākajā rindā pārkopējis cits avots).
    const neighbor = (side: -1 | 1): EntryTypoReading | null => {
      const list = official.filter((r) => (side < 0 ? r.t < cur.t : r.t > cur.t));
      if (list.length === 0) return null;
      const nearest = side < 0 ? list[list.length - 1]! : list[0]!;
      const same = list.filter(isOwn);
      const mine = side < 0 ? same[same.length - 1] : same[0];
      if (!mine) return null;
      const between = list.filter((r) => (side < 0 ? r.t >= mine.t : r.t <= mine.t));
      const mirrored = between.every((r) => Math.abs(r.km - mine.km) <= MIRROR_KM && Math.abs(r.t - nearest.t) <= MIRROR_MS);
      return mirrored ? mine : null;
    };
    const prev = neighbor(-1);
    const next = neighbor(1);
    if (!prev || !next || next.km < prev.km || prev.km - cur.km <= SMALL_ODOMETER_DROP_MAX_KM) continue;
    if (!sameCountry(prev.country, cur.country) || !sameCountry(cur.country, next.country) || !sameCountry(prev.country, next.country)) continue;

    // c) temps, ja rādījums būtu īsts; paši kaimiņi savā starpā ir ticami.
    const impliedKmPerYear = (next.km - cur.km) / ((next.t - cur.t) / YEAR_MS);
    if (!(impliedKmPerYear > ENTRY_TYPO_MIN_IMPLIED_KM_PER_YEAR)) continue;
    if ((next.km - prev.km) / ((next.t - prev.t) / YEAR_MS) > ENTRY_TYPO_MIN_IMPLIED_KM_PER_YEAR) continue;

    // b) viena cipara labojums iekrīt starp kaimiņiem.
    const target = prev.km + ((next.km - prev.km) * (cur.t - prev.t)) / (next.t - prev.t);
    const fits = singleDigitSlipCandidates(cur.km).filter((v) => v >= prev.km && v <= next.km);
    if (fits.length === 0) continue;
    const correctedKm = fits.reduce((m, v) => (Math.abs(v - target) < Math.abs(m - target) ? v : m));

    // d) zemo līmeni neviens cits neapstiprina - ne gadu pirms tam, ne jebkad vēlāk (arī sludinājums).
    const lowLevel = (cur.km + prev.km) / 2;
    if (all.some((r) => r !== cur && r.t >= prev.t - YEAR_MS && r.km <= lowLevel)) continue;
    // e) visi vēlākie rādījumi turpinās no vecā līmeņa.
    if (official.some((r) => r.t > cur.t && r.km < prev.km - LEVEL_SLACK_KM)) continue;
    if (!official.some((r) => r.t > next.t && r.km > next.km + MIRROR_KM)) continue;

    out.push({ id: cur.id, km: cur.km, t: cur.t, prevKm: prev.km, prevT: prev.t, nextKm: next.km, nextT: next.t, correctedKm, impliedKmPerYear });
  }
  return out;
}

// -------------------------------------------------------------------------------------------
// Teksts
// -------------------------------------------------------------------------------------------

function fmtKm(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function fmtDate(t: number): string {
  const d = new Date(t);
  return `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.${d.getUTCFullYear()}`;
}

/** Kanonisks neitrāls teksts ar aprēķinu (tikai nobraukuma laukā): fakts, kas būtu jānobrauc, viena cipara labojums. */
export function isolatedEntryTypoSentenceLv(e: IsolatedEntryTypo): string {
  const months = Math.max(1, Math.round((e.nextT - e.t) / (YEAR_MS / 12)));
  const need = Math.round((e.nextKm - e.km) / 1_000) * 1_000;
  const rate = (e.nextKm - e.prevKm) / ((e.nextT - e.prevT) / YEAR_MS);
  const step = rate >= 10_000 ? 1_000 : 500;
  const even = Math.max(step, Math.round(rate / step) * step);
  const slip = String(e.correctedKm).length > String(Math.round(e.km)).length ? "izlaists viens cipars" : "viens cipars ierakstīts nepareizā vietā";
  return (
    `${fmtDate(e.t)} ierakstā ir ${fmtKm(e.km)} km, bet ${fmtDate(e.prevT)} bija ${fmtKm(e.prevKm)} km un ${fmtDate(e.nextT)} - ${fmtKm(e.nextKm)} km. ` +
    `Lai šis rādījums būtu īsts, līdz nākamajam ierakstam (${months} mēn.) būtu jānobrauc ap ${fmtKm(need)} km. ` +
    `Ja, ievadot rādījumu, ${slip} (piemēram, ${fmtKm(e.correctedKm)} km), secība ir vienmērīga - ap ${fmtKm(even)} km gadā.`
  );
}

function mentionsTypo(sentence: string, e: IsolatedEntryTypo): boolean {
  const flat = sentence.replace(/(\d)[   .](?=\d{3}(?!\d))/g, "$1");
  return new RegExp(`(?<!\\d)${Math.round(e.km)}(?!\\d)`).test(flat) || sentence.includes(fmtDate(e.t));
}

const FOLLOWUP_RE = /^(?:(?:šis|šāds|tas|tā|šī|šāda)\s|(?:iespējam|visticamāk|vienlaikus|lai\s+šis\s+rādījum|ja,?\s+ievadot|ieteicams\s+pieprasīt\s+servisa))/iu;

function sentencesOf(p: string): string[] {
  return p
    .split(/(?<=[.!?…])\s+(?=[\p{Lu}„"«(\d])/u)
    .map((x) => x.trim())
    .filter(Boolean);
}

/**
 * Pēc AI: teikumi par šo rādījumu (un to turpinājums «Tā var būt …») ārā. `insert` - nobraukuma laukā to vietā
 * kanonisks teksts vienreiz; kopsavilkumā (`insert` = false) ievades kļūdu nepiemin. `keep` - ar roku rakstīts teksts.
 */
export function enforceIsolatedEntryTypoText(
  text: string,
  typos: readonly IsolatedEntryTypo[],
  opts: { insert: boolean; keep?: string } = { insert: true },
): string {
  if (!text?.trim() || typos.length === 0) return text;
  const keep = opts.keep ?? "";
  const canon = typos.map(isolatedEntryTypoSentenceLv);
  const canonSentences = new Set(canon.flatMap(sentencesOf));
  const placed = new Set<string>();
  for (const c of canon) if (text.includes(c)) placed.add(c);
  const paras = text.replace(/\r\n?/g, "\n").split(/\n\s*\n/);
  const out: string[] = [];
  for (const para of paras) {
    const lines = para.split("\n");
    let touched = false;
    const kept = lines.map((line) => {
      let drop = false;
      const ss: string[] = [];
      for (const s of sentencesOf(line)) {
        if ((opts.insert && canonSentences.has(s)) || (keep && keep.includes(s))) {
          drop = false;
          ss.push(s);
          continue;
        }
        const hit = typos.findIndex((e) => mentionsTypo(s, e));
        if (hit >= 0) {
          drop = true;
          touched = true;
          const c = canon[hit]!;
          if (opts.insert && !placed.has(c)) {
            placed.add(c);
            ss.push(c);
          }
          continue;
        }
        if (drop && FOLLOWUP_RE.test(s)) continue;
        drop = false;
        ss.push(s);
      }
      return ss.join(" ");
    });
    if (!touched) {
      out.push(para);
      continue;
    }
    // Virsraksts bez satura pazūd kopā ar izmesto teikumu.
    if (lines.length > 1 && kept[0] && !/[.!?…]$/.test(kept[0]) && !kept.slice(1).some(Boolean)) continue;
    const joined = kept.filter(Boolean).join("\n").trim();
    if (joined) out.push(joined);
  }
  if (opts.insert && !keep) for (const c of canon) if (!placed.has(c)) out.push(c);
  const result = out.join("\n\n").trim();
  return result || text;
}
