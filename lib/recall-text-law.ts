/**
 * LIKUMS (Nils 01.01.2027): ražotāja atsaukumus (recalls) neraksta nekur - dati par tiem ir kļūdaini un ne par Eiropu.
 * Vienīgā vieta ir oficiālā dīlera dati par šo konkrēto auto (kampaņas dīlera servisa vēsturē un dīlera komentāros).
 *
 * Šeit ir attīrīšana PĒC AI (un pēc avotu atskaišu nolasīšanas), LV / EN / DE / RU:
 * - `synthesis` (riski, kopsavilkums, klātiene, portrets): viss par atsaukumiem ārā, arī sadaļa ar virsrakstu;
 * - `third_party` (CARFAX, carVertical, CC-VIN, Finnik u.c. komentāri): paliek tikai veikts servisa darbs ar datumu
 *   vai nobraukumu - tas ir fakts par šo auto, un nobraukuma ierakstus nezaudējam;
 * - dīlera laukus (`auto_records`, `oneauto`) šis kods neaiztiek.
 *
 * `keep` - ar roku rakstīts teksts: tā teikumus nemaina. Tīrs fails (klients + serveris), idempotents.
 */
import { splitIntoSentences } from "@/lib/lv-sentences";

export type RecallTextMode = "synthesis" | "third_party";

/** Līdz 01.01.2027 kods klātienes laukā pats ielika šo teikumu - ģenerējot no jauna, tas nav operatora teksts. */
const OLD_CODE_SENTENCE = "Rekomendējam pie oficiālā dīlera pēc VIN pārbaudīt, vai automašīnai nav neizpildītu atsaukumu kampaņu.";

/** Atsaukumu vārdi bez kampaņām (ne «atsauksme», ne «отзывы» par pārdevēju). */
const TOPIC = String.raw`(?<!\p{L})(?:atsaukum\p{L}*|recall(?:s|ed)?(?!\p{L})|r(?:ü|ue|u)ckruf\p{L}*|отзывн\p{L}*|отозван\p{L}*|safety\s*gate|rapex|(?:atsaukšanas|tehnisk\p{L}*)\s+kampaņ\p{L}*|(?:field|service)\s+(?:campaign|action)s?|(?:technische|service|feld)[\s-]*aktion\p{L}*|отзыв(?:ы|ов|а|ам|е)?\s+(?:производител|завод|автомобил)\p{L}*|terugroep\p{L}*)|(?<![\p{L}\p{N}])(?:KBA|NHTSA|VOSA)(?![\p{L}\p{N}])`;
/** Dīlera / ražotāja kampaņas: ārpus dīlera sadaļas tās neatkārto. */
const CAMPAIGN = String.raw`(?<!\p{L})(?:kampaņ|campaign|kampagne|кампани)\p{L}*`;
export const RECALL_TOPIC_RE = new RegExp(TOPIC, "iu");
const RECALL_OR_CAMPAIGN_RE = new RegExp(`${TOPIC}|${CAMPAIGN}`, "iu");

/** Datums / gads / nobraukums teikumā. */
const DATED_RE = /(?<!\d)(?:19|20)\d{2}(?!\d)|\d\s*(?:km|км)(?!\p{L})/iu;
/** Darbs ir veikts (ne «izsludināts», ne «jāveic»). */
const WORK_DONE_RE =
  /(?<!\p{L})(?:veikt[sai]?|veikti|veiktas|izpildīt\p{L}*|nomainīt\p{L}*|remontēt\p{L}*|labot\p{L}*|salabot\p{L}*|pabeigt\p{L}*|completed|performed|repaired|replaced|serviced|durchgeführt|erledigt|ersetzt|repariert|выполнен\p{L}*|заменен\p{L}*|заменён\p{L}*|проведен\p{L}*|проведён\p{L}*)(?!\p{L})/iu;
/** Noliegums, ieteikums vai modeļa līmenis - nav fakts par šo auto. */
const NOT_A_FACT_RE =
  /(?<!\p{L})(?:nav|netika|neizpildīt\p{L}*|neveikt\p{L}*|ieteicams|iesakām|rekomendējam|jā(?:pārbauda|noskaidro|veic)|modeļ\p{L}*|modelim|not|no|open|should|kein\p{L}*|nicht|offen\p{L}*|nicht|не|нет|рекоменд\p{L}*)(?!\p{L})/iu;

