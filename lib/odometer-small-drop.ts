/**
 * Sīks nobraukuma kritums līdz 1 000 km (Nils 23.12.2026, BMW 540i): «Neviens nekoriģē odometru par dažiem simtiem km,
 * tas nav loģiski. Šādās vienmēr vajag norādīt, ka visticamāk tā ir datu ievades kļūda vai novēloti ievadīti dati.»
 * (Sīkām starpībām aizstāj 17.12 aizliegumu «visticamāk ievades kļūda»; lielākiem kritumiem tas paliek.)
 *
 * NAV korekcija, NAV manipulācija, nav sarkana brīdinājuma, nav kopsavilkumā un riskos; nobraukuma komentārā viens
 * neitrāls teikums. Rādījumi tabulā un grafikā paliek.
 *
 * Neattiecas uz: kritumu > 1 000 km; vairākiem sīkiem, kas KOPĀ pārsniedz 1 000 km; secību, kas turpina slīdēt zemāk.
 *
 * Tīrs fails.
 */

/** VIENĪGĀ robeža «sīks / īsts kritums» (ieskaitot). Pārējie sliekšņi (`UNIFIED_MILEAGE_ANOMALY_MIN_DROP_KM` u.c.) - no šīs. */
export const SMALL_ODOMETER_DROP_MAX_KM = 1_000;
/** Mazāka starpība ir noapaļošana - atsevišķu teikumu neprasa (kopsummā skaitās). */
const MIN_MENTION_KM = 100;

export type SmallDropReading = { date: string; t: number; km: number };

export type SmallOdometerDrop = {
  date: string;
  km: number;
  prevDate: string;
  prevKm: number;
  dropKm: number;
  /** Pēc tam ir lielāks rādījums (ne pēdējais rādījums). */
  recovers: boolean;
};

/** `readings` - ticamie rādījumi (bez sludinājumiem, ievades kļūdām un mēneša precizitātes). */
export function findSmallOdometerDrops(readings: readonly SmallDropReading[]): SmallOdometerDrop[] {
  const pts = readings.filter((r) => Number.isFinite(r.t) && r.t > 0 && r.km > 0).sort((a, b) => a.t - b.t || a.km - b.km);
  const out: SmallOdometerDrop[] = [];
  let total = 0;
  let peak = pts[0];
  let low: SmallDropReading | null = null;
  const close = () => {
    const l = low;
    if (l && peak && peak.km - l.km >= MIN_MENTION_KM) {
      out.push({
        date: l.date,
        km: l.km,
        prevDate: peak.date,
        prevKm: peak.km,
        dropKm: peak.km - l.km,
        recovers: pts.some((p) => p.t > l.t && p.km > l.km),
      });
    }
    low = null;
  };
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i]!;
    const step = pts[i - 1]!.km - p.km;
    if (step > SMALL_ODOMETER_DROP_MAX_KM) {
      // Īsts kritums - to vērtē anomāliju loģika; tālāk secība no jaunā līmeņa.
      close();
      peak = p;
      continue;
    }
    if (step > 0) total += step;
    if (p.km >= peak!.km) {
      close();
      peak = p;
      continue;
    }
    if (peak!.km - p.km > SMALL_ODOMETER_DROP_MAX_KM) return [];
    if (!low || p.km < (low as SmallDropReading).km) low = p;
  }
  close();
  return total > SMALL_ODOMETER_DROP_MAX_KM ? [] : out;
}

