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

/** Nobraukuma rādījums («140 242 km», ne «pēc 200 km»). */
const KM_READING_RE = /(?<!\d)\d{1,3}(?:[\s .]\d{3})+\s*(?:km|км)(?!\p{L})|(?<!\d)\d{4,6}\s*(?:km|км)(?!\p{L})/iu;
/** Reģistra fakts par zādzību, ķīlu, negadījumu vai norakstīšanu: to nezaudē arī tad, ja teikumu nevar droši pārveidot. */
const REGISTRY_TOPIC_RE =
  /(?<!\p{L})(?:zādzīb|zagt|nozagt|incident|ķīl|ieķīlā|aizlieg|negadījum|avārij|norakst|bojāej|zaudējum|odometr|stolen|theft|lien|pledge|accident|write-off|total\s+loss|diebstahl|gestohlen|unfall|totalschaden|pfand|угон|угнан|залог|дтп|авари|списан)\p{L}*/iu;
const REGISTRY_RECORD_RE =
  /(?<!\p{L})(?:ierakst|reģistr|datubāz|fiksē|konstatē|atrast|uzrād|saraks|datos|statuss|record|database|register|registr|found|eintr|datenbank|запис|реестр|баз|найден)\p{L}*/iu;
const holdsRegistryFact = (s: string): boolean => REGISTRY_TOPIC_RE.test(s) && REGISTRY_RECORD_RE.test(s);

/**
 * Turpinājums bez sava fakta («To izpilde šim VIN nav zināma.», «Statusu ieteicams pārbaudīt pie dīlera pēc VIN.»,
 * «Tas nav apstiprinājums, ka ...»): krīt ārā tikai kopā ar izņemto teikumu vai zem tīra atsaukumu virsraksta.
 */
const STATUS_ONLY_RE =
  /(?<!\p{L})(?:izpild(?:i|e|es|es\s+(?:status|fakt)\p{L}*)|(?:faktisk|aktuāl)\p{L}*\s+status\p{L}*|status(?:s|u|a)?)(?!\p{L})(?=.*(?:nav|iespējams|ieteicams|jā(?:pārbauda|noskaidro|precizē)|var\s+noskaidrot|nepieciešams))/iu;
const FOLLOW_UP_RES: readonly RegExp[] = [
  /^(?:to|tās|tos|tā|tie|tas|šo|šos|šīs|tādēļ|tāpēc|tomēr|taču)(?!\p{L})(?=.*(?:izpild|attiecinām|attiecas|pēc\s+VIN|dīler|pārstāv))/iu,
  STATUS_ONLY_RE,
  /(?<!\p{L})pie\s+(?:\p{L}+\s+){0,2}(?:dīlera|pārstāvja|servisa)(?!\p{L}).*(?:pēc\s+(?:VIN|šasijas)|noskaidro|pārbaud|precizē)|(?:noskaidro|pārbaud|precizē)\p{L}*\s+pie\s+(?:\p{L}+\s+){0,2}(?:dīlera|pārstāvja)(?!\p{L})/iu,
  /^nav\s+(?:datu|informācijas|zināms),?\s+(?:vai|par)(?!\p{L})/iu,
  /^(?:tas|tie|šie|šis)\s+(?:nav|nepierāda|neapstiprina)(?!\p{L}).*(?:apstiprin|pierād|izpild|veikt)/iu,
  /^(?:šo|šos|šādu|šādus)\s+(?:darb|remont|nomaiņ)\p{L}*.*bez\s*maksas/iu,
  /dīlera\s+(?:\p{L}+\s+){0,3}(?:datos|vēsturē).*(?:šī|šo|darba|mezgla)(?!\p{L}).*(?:izpild|maiņ|veikt)/iu,
  /^(?:it|this|these|that|they)(?!\p{L}).*(?:dealer|VIN|completed|free\s+of\s+charge)/iu,
];
const isFollowUp = (s: string): boolean => !KM_READING_RE.test(s) && !holdsRegistryFact(s) && FOLLOW_UP_RES.some((r) => r.test(s));
/** Zem tīra atsaukumu virsraksta: kampaņas apraksts par modeli vai fragments bez izteicēja, ne fakts par šo auto. */
const RECALL_DETAIL_RE = /(?<!\p{L})(?:šim\s+(?:modelim|dzinējam)|modeļiem|varētu\s+attiekties|ražot(?:i|as|iem)\s+no|būve|šāds\s+defekts|aizdegšanās|ugunsbīstam\p{L}*)(?!\p{L})/iu;