/** Turpinājums bez sava satura («To izpilde šim VIN nav zināma.»), kad iepriekšējais teikums izņemts. */
const FOLLOW_UP_RE =
  /^(?:(?:to|tās|tos|tā|tie|tas|šo|šos|šīs|tādēļ|tāpēc|tomēr|taču)(?!\p{L})(?=.*(?:izpild|attiecinām|attiecas|pēc\s+VIN|dīler|pārstāv))|izpild(?:i|e|es)(?!\p{L}))/iu;

/** «…, un visi atsaukumi ir izpildīti»: patstāvīgs pirmais teikuma posms paliek. */
const CLAUSE_RE = /,\s+(?=(?:un|bet|taču|savukārt|turklāt|kā\s+arī)\s)|;\s+/u;
const DEPENDENT_START_RE = /^(?:ja|lai|kaut|lai\s+gan|tā\s+kā|kamēr|kad|to|tās|tā|tos|tie|tāpēc|tādēļ|kas|kur\p{L}*)(?!\p{L})/iu;
/** «zādzības, norakstīšanas un atsaukumu ieraksti» nav droši griežams; «…, zādzības un atsaukumi.» - ir. */
const LIST_LAST_RE = new RegExp(
  String.raw`\s+(?:un|vai|kā\s+arī)\s+(?:(?:neizpildīt|atvērt|ražotāja|rūpnīc|servisa)\p{L}*\s+)*(?:atsaukum\p{L}*(?:\s+kampaņ\p{L}*)?|kampaņ\p{L}*)(?=\s*[.!?;:,)]|\s*$)`,
  "giu",
);
const LIST_MIDDLE_RE = new RegExp(
  String.raw`,\s+(?:(?:neizpildīt|atvērt|ražotāja|rūpnīc|servisa)\p{L}*\s+)*(?:atsaukum\p{L}*(?:\s+kampaņ\p{L}*)?|kampaņ\p{L}*)(?=\s*,|\s+(?:un|vai)\s)`,
  "giu",
);

const words = (s: string): number => s.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
const upperFirst = (s: string): string => s.replace(/\p{L}/u, (c) => c.toUpperCase());

/** Uzskaitījumā izņem tikai atsaukumus un atjauno saikli: «A, B un atsaukumi» -> «A un B». */
function trimListItem(s: string): string {
  const middle = s.replace(LIST_MIDDLE_RE, "");
  return middle.replace(LIST_LAST_RE, (m, at: number, all: string) => {
    // Pirms saikļa jābūt uzskaitījumam ar komatu - tad pēdējais komats kļūst par saikli.
    return all.slice(0, at).includes(",") ? "\u0001" : "";
  }).replace(/^([^\u0001]*),\s+([^,\u0001]{1,60})\u0001/u, "$1 un $2").replace(/\u0001/gu, "");
}

/** Teikums bez atsaukumiem; "" - teikums jāizmet. */
function cleanSentence(s: string, re: RegExp, mode: RecallTextMode): string {
  if (!re.test(s)) return s;
  if (mode === "third_party" && DATED_RE.test(s) && WORK_DONE_RE.test(s) && !NOT_A_FACT_RE.test(s)) return s;
  const listed = trimListItem(s);
  if (listed !== s && !re.test(listed) && words(listed) >= 3) return listed;
  const clauses = s.trim().split(CLAUSE_RE);
  if (clauses.length > 1 && !DEPENDENT_START_RE.test(s.trim())) {
    const kept = clauses.filter((c) => !re.test(c));
    const bare = kept.map((c) => c.replace(/^(?:un|bet|taču|savukārt|turklāt|kā\s+arī)\s+/iu, ""));
    if (bare.length > 0 && bare.every((c) => words(c) >= 4 && !DEPENDENT_START_RE.test(c))) {
      const body = kept.join(", ").replace(/^(?:un|bet|taču|savukārt|turklāt|kā\s+arī)\s+/iu, "").trim();
      return `${upperFirst(body).replace(/[\s,;]+$/u, "").replace(/([^.!?…])$/u, "$1.")}${/\s$/u.test(s) ? " " : ""}`;
    }
  }
  return "";
}