function fmtKm(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** Viens neitrāls teikums (arī vairākiem sīkiem kritumiem). */
export function smallOdometerDropSentenceLv(drops: readonly SmallOdometerDrop[]): string {
  if (drops.length === 0) return "";
  const what = drops
    .map((d) => `${d.date} fiksēti ${fmtKm(d.km)} km - par ${fmtKm(d.dropKm)} km mazāk nekā ${d.prevDate} (${fmtKm(d.prevKm)} km)`)
    .join("; ");
  const grows = drops.every((d) => d.recovers) ? ", un pēc tam rādījumi turpina pieaugt" : "";
  return `${what}${grows}; visticamāk, dati ievadīti novēloti, noapaļoti vai ar neprecizitāti, un nobraukuma vērtējumu tas nemaina.`;
}

const DROP_WORD_RE = /mazāk|zemāk|samazin|kritum|starpīb|neatbilst|nesakrit|nesakrīt|pretrun|korekcij|manipul|attīt|anomāl|kļūd/iu;
const CORRECTION_RE = /korekcij|manipulāc|manipulēt|(?<!\p{L})attīt|viltot|(?<!\p{L})koriģēt/iu;
const NEGATED_RE = /(?<!\p{L})(?:nav|nenorāda|neliecina|nenozīmē|bez)(?!\p{L})/iu;
const FOLLOWUP_RE =
  /^(?:Starpība|Šād|Šī|Šis|Tik|Tas|Tā|Iespējam|Visticamāk|Vienlaikus|Precīz\p{L}*\s+skaidroj|Pēc\s+tam|Ieteicams\s+pieprasīt)/iu;

function kmRe(n: number): RegExp {
  return new RegExp(`(?<!\\d)${Math.round(n)}(?!\\d)`);
}

function flat(s: string): string {
  return s.replace(/(\d)[   .](?=\d{3}(?!\d))/g, "$1");
}

/** Teikums runā par šo kritumu: zemākais rādījums (vai starpība km) kopā ar krituma vārdu. */
export function sentenceIsAboutSmallDrop(sentence: string, drops: readonly SmallOdometerDrop[]): boolean {
  if (!DROP_WORD_RE.test(sentence)) return false;
  const f = flat(sentence);
  return drops.some(
    (d) => kmRe(d.km).test(f) || new RegExp(`(?<!\\d)(?:${d.dropKm}|${Math.round(d.dropKm / 10) * 10})\\s*km`).test(f),
  );
}

function sentencesOf(p: string): string[] {
  return p
    .split(/(?<=[.!?…])\s+(?=[\p{Lu}„"«(\d])/u)
    .map((x) => x.trim())
    .filter(Boolean);
}

/**
 * Pēc AI: modeļa teikumi par sīko kritumu (un to turpinājums «Starpība ir neliela … korekcija») ārā. `insert` -
 * nobraukuma laukā to vietā kanons vienreiz (ja to nebija - beigās); kopsavilkumā un riskos nepiemin.
 * `keep` - ar roku rakstīts teksts, to neaiztiek.
 */
export function enforceSmallOdometerDropText(
  text: string,
  drops: readonly SmallOdometerDrop[],
  opts: { insert: boolean; keep?: string },
): string {
  if (!text?.trim() || drops.length === 0) return text;
  const canon = smallOdometerDropSentenceLv(drops);
  const keep = opts.keep ?? "";
  let placed = opts.insert && text.includes(canon);
  const out: string[] = [];
  for (const para of text.replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    // Kanons var saturēt «. gada» u.tml. - to teikumu dalītājs neskar, jo kanonu izņem kā veselu.
    const parts = opts.insert ? para.split(canon) : [para];
    let touched = false;
    const cleaned = parts.map((part) => {
      let drop = false;
      const lines = part.split("\n").map((line) => {
        const ss: string[] = [];
        for (const s of sentencesOf(line)) {
          if (keep && keep.includes(s)) {
            drop = false;
            ss.push(s);
          } else if (sentenceIsAboutSmallDrop(s, drops)) {
            drop = true;
            touched = true;
            if (opts.insert && !placed) {
              placed = true;
              ss.push(canon);
            }
          } else if (drop && FOLLOWUP_RE.test(s)) {
            touched = true;
          } else {
            drop = false;
            ss.push(s);
          }
        }
        return ss.join(" ");
      });
      return lines;
    });
    if (!touched) {
      out.push(para);
      continue;
    }
    const lines = cleaned.map((l) => l.filter(Boolean).join("\n")).join(` ${canon} `).trim().split("\n");
    // Virsraksts, zem kura nekas nepalika.
    if (para.includes("\n") && lines.length === 1 && !/[.!?…]$/.test(lines[0]!)) continue;
    // Virsraksts «Nesakritība 2019. gadā» virs neitrāla teikuma būtu pretruna.
    if (lines.length === 2 && lines[1]!.startsWith(canon) && /nesakrit|neatbilst|anomāl|korekcij|manipul|kritum/iu.test(lines[0]!)) {
      lines[0] = "Neliela starpība ierakstos";
    }
    const joined = lines.join("\n").trim();
    if (joined) out.push(joined);
  }
  if (opts.insert && !placed && !keep) out.push(canon);
  return out.join("\n\n").trim() || text;
}

/** Sīkais kritums nosaukts par korekciju / manipulāciju (bez nolieguma). */
export function findSmallDropCalledCorrection(text: string, drops: readonly SmallOdometerDrop[]): string | null {
  if (drops.length === 0) return null;
  for (const line of (text ?? "").split("\n")) {
    const ss = sentencesOf(line);
    for (let i = 0; i < ss.length; i++) {
      const s = ss[i]!;
      const about = sentenceIsAboutSmallDrop(s, drops) || (FOLLOWUP_RE.test(s) && i > 0 && sentenceIsAboutSmallDrop(ss[i - 1]!, drops));
      if (about && CORRECTION_RE.test(s) && !NEGATED_RE.test(s)) return s;
    }
  }
  return null;
}

/** Avotu komentāri: tikai apgalvojums par korekciju ārā; neitrāla pieminēšana paliek. */
export function stripSmallDropCorrectionClaims(text: string, drops: readonly SmallOdometerDrop[], keep = ""): string {
  let out = text;
  for (let i = 0; i < 5; i++) {
    const s = findSmallDropCalledCorrection(out, drops);
    if (!s || (keep && keep.includes(s))) break;
    const next = out.replace(s, "").replace(/[ \t]{2,}/g, " ").replace(/[ \t]+\n/g, "\n").trim();
    if (!next) break;
    out = next;
  }
  return out;
}