/** «…, un visi atsaukumi ir izpildīti»: patstāvīgs pirmais teikuma posms paliek. */
const CLAUSE_RE = /,\s+(?=(?:un|bet|taču|savukārt|turklāt|kā\s+arī)\s)|;\s+|\s+(?=un\s+(?:noskaidrot|pie\s+(?:\p{L}+\s+){0,3}(?:dīlera|pārstāvja))(?!\p{L}))/u;
const DEPENDENT_START_RE = /^(?:ja|lai|kaut|lai\s+gan|tā\s+kā|kamēr|kad|to|tās|tā|tos|tie|tāpēc|tādēļ|pārējie|pārējās|ne\p{L}+(?:a|o)|kas|kur\p{L}*)(?!\p{L})/iu;
/** Atsaukumi kā uzskaitījuma loceklis: «ražotāja atsaukumi», «neizpildītu atsaukumu kampaņas». */
const ITEM = String.raw`(?:(?:neizpildīt|nepabeigt|atvērt|aktīv|aktuāl|iespējam|potenciāl|vēsturisk|ražotāj|rūpnīc|servis|drošīb|oficiāl|tehnisk)\p{L}*\s+)*(?:atsaukum\p{L}*(?:\s+kampaņ\p{L}*)?|kampaņ\p{L}*)(?!\p{L})`;
const CONJ = String.raw`(?:un|vai|kā\s+arī|ne)`;
/** Atsaukumu locekļa paša vārds aiz tā: «reģistros un atsaukumu datubāzēs», «maiņa vai kampaņas izpilde» - griežams kopā. */
const PLACE = String.raw`(?:reģistr|datubāz|sarakst|sadaļ)\p{L}*`;
const PLACE_RE = new RegExp(String.raw`^\s+${PLACE}`, "iu");
const ENDS_WITH_PLACE_RE = new RegExp(String.raw`(?<!\p{L})${PLACE}$`, "iu");
const LOCATIVE_RE = /\p{L}(?:os|ēs|ās|īs)$/u;
const OWN_HEAD = String.raw`(?:\s+(?:izpild(?:e|i|es|ei)(?:\s+statuss?u?)?|statuss|statusu))?(?!\p{L})`;
/** Atsaukuma kods aiz tā («P9327», «(21V00D)»). */
const CODE_RE = /^\s+\(?(?=[A-Z-]*\d)[A-Z\d][A-Z\d./-]{3,}\)?/u;
/** Aiz šiem vārdiem sākas jauns teikuma posms, ne uzskaitījuma loceklis. */
const CLAUSE_START = String.raw`(?:kas|kur\p{L}*|vai|ka|lai|jo|ja|kā|ko|bet|taču|tomēr|savukārt|tādēļ|tāpēc|to|tās|tā|tie|visi|visas|nav|ir|jau)(?!\p{L})`;
const ITEM_MIDDLE_RE = new RegExp(String.raw`,\s+${ITEM}(?=\s*,|\s+${CONJ}\s)`, "giu");
const ITEM_LAST_RE = new RegExp(String.raw`(?:(?<!,)\s+(un|vai|ne)|,?\s+(kā\s+arī))\s+(?:par\s+)?${ITEM}${OWN_HEAD}`, "iu");
const ITEM_FIRST_RE = new RegExp(
  String.raw`(^|(?<!\p{L}(?:a|u|ā|o|as|es))\s)${ITEM}${OWN_HEAD}(?:,\s+(?!${CLAUSE_START})(?=\p{L}+(?:\s+\p{L}+){0,2}(?:,|\s+${CONJ}\s))|\s+(${CONJ})\s+(?!${CLAUSE_START}|(?:no|pie|ar|par|pēc|uz|noskaidro\p{L}*|pārbaud\p{L}*)(?!\p{L})))`,
  "iu",
);
/** Izteicējs: bez tā atlikušais posms nav teikums. */
const PREDICATE_RE =
  /(?<!\p{L})(?:ir|nav|bija|būs|būtu|var|varētu|vajag|vajadzētu|nedrīkst|ieteicams|iesakām|rekomendējam|vērts|vēlams|obligāti|tiek|tika|netika|jā\p{L}{4,}|(?:uz|ne|neuz|at|pa|ap)?(?:rāda|rādās|parādās|neparādās|apstiprina|liecina|norāda|papildina|sniedz|ļauj|satur|attiecas|atbilst|beidzas)|\p{L}{3,}(?:ēt|āt|īt|ot)|veikt[sai]s?|izietas?|izlaidis|fiksēt[sai]s?|reģistrēt[sai]s?|beigusies|is|are|was|were|has|have|ist|sind|wurde\p{L}*|hat)(?!\p{L})/iu;