const headingText = (line: string): string => line.replace(/<[^>]+>|\*\*|^#+\s*|^[-•*]\s+/gu, "").trim();
function isHeadingLine(line: string): boolean {
  const t = headingText(line);
  return t.length > 0 && t.length <= 90 && !/[.!?…]$/u.test(t) && !/:\s*\S/u.test(t) && !/^\s*[-•*]\s/u.test(line);
}

/** Attīra tekstu no ražotāja atsaukumiem. Teksts bez šīs tēmas atgriežas nemainīts. */
export function stripRecallText(text: string, mode: RecallTextMode, keep = ""): string {
  const re = mode === "synthesis" ? RECALL_OR_CAMPAIGN_RE : RECALL_TOPIC_RE;
  if (!text?.trim() || !re.test(text)) return text;
  const kept = (s: string) => Boolean(keep) && s !== OLD_CODE_SENTENCE && keep.includes(s);

  const out: string[] = [];
  /** Atvērta atsaukumu sadaļa: tās rindkopas izmet līdz nākamajam virsrakstam. */
  let inRecallSection = false;
  for (const para of text.replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    const lines = para.split("\n");
    const result: string[] = [];
    let changed = false;
    let pendingHeading = false;
    lines.forEach((line, i) => {
      const next = lines[i + 1];
      // Virsraksts: pirmā rinda rindkopā vai rinda, aiz kuras seko teksts (ne uzskaitījuma punkts).
      if (isHeadingLine(line) && (i === 0 || (next !== undefined && !isHeadingLine(next)))) {
        const h = headingText(line);
        const purelyRecall = re.test(h) && !kept(h) && trimListItem(h) === h;
        inRecallSection = purelyRecall;
        if (purelyRecall) {
          changed = true;
          return;
        }
        if (re.test(h) && !kept(h)) {
          changed = true;
          result.push(trimListItem(line));
        } else result.push(line);
        pendingHeading = true;
        return;
      }
      if (!line.trim()) {
        result.push(line);
        return;
      }
      let dropped = inRecallSection;
      const cleaned = splitIntoSentences(line)
        .map((s) => {
          const t = s.trim();
          if (!t || kept(t)) {
            dropped = dropped && !t;
            return s;
          }
          // Sadaļā par atsaukumiem paliek tikai operatora teikumi un (avotu komentāros) servisa fakti.
          const next = inRecallSection && !(mode === "third_party" && DATED_RE.test(t) && WORK_DONE_RE.test(t) && !NOT_A_FACT_RE.test(t))
            ? ""
            : dropped && FOLLOW_UP_RE.test(t)
              ? ""
              : cleanSentence(s, re, mode);
          dropped = next === "";
          return next;
        })
        .join("");
      if (cleaned === line) {
        result.push(line);
        pendingHeading = false;
        return;
      }
      changed = true;
      const tidy = cleaned.replace(/[ \t]{2,}/g, " ").trim();
      if (/[\p{L}\p{N}]/u.test(headingText(tidy))) {
        result.push(tidy);
        pendingHeading = false;
      } else if (pendingHeading && (next === undefined || isHeadingLine(next))) {
        // Zem virsraksta nekas nepalika - arī virsrakstu ārā.
        result.pop();
        pendingHeading = false;
      }
    });
    const joined = changed ? result.join("\n").trim() : para;
    if (joined.trim()) out.push(joined);
  }
  return out.join("\n\n");
}

/** Pirms PDF (tikai brīdinājums): teikumi par atsaukumiem laukā, kur tiem nav vietas. */
export function findRecallSentences(text: string, mode: RecallTextMode): string[] {
  const re = mode === "synthesis" ? RECALL_OR_CAMPAIGN_RE : RECALL_TOPIC_RE;
  return (text ?? "")
    .split("\n")
    .flatMap((line) => splitIntoSentences(line))
    .map((s) => s.trim())
    .filter((s) => s && re.test(s) && cleanSentence(s, re, mode) !== s);
}

const SERVICE_WORK_RE = /(?<!\p{L})(?:darb(?:i|s|u)|remont\p{L}*|servis\p{L}*|apkop\p{L}*|nomaiņ\p{L}*|repair\p{L}*|service[ds]?)(?!\p{L})/iu;

/**
 * Avota rinda ir paziņojums par atsaukumu («Ražotāja atsaukums», «Open recall»), ne veikts darbs. Veikts atsaukuma
 * remonts («ražotāja atsaukuma darbi», «Recall performed») ir šī auto servisa fakts un paliek.
 */
export function isRecallNotice(text: string): boolean {
  return RECALL_TOPIC_RE.test(text) && !WORK_DONE_RE.test(text) && !SERVICE_WORK_RE.test(text);
}

/** Notikumu rindas bez atsaukumu paziņojumiem; rinda ar odometru paliek kā nobraukuma rādījums. */
export function withoutRecallNotices<T extends { description: string; odometer?: string }>(rows: readonly T[]): T[] {
  return rows.flatMap((r) => {
    if (!isRecallNotice(r.description ?? "")) return [r];
    return (r.odometer ?? "").trim() ? [{ ...r, description: "Odometra rādījums" }] : [];
  });
}