const words = (s: string): number => s.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
const upperFirst = (s: string): string => s.replace(/^(\s*(?:<[^>]+>)*)(\p{L})/u, (_, a: string, c: string) => a + c.toUpperCase());

/** «A, B [vai atsaukumi]»: pēc pēdējā locekļa izņemšanas uzskaitījuma pēdējais komats kļūst par saikli - «A vai B». */
function joinLastItem(s: string, conj: string): string {
  const comma = s.lastIndexOf(", ");
  const item = comma >= 0 ? s.slice(comma + 2) : "";
  if (comma < 0 || item.length > 70 || /(?<!\p{L})(?:un|vai|kā|ka|kas|ko|kur|lai|ja|jo|bet|taču|savukārt|tomēr|nav|ir)(?!\p{L})/iu.test(item)) return s;
  return `${s.slice(0, comma)} ${conj} ${item}`;
}

/** Uzskaitījumā izņem tikai atsaukumus un atjauno saikli: «A, B un atsaukumi» -> «A un B». */
function trimListItem(s: string): string {
  let t = s.replace(ITEM_MIDDLE_RE, "");
  const last = ITEM_LAST_RE.exec(t);
  // «tehnisko vai drošības atsaukumu»: palicis īpašības vārds bez sava vārda - šādi nedala.
  if (last && /\p{L}o$/u.test(t.slice(0, last.index))) return s;
  if (last) {
    let before = t.slice(0, last.index);
    let after = t.slice(last.index + last[0].length).replace(CODE_RE, "");
    if (LOCATIVE_RE.test(before) || ENDS_WITH_PLACE_RE.test(before)) after = after.replace(PLACE_RE, "");
    before = joinLastItem(before, last[1] ?? "un");
    // «zādzības atzīmes vai atsaukumi nav fiksēti»: izteicējs saskan ar palikušo vārdu.
    if (/(?:atsaukumi|kampaņas)$/iu.test(last[0])) {
      const fem = /\p{L}(?:as|es)$/u.test(before) && !/\p{L}i(?=,|\s+(?:un|vai)\s)/u.test(before);
      const masc = /\p{L}i$/u.test(before);
      after = after.replace(/((?:nav|ir|netika|tika)(?:\s+\p{L}+)?\s+\p{L}{3,}t)(i|as)(?!\p{L})/u, (m, a: string, e: string) => (fem ? `${a}as` : masc ? `${a}i` : `${a}${e}`));
    }
    t = before + after;
  } else {
    t = t.replace(ITEM_FIRST_RE, (_, lead: string, conj: string | undefined, at: number, all: string) =>
      conj && all[at - 1] === "," ? `\u0001${conj} ` : lead,
    ).replace(/,\u0001/u, " ");
  }
  return t === s ? s : /^\s*\p{Lu}/u.test(s) ? upperFirst(t) : t;
}

/** Avotu komentārā: veikts darbs ar datumu / nobraukumu vai ieraksts ar odometra rādījumu - fakts par šo auto. */
const isServiceFact = (s: string, mode: RecallTextMode): boolean =>
  mode === "third_party" && ((DATED_RE.test(s) && WORK_DONE_RE.test(s)) || KM_READING_RE.test(s)) && !NOT_A_FACT_RE.test(s);

/** Teikums bez atsaukumiem; "" - teikums jāizmet. */
function cleanSentence(s: string, re: RegExp, mode: RecallTextMode): string {
  if (!re.test(s)) return s;
  if (isServiceFact(s, mode)) return s;
  const listed = trimListItem(s);
  if (listed !== s && !re.test(listed) && words(listed) >= 3) return STATUS_ONLY_RE.test(listed) && isFollowUp(listed) ? "" : listed;
  const clauses = s.trim().split(CLAUSE_RE);
  if (clauses.length > 1 && !DEPENDENT_START_RE.test(s.trim())) {
    const kept = clauses.map((c) => (re.test(c) ? trimListItem(c) : c)).filter((c) => !re.test(c));
    const bare = kept.map((c) => c.replace(/^(?:un|bet|taču|savukārt|turklāt|kā\s+arī)\s+/iu, ""));
    if (bare.length > 0 && bare.every((c) => words(c) >= 3 && PREDICATE_RE.test(c) && !DEPENDENT_START_RE.test(c))) {
      const cutAfterUn = kept.length === 1 && /^\s+un\s/u.test(s.trim().slice(kept[0]!.length));
      const body = (cutAfterUn ? joinLastItem(kept[0]!, "un") : kept.join(", ")).replace(/^(?:un|bet|taču|savukārt|turklāt|kā\s+arī)\s+/iu, "").trim();
      return `${upperFirst(body).replace(/[\s,;]+$/u, "").replace(/([^.!?…])$/u, "$1.")}${/\s$/u.test(s) ? " " : ""}`;
    }
  }
  // «Lai gan informācija par atsaukumiem ir pozitīva, šis avots ...»: pieļāvuma posms krīt, galvenais paliek.
  const concession = /^\s*(?:lai|kaut)\s+gan\s+([^,]*),\s+([\s\S]*)$/iu.exec(s);
  if (concession && re.test(concession[1]!) && !re.test(concession[2]!) && !/^(?:arī|tomēr)\s/iu.test(concession[2]!) && PREDICATE_RE.test(concession[2]!)) return upperFirst(concession[2]!);
  // Droši pārveidot nevar, bet teikumā ir reģistra fakts: labāk atstāt (pirms PDF par to ir brīdinājums) nekā zaudēt.
  return holdsRegistryFact(s) ? s : "";
}

/** Virsraksts bez atsaukumiem: «Nobraukuma dati un atsaukuma informācija» -> «Nobraukuma dati»; "" - tīra atsaukumu sadaļa. */
function cleanHeading(raw: string, re: RegExp): string {
  // «EGR dzesētājs (atsaukuma kampaņa)» -> «EGR dzesētājs».
  const h = raw.replace(/\s*\(([^)]*)\)/gu, (m, inner: string) => (re.test(inner) ? "" : m));
  if (!re.test(h)) return h.trim();
  const parts = h.split(/(\s*,\s+|\s+(?:un|vai|kā\s+arī|and|und|и|&|\/)\s+)/iu);
  const items = parts.filter((_, i) => i % 2 === 0);
  const kept = items.filter((p) => !re.test(p) && !/^(?:to|tās|izpild\p{L}*|statuss|pārbaude|informācija|completion|status)(?!\p{L})/iu.test(p.trim()));
  if (kept.length === 0) return "";
  const conj = parts.filter((_, i) => i % 2 === 1).map((c) => c.trim()).filter((c) => c !== ",").pop() ?? "un";
  let out = kept.length > 1 ? `${kept.slice(0, -1).join(", ")} ${conj} ${kept[kept.length - 1]}` : kept[0]!;
  // «Garantijas un atsaukumu statuss»: kopīgais vārds paliek klāt.
  const lastItem = items[items.length - 1]!;
  const head = /\s(statuss|pārbaude|informācija|dati|vēsture)$/iu.exec(lastItem.trim());
  if (head && re.test(lastItem) && /\p{L}(?:u|as|es|āja|ēja|uma)$/u.test(out.trim())) out = `${out.trim()} ${head[1]}`;
  return upperFirst(out.trim());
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
        const mixed = re.test(h) && !kept(h) ? cleanHeading(h, re) : h;
        const purelyRecall = mixed === "";
        inRecallSection = purelyRecall;
        if (purelyRecall) {
          changed = true;
          return;
        }
        if (mixed !== h) changed = true;
        result.push(mixed === h ? line : line.replace(h, mixed));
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
          // Arī zem atsaukumu virsraksta patstāvīgs fakts paliek - izmet tikai turpinājumus un kampaņu aprakstus.
          const next = re.test(t)
            ? cleanSentence(s, re, mode)
            : (dropped || inRecallSection) && isFollowUp(t)
              ? ""
              : inRecallSection && !KM_READING_RE.test(t) && (!/[.!?…]$/u.test(t) || RECALL_DETAIL_RE.test(t))
                ? ""
                : s;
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
    .filter((s) => s && re.test(s) && !isServiceFact(s, mode));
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
