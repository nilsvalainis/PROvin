/**
 * Dīlera darba rindas lasīšana: detaļa + darbība. Vienīgais avots gan PDF «Lielajiem darbiem»
 * (`dealer-major-works.ts`), gan remonta un negadījuma sasaistei (`admin-ai-dealer-incident-link.ts`).
 *
 * Darbs skaitās tikai tad, ja vienā darba daļā ir gan mezgls / virsbūves detaļa, gan remonta darbība
 * (vai rindai ir detaļas numurs). Kopšana, pārbaude, programmēšana, «ieteicams nomainīt» nav darbība;
 * palīgdetaļa (blīve, skrūve, sensors, eņģe, amortizators) nav pats mezgls.
 * Visi šabloni strādā ar `foldDealerWorkText` tekstu (mazie burti, bez diakritikas, ß = ss, oe = o, й = и).
 */
import { foldOilWorkText } from "@/lib/oil-change-intervals";

/** PDF/RAW bieži ieliek `?` vietā `ö/ü/ä`. `?l` = öl. */
export function normalizeBrokenDealerUmlauts(raw: string): string {
  return (raw ?? "").replace(/\?l/gi, "ol").replace(/(\p{L})\?(\p{L})/gu, "$1o$2");
}

function stripDealerTemplateNoise(text: string): string {
  return text
    .replace(/\btj\s*:/gi, " ")
    .replace(/\bsymptom\s*:/gi, " ")
    .replace(/\bdiagnose\s*:/gi, " ")
    .replace(/\baktion\s*:/gi, " ");
}

export function foldDealerWorkText(raw: string): string {
  return foldOilWorkText(stripDealerTemplateNoise(normalizeBrokenDealerUmlauts(raw)));
}

/* ---------- Vārdnīcas ---------- */

const CONJ = String.raw`un|und|and|ar|with|mit|og|och|en|et|oraz|и`;

const GLASS_PART = String.raw`(?:vej)?stikl\p{L}*|windshield|windscreen|window|(?:windschutz|front|heck|seiten|tur|fenster)scheibe\p{L}*|(?<!\p{L})scheibe(?!\p{L})|glass|vindrut\p{L}*|(?:for|bak|side)rude\p{L}*|(?:voor|achter|zij)ruit\p{L}*|pare[\s-]?brise|parabrezza|parabrisas|(?<!\p{L})szyb\p{L}*|(?<!\p{L})стекл(?!опод|оочист|оомыв)\p{L}*`;
const GENERIC_BODY = String.raw`virsbuv\p{L}*|bodywork|(?<!\p{L})body(?!\p{L})|karosser\p{L}*|carrosser\p{L}*|carrozzer\p{L}*|(?<!\p{L})kuzov\p{L}*|nadwozi\p{L}*|кузов\p{L}*`;
const BUMPER = String.raw`bamper\p{L}*|bumper\p{L}*|(?:prieksej|aizmugurej)\p{L}*\s+bufer\p{L}*|stoss(?:stange|fang)\p{L}*|(?:ko|stot)fang[ae]r\p{L}*|pare[\s-]?chocs?|zderzak\p{L}*|paraurti|parachoques|бампер\p{L}*`;
const PANEL_PART = String.raw`${BUMPER}|panel\p{L}*|sparn\p{L}*|(?<!\p{L})(?:front\s+|rear\s+)?wings?(?!\p{L})(?!\s+mirror)|fender\p{L}*|kotflugel\p{L}*|seitenwand\p{L}*|spatbord\p{L}*|skærm\p{L}*|b[lł]otnik\p{L}*|(?<!\p{L})ailes?(?!\p{L})|крыл\p{L}*|durv(?:is|ju|im)(?!\p{L})|(?<!\p{L})doors?(?!\p{L})|(?<!\p{L})(?:fahrer|beifahrer|schiebe|heck)?tur(?:en)?(?!\p{L})|(?<!\p{L})(?:portier|porti[eè]re|drzwi|dorr)\p{L}*|двер\p{L}*|motorhaube\p{L}*|(?<!\p{L})(?:hood|bonnet|motorkap|motorhuv\p{L}*|motorhjelm\p{L}*)(?!\p{L})|(?:dzinej|motor)\p{L}*\s+parseg\p{L}*|kapot\p{L}*|(?<!\p{L})capot(?!\p{L})|(?<!\p{L})cofano(?!\p{L})|капот\p{L}*|tailgate|heckklappe\p{L}*|bagaz\p{L}*\s+(?:nodalijuma\s+)?(?:vak|grid)\p{L}*|slieks\p{L}*|(?<!\p{L})(?:side\s+)?sills?(?!\p{L})|schweller\p{L}*|(?<!\p{L})ark(?:a|as|u)(?!\p{L})|radlauf\p{L}*|quarter|порог\p{L}*|skard\p{L}*|(?<!\p{L})(?:dents?|dellen?|bul(?:e|er|or))(?!\p{L})|вмятин\p{L}*`;

const PAINT_ACTION = String.raw`parkras\p{L}*|(?<!\p{L})kraso(?!jum)\p{L}*|lackier\p{L}*|lakier\p{L}*|lakk?er(?:t|et|ing)\p{L}*|repaint\p{L}*|respray\p{L}*|paint(?:ed|ing)|refinish\p{L}*|gespoten|spuitwerk|(?:om)?lacker(?:ad|at|ing)\p{L}*|vernicia\p{L}*|(?<!\p{L})peinture|покра(?:с|ш)\p{L}*|окра(?:с|ш)\p{L}*`;
const FIX_ACTION = String.raw`remont\p{L}*|salabo\p{L}*|taisno\p{L}*|iztaisno\p{L}*|izlidzin\p{L}*|metina\p{L}*|skard\p{L}*\s+darb\p{L}*|instand(?:ge)?setz\p{L}*|uberhol\p{L}*|\p{L}*repar\p{L}*|\p{L}*arbeiten|(?:aus|ge|ausge)beul\p{L}*|gerichtet|richten|behoben|beseitigt|dellen?\s+entfernt|repair\p{L}*|(?<!\p{L})rep\.|overhaul\p{L}*|rebuil[dt]|recondition\p{L}*|straighten\p{L}*|panel\s+beat\p{L}*|(?<!\p{L})weld\p{L}*|dent\s+remov(?:al|ed)|body\s*shop|(?<!\p{L})body\s+work(?!\s+(?:check|insp|clean))|riparaz\p{L}*|riparat\p{L}*|\p{L}*herstel(?:d|ling|len)?(?!\p{L})|uppriktning|napraw\p{L}*|ремонт\p{L}*|отремонт\p{L}*|gereviseer\p{L}*|рихтов\p{L}*|переборк\p{L}*|кузовн\p{L}*\s+работ\p{L}*`;
const REPLACE_ACTION = String.raw`nomain\p{L}*|aizvieto\p{L}*|(?<!\p{L})main(?:a|as|u|it|its|ita|iti|itas)(?!\p{L})|ersetz\p{L}*|(?<!\p{L})ersatz(?!\p{L})|erneuer\p{L}*|\p{L}*(?:tausch|wechsel)\p{L}*|motorersatz|getriebeersatz|replac\p{L}*|renew\p{L}*|exchang\p{L}*|swapp\p{L}*|(?<!\p{L})changed?(?!\p{L})|rempla\p{L}*|(?<!\p{L})changement|(?<!\p{L})echange\p{L}*|sostitu\p{L}*|reempla\p{L}*|sustitu\p{L}*|cambiat\p{L}*|vervang\p{L}*|(?<!\p{L})(?:ut)?byt(?:e|t|ta|te|tt|ts)(?!\p{L})|(?:motor|kopplings|kamrems|kamkedje|vaxellads|turbo|vattenpumps|vindrute)byte|(?:ud)?skift(?:e|et|es|ning)(?!\p{L})|\p{L}*udskift\p{L}*|wymian\p{L}*|wymien\p{L}*|zamena|замен\p{L}*`;
const REPAIR_ACTION = `${PAINT_ACTION}|${FIX_ACTION}|${REPLACE_ACTION}`;

/** Kopšana, pārbaude, eļļošana, programmēšana - pati par sevi nav remonts. */
const CARE = String.raw`mazga\p{L}*|tiri\p{L}*|notiri\p{L}*|pule\p{L}*|vasko\p{L}*|kopsan\p{L}*|apkop\p{L}*|parbaud\p{L}*|apskat\p{L}*|kontrol\p{L}*|mering\p{L}*|merisan\p{L}*|ello\p{L}*|ieello\p{L}*|smere\p{L}*|pretkoroz\p{L}*|konserv\p{L}*|wasch\p{L}*|gewasch\p{L}*|\p{L}*wasche(?!\p{L})|reinig\p{L}*|gereinigt|polier\p{L}*|pflege\p{L}*|\p{L}*pruf\p{L}*|geschmiert|\p{L}*schmier\p{L}*|gefettet|fetten|inspe[ck]t\p{L}*|(?<!\p{L})check\p{L}*|wash\p{L}*|clean\p{L}*|polish\p{L}*|wax\p{L}*|lubric\p{L}*|valet\p{L}*|protect\p{L}*|lavage|nettoy\p{L}*|graissage|vask\p{L}*|bilvask|tvatt\p{L}*|smorj\p{L}*|wassen|\p{L}*diagnos\p{L}*|fehlersuche|programm\p{L}*|codier\p{L}*|kodesan\p{L}*|kalibr\p{L}*|calibr\p{L}*|adaptac\p{L}*|adaptation|eingestellt|einstellen|adjusted|regulesan\p{L}*|przeglad|sprawdz\p{L}*|мо[ий]к\p{L}*|проверк\p{L}*|смазк\p{L}*|полиров\p{L}*|диагност\p{L}*|осмотр\p{L}*`;

/** Ieteikts, plānots, noraidīts vai «ja nepieciešams» - darbs nav veikts. */
const NOT_DONE_RE =
  /empfohlen|empfehl\p{L}*|recommend\p{L}*|(?<!\p{L})advis\p{L}*|ieteic\p{L}*|ieteikt\p{L}*|рекоменд\p{L}*|(?<!\p{L})fallig|nachste[rsn]?(?!\p{L})|(?<!\p{L})next(?!\p{L})|(?<!\p{L})due(?!\s+to)(?!\p{L})|nakam\p{L}*|nepieciesam(?:a|s|i|o|as)(?!\p{L})|vajadzig\p{L}*|(?<!\p{L})(?:needed|required|necessary)(?!\p{L})|(?<!\p{L})ggf|bei\s+bedarf|falls\s+notig|pec\s+(?:vajadzib|nepieciesamib)\p{L}*|при\s+необходимости|(?<!\p{L})не\s+(?:замен|ремонт|требу)\p{L}*|(?<!\p{L})nicht\s+(?:ersetzt|erneuert|getauscht|gewechselt|repariert|durchgefuhrt|notwendig|erforderlich|notig)|(?<!\p{L})not\s+(?:replaced|changed|repaired|done|performed)|(?<!\p{L})nav\s+(?:veikt|nomain|mainit|remont)\p{L}*|abgelehnt|declined|atteic\p{L}*|geplant|planned|planot\p{L}*\s+(?:no)?main\p{L}*|kostenvoranschlag|\btames?\b|\bquote\b|\bestimate\b/u;

/** Sīkā detaļa / palīgdetaļa, kas nav pats mezgls vai panelis (LV/EN/SV: nosaukums pirms tās, FR/IT/RU: aiz tās). */
const SMALL_PART = String.raw`remonta\s+komplekt\p{L}*|(?:repair|gasket|seal|mounting|fitting)\s+kits?|reparatursatz|sik\p{L}*\s+detal\p{L}*(?:\s+komplekt\p{L}*)?|montazas\s+komplekt\p{L}*|ремкомплект\p{L}*|(?:anbau|montage|dicht)satz|small\s+parts?|sledz\p{L}*|(?<!\p{L})(?:switch|cable|bolt|screw|nut|clip|clamp|bracket|mount|mounting|support|gasket|hose|pipe|line|connector|sensor|bearing|bush|bushing|cover|lever|selector|solenoid|actuator|pan|sump|plug|relay|fuse|harness|insulation|lubricant)s?(?!\p{L})|(?<!\p{L})seals?(?!\p{L})|(?<!\p{L})blive\p{L}*|blivgum\p{L}*|blivgredzen\p{L}*|blivslegs?\p{L}*|\p{L}*dichtung\p{L}*|\p{L}*dichtring\p{L}*|\p{L}*simmerring\p{L}*|pakning\p{L}*|packning\p{L}*|pakking\p{L}*|uszczelk\p{L}*|(?<!\p{L})joints?(?!\p{L})|guarnizion\p{L}*|junta\p{L}*|прокладк\p{L}*|сальник\p{L}*|\p{L}*schlauch\p{L}*|slauten\p{L}*|slang(?:e|en)?(?!\p{L})|durite\p{L}*|шланг\p{L}*|caurul\p{L}*|\p{L}*leitung(?:en)?(?!\p{L})|\p{L}*rohr(?:e|es)?(?!\p{L})|патруб\p{L}*|skruv\p{L}*|\p{L}*schraube\p{L}*|uzgriez\p{L}*|paplaksn\p{L}*|kniede\p{L}*|kniep\p{L}*|skav(?:a|as|u)(?!\p{L})|\p{L}*schelle\p{L}*|\p{L}*halter(?:ung)?\p{L}*|\p{L}*(?<!quer)(?<!schloss)(?<!langs)(?<!end)(?<!front)trager(?!\p{L})|stiprin\p{L}*|kronstein\p{L}*|кронштеин\p{L}*|fiksator\p{L}*|turetaj\p{L}*|balst(?:s|a|i|u)(?!\p{L})|spilven\p{L}*|подушк\p{L}*|\p{L}*(?<!\p{L})lager(?!\p{L})|\p{L}*lager(?:ung)?(?!\p{L})|gultn\p{L}*|подшипник\p{L}*|buks\p{L}*|\p{L}*buchse\p{L}*|\p{L}*sensor\p{L}*|\p{L}*sonde(?!\p{L})|devej\p{L}*|датчик\p{L}*|\p{L}*schalter\p{L}*|\p{L}*kabel\p{L}*|vadu\s+kul\p{L}*|wiring|\p{L}*stellmotor\p{L}*|aktuator\p{L}*|\p{L}*wanne(?!\p{L})|vacin\p{L}*|(?<!\p{L})vak(?:s|a|i|u)(?!\p{L})(?=\s*(?:\(|$))|\p{L}*deckel(?!\p{L})|abdeckung\p{L}*|selektor\p{L}*|parsleg\p{L}*|schalthebel|\p{L}*gestange|izolacij\p{L}*|smerviel\p{L}*|\p{L}*steuergerat\p{L}*|vadibas\s+blok\p{L}*|control\s+(?:unit|module)|modul\p{L}*`;

/** Durvju, stikla vai pārsega palīgdetaļas: to maiņa nav virsbūves vai stikla remonts. */
const BODY_ANCILLARY = String.raw`${SMALL_PART}|stikla\s+remonta\s+komplekt\p{L}*|tiritaj\p{L}*|slotin\p{L}*|wiper\p{L}*|\p{L}*wischer\p{L}*|\p{L}*wischwasser|washer\p{L}*|mazgataj\p{L}*|(?:mazgasan|tirisan)\p{L}*\s+\p{L}+|antifriz\p{L}*|\p{L}*frostschutz\p{L}*|sprausl\p{L}*|skidrum\p{L}*|fluid\p{L}*|lidzekl\p{L}*|konzentrat|koncentrat\p{L}*|concentrate|cleaner|\p{L}*reiniger\p{L}*|tablet\p{L}*|antifreeze|\p{L}*enteiser|pog(?:a|as|u)(?!\p{L})|button\p{L}*|lim(?:e|es|esan\p{L}*|lent\p{L}*)(?!\p{L})(?:\s+komplekt\p{L}*)?|\p{L}*kleb(?:er|stoff)\p{L}*|\p{L}*(?:korrosions|rost|unterboden)schutz\p{L}*|hohlraum\p{L}*|pretkoroz\p{L}*(?:\s+\p{L}+)?|rust\s*proof\p{L}*|adhesive|hermetik\p{L}*|sledzen\p{L}*|\p{L}*schloss(?!trager)\p{L}*|(?<!\p{L})(?:lock|latch|hinge|handle|strut|speaker|moulding|molding|emblem|badge)\p{L}*|emblem\p{L}*|eng(?:e|es|u)(?!\p{L})|scharnier\p{L}*|charniere\p{L}*|serrure\p{L}*|poignee\p{L}*|петл\p{L}*|замок|замк(?:а|ов|и)(?!\p{L})|ручк\p{L}*|rokturi?\p{L}*|turgriff\p{L}*|\p{L}*griff(?!\p{L})|amortizator\p{L}*|амортизатор\p{L}*|\p{L}*dampfer\p{L}*|filt(?:er|r)\p{L}*|(?:throttle|valve|pump|caliper)\s+body|\p{L}*gasfeder\p{L}*|gas\s+(?:pressure\s+)?springs?|gazes\s+atsper\p{L}*|pacelaj\p{L}*|regulator\p{L}*|\p{L}*heber\p{L}*|motorin\p{L}*|skalrun\p{L}*|lautsprecher|apdar\p{L}*(?:\s+panel\p{L}*)?|(?<!\p{L})trim(?:\s+panel\p{L}*)?(?!\p{L})|\p{L}*verkleidung\p{L}*|upholstery|aizsarg\p{L}*|(?<!\p{L})(?:lis|list)(?:te|tes|e|es|u)(?!\p{L})|\p{L}*leiste\p{L}*|gaism\p{L}*|light\p{L}*|leuchte\p{L}*|spogul\p{L}*|\p{L}*spiegel\p{L}*|mirror\p{L}*|silditaj\p{L}*|heater|\p{L}*antrieb(?!\p{L})|(?:instrument|vadib|control|dash|switch|klimat|solar)\p{L}*[\s-]+(?:\p{L}+\s+)?panel\p{L}*`;

/** Mezgla palīgdetaļas: korpusa vāks, dzesētāja šļūtene u.tml. (EGR dzesētājs pats ir mezgls - tā sarakstā nav). */
const UNIT_ANCILLARY = String.raw`${SMALL_PART}|\p{L}*quertrager|parseg\p{L}*|motorabdeckung|amortizator\p{L}*`;

const re = (s: string, f = "u") => new RegExp(s, f);
const REPAIR_ACTION_RE = re(REPAIR_ACTION);
const PAINT_ACTION_RE = re(PAINT_ACTION);
const FIX_ACTION_RE = re(FIX_ACTION);
const REPLACE_OR_PAINT_RE = re(`${REPLACE_ACTION}|${PAINT_ACTION}`);
const CARE_RE = re(CARE);
const CONJ_SPLIT_RE = re(String.raw`\s(?:${CONJ}|&|\+)\s`);
const GENERIC_BODY_RE = re(GENERIC_BODY);
const PANEL_OR_GLASS_RE = re(`${GLASS_PART}|${PANEL_PART}`);
const GLASS_PART_RE = re(GLASS_PART);
const PANEL_PART_RE = re(PANEL_PART);
const BODY_PART_RE = re(`${GLASS_PART}|${PANEL_PART}|${GENERIC_BODY}`);

const BODY_ANCILLARY_RE = re(BODY_ANCILLARY, "gu");
const UNIT_ANCILLARY_RE = re(UNIT_ANCILLARY, "gu");
const CONJ_WORD_RE = re(`^(?:${CONJ})$`);
const WORD_BEFORE_RE = /(\p{L}+)[\s-]+$/u;
const PREPOSITIONS_AFTER_RE = /^(?:\s+(?:fur|for|of|zu|am|an|der|des|de|du|la|le|del|della|van|till|til|для)(?!\p{L}))+/u;
const WORD_AFTER_RE = /^\s+(\p{L}+)/u;

/**
 * Izņem palīgdetaļu kopā ar mezgla nosaukumu, kam tā pieder: līdz `before` vārdiem pirms tās
 * («water pump gasket», «ūdens sūkņa blīve») un vienu aiz tās («Dichtung Getriebe», «joint de culasse»).
 * Saiklis vai darbības vārds robežu aptur: «Vējstikla un blīves nomaiņa» paliek vējstikla nomaiņa.
 */
function stripAncillaryPhrases(text: string, words: RegExp, before: number): string {
  let out = "";
  let pos = 0;
  for (const m of text.matchAll(words)) {
    if (m.index < pos || !m[0]) continue;
    let start = m.index;
    for (let k = 0; k < before; k++) {
      const prev = WORD_BEFORE_RE.exec(text.slice(pos, start));
      if (!prev || CONJ_WORD_RE.test(prev[1]!) || REPAIR_ACTION_RE.test(prev[1]!)) break;
      start = pos + prev.index;
    }
    let end = m.index + m[0].length;
    end += PREPOSITIONS_AFTER_RE.exec(text.slice(end))?.[0].length ?? 0;
    const next = WORD_AFTER_RE.exec(text.slice(end));
    if (next && !CONJ_WORD_RE.test(next[1]!) && !REPAIR_ACTION_RE.test(next[1]!) && !CARE_RE.test(next[1]!)) end += next[0].length;
    out += `${text.slice(pos, start)} `;
    pos = end;
  }
  return (out + text.slice(pos)).replace(/\s+/gu, " ").trim();
}

const BUMPER_COVER_RE = re(
  String.raw`(?:${BUMPER})\s+(?:\p{L}+\s+)?(?:apdar\p{L}*|uzlik\p{L}*|apsuvum\p{L}*|parseg\p{L}*|trim(?:\s+panel)?|cover|verkleidung)(?!\p{L})|(?:trim\s+panel|trim|cover|verkleidung)[\s,]+(?:front\s+|rear\s+)?(?:${BUMPER})`,
  "gu",
);

/**
 * Bampera «apdare» / «trim panel, bumper» ir pats bampera pārsegs, ne sīka apdares detaļa.
 * Detaļas rindā pirms palīgdetaļas var būt garāks nosaukums («dzinēja pārsega aktīvais gāzes amortizators»).
 */
export function stripBodyAncillaries(piece: string, partLine = false): string {
  return stripAncillaryPhrases(piece.replace(BUMPER_COVER_RE, " bumper "), BODY_ANCILLARY_RE, partLine ? 4 : 2);
}
export function stripUnitAncillaries(piece: string): string {
  return stripAncillaryPhrases(piece, UNIT_ANCILLARY_RE, 2);
}

/* ---------- Teikums -> daļas -> trāpījums ---------- */

const PART_NUMBER = String.raw`\(\s*\d{6,12}\s*\)`;
const PART_NUMBER_RE = re(PART_NUMBER);
export function hasDealerPartNumber(folded: string): boolean {
  return PART_NUMBER_RE.test(folded);
}

/** «Vējstikls, lietus/gaismas sensors (513…)» ir viena detaļa; «(BMW/114…)» ir detaļas numurs. */
function joinPartLineSlashes(folded: string): string {
  return folded
    .replace(/\(\s*[a-z]{2,4}\/(?=\d{6,12}\s*\))/gu, "(")
    .replace(re(String.raw`[^.;\n|()]*${PART_NUMBER}`, "gu"), (m) => m.replace(/\s*\/\s*/gu, ", "));
}

const ACTION_START_RE = re(String.raw`^(?:${REPAIR_ACTION})(?!\p{L})`);
const ACTION_HEADER_RE = re(String.raw`^[^,:]*(?:${REPAIR_ACTION})[^,:]*:`);

/** «Versicherungsschaden: Windschutzscheibe ersetzt» - notikums un darbs ir viens teikums. */
const EVENT_HEADER_RE =
  /unfall|versicherung|kasko|insurance|accident|collision|kollision|avarij|negadijum|sadursm|apdrosinas|страхов|дтп/u;

/** Teikumi: kols dala galveni no darba, izņemot «Zobsiksna: nomainīta» un «Nomainīts: zobsiksna, sūknis». */
export function dealerWorkSentences(folded: string): string[] {
  const out: string[] = [];
  for (const s of joinPartLineSlashes(folded.replace(/\bacc\./gu, "acc")).split(/[\n;/|]+|(?<=[\p{L}\d)])\.\s+/u)) {
    if (!s.includes(":") || ACTION_HEADER_RE.test(s)) {
      out.push(s.trim());
      continue;
    }
    let rest = "";
    for (const part of s.split(/:\s+/u)) {
      if (rest && (ACTION_START_RE.test(part) || EVENT_HEADER_RE.test(rest))) rest += ` ${part}`;
      else {
        if (rest.trim()) out.push(rest.trim());
        rest = part;
      }
    }
    if (rest.trim()) out.push(rest.trim());
  }
  return out;
}

/** Darbības vārds pēc uzskaitījuma attiecas uz visām nosauktajām detaļām («Zahnriemen, Wasserpumpe ersetzt»). */
const LIST_VERB_RE =
  /(?<!\p{L})(?:ersetzt|ersetzen|erneuert|erneuern|(?:aus)?getauscht|(?:aus)?tauschen|gewechselt|wechseln|repariert|reparieren|instandgesetzt|lackiert|replaced|renewed|changed|exchanged|repaired|painted|nomainit\p{L}*|salabot\p{L}*|remontet\p{L}*|krasot\p{L}*|vervangen|hersteld|(?:ud)?skiftet|(?:ut)?byt(?:t|ta|ts)|remplaces?|sostituit\p{L}*|sustituid\p{L}*|замен[ея]н\p{L}*|wymienion\p{L}*)[\s.)]*$/u;
/** Latviešu uzskaitījums ģenitīvā: «Zobsiksnas, ūdens sūkņa maiņa». */
const LV_LIST_NOUN_RE = /(?<!\p{L})(?:no)?maina[\s.)]*$|(?<!\p{L})(?:remonts|krasosana)[\s.)]*$/u;
const LV_GENITIVE_END_RE =
  /(?:as|es|ju|bu|(?:sukn|sajug|dzinej|kompresor|filtr|spararat|kardan|diferencial|stikl|bamper|sparn|parseg|varst|dzesetaj|interkuler|radiator)a)$/u;

type PieceRule = {
  hasPart: (piece: string) => boolean;
  strip: (raw: string) => string;
  /** Papildu nosacījums trāpījuma daļai (piem. «Getriebe Öl gewechselt» nav kārbas maiņa). */
  accept?: (piece: string) => boolean;
  /** Daļa, ko neņem vērā (programmatūra, maiņas auto). */
  skip?: (raw: string) => boolean;
  action?: RegExp;
};

/** Vai teikumā ir detaļa UN remonta darbība vienā darba daļā (vai uzskaitījumā ar kopīgu darbību). */
export function sentenceNamesRepairOf(sentence: string, rule: PieceRule): boolean {
  const action = rule.action ?? REPAIR_ACTION_RE;
  const header = sentence.includes(":") ? (ACTION_HEADER_RE.exec(sentence)?.[0] ?? "") : "";
  const listed = Boolean(header) && action.test(header) && !NOT_DONE_RE.test(header);
  const accept = rule.accept ?? (() => true);
  let pending: "" | "bare" | "genitive" = "";
  let previousHadPart = false;
  for (const segment of sentence.split(/[,;/|]+|\.\s+/u)) {
    const split = CARE_RE.test(segment) || NOT_DONE_RE.test(segment) || Boolean(rule.skip?.(segment));
    for (const raw of split ? segment.split(CONJ_SPLIT_RE) : [segment]) {
      if (NOT_DONE_RE.test(raw) || rule.skip?.(raw)) {
        pending = "";
        previousHadPart = false;
        continue;
      }
      const piece = rule.strip(raw);
      const has = rule.hasPart(piece);
      const cared = CARE_RE.test(piece);
      const acts = action.test(cared ? piece.replace(/lackierung/gu, " ") : piece);
      if (has && (acts || (listed && !cared)) && accept(piece)) return true;
      if (!has && acts) {
        // «Bampera pārbaude un remonts» - darbība attiecas uz iepriekš nosaukto detaļu.
        if (previousHadPart && !/\s/u.test(raw.trim())) return true;
        if (pending && accept(raw) && (LIST_VERB_RE.test(raw) || (pending === "genitive" && LV_LIST_NOUN_RE.test(raw)))) {
          return true;
        }
      }
      if (has && !cared) pending = LV_GENITIVE_END_RE.test(piece) ? "genitive" : "bare";
      else if (acts || cared) pending = "";
      previousHadPart = has;
    }
  }
  return false;
}

export function isDealerWorkNotDone(folded: string): boolean {
  return NOT_DONE_RE.test(folded);
}
export function hasDealerRepairAction(folded: string): boolean {
  return REPAIR_ACTION_RE.test(folded);
}
export { FIX_ACTION as DEALER_FIX_ACTION, REPLACE_ACTION as DEALER_REPLACE_ACTION, PART_NUMBER_RE };

/* ---------- Virsbūve un stikls ---------- */

/** Diski, suporti, salons: krāsošana nav virsbūves remonts. */
const NON_BODY_PAINT_RE =
  /disk\p{L}*|felge\p{L}*|(?<!\p{L})(?:rims?|wheels?)(?!\p{L})|(?<!\p{L})(?:ziemas\s+)?riten(?:is|a|u|i)(?!\p{L})|jante\p{L}*|velg\p{L}*|falg\p{L}*|suport\p{L}*|brems\p{L}*|brems?attel|caliper\p{L}*|salon\p{L}*|interior/u;
/** Krāsas kopšana, aizsardzība, korekcijas zīmulis, krāsas kods - nav krāsošana. */
const PAINT_NOT_WORK_RE =
  /lackpflege|lackschutz|lackversiegel\p{L}*|lackstift|paint\s+(?:protection|sealant|care|inspection|check|code|stick|pen)|touch[-\s]?up|krasas\s+(?:kod\p{L}*|biezum\p{L}*|aizsardzib\p{L}*|zimul\p{L}*|korekcij\p{L}*)|paintwork\s+(?:check|inspection)/u;
/** Krāsošanas / gruntēšanas pozīcijas: virsbūves darbs arī bez darbības vārda (grunts pildviela, gruntēts panelis). */
const PAINT_WORK_RE =
  /(?<!\p{L})lackier\p{L}*|\p{L}{4,}lackier\p{L}*|grundier\p{L}*|\bprimer\b|\bprimed\b|\bprimend\b|\bpaint(?:ed|ing|work)?\b|\brespray\p{L}*|grunt(?:s|ets|eta|eti|esan\p{L}*|et)\b|grunts[-\s]?pildviel\p{L}*|krasosan\p{L}*|parkraso\p{L}*|kraso(?:ts|ta|ti|t)\b|spuitwerk|gespoten|lakering|lakeret|omlackering|lackering|lakierowan\p{L}*|покраск\p{L}*|окраск\p{L}*/u;
const GLASS_PRIMER_RE = /(?:glas|scheiben|windscreen|windshield|stikl\p{L}*)[\s-]*(?:primer|grunt\p{L}*)|(?:primer|grunts?)\s+(?:stikl|glas|windscreen)\p{L}*/u;

/** Krāsošana vai gruntēta detaļa virsbūvei (ne diskiem, salonam, krāsas kopšanai vai pārbaudei). */
export function isBodyPaintPiece(folded: string): boolean {
  if (!PAINT_WORK_RE.test(folded) || PAINT_NOT_WORK_RE.test(folded) || NOT_DONE_RE.test(folded)) return false;
  if (GLASS_PRIMER_RE.test(folded)) return false;
  if (NON_BODY_PAINT_RE.test(folded) && !BODY_PART_RE.test(stripBodyAncillaries(folded))) return false;
  if (CARE_RE.test(folded) && !hasDealerRepairAction(folded.replace(/lackierung|krasosan\p{L}*/gu, " "))) return false;
  // Gruntēts sīks vāciņš (vilkšanas cilpas vāciņš) vien nav virsbūves remonts.
  const small = !PAINT_ACTION_RE.test(folded) && stripBodyAncillaries(folded) !== folded;
  return !small || BODY_PART_RE.test(stripBodyAncillaries(folded));
}

/** BMW / MINI 41. grupa ir virsbūves metāls (grīda, aizmugures panelis, spārns), ja tā nav eņģe vai stiprinājums. */
const BMW_BODY_SHELL_NO_RE = /\(\s*41\d{9}\s*\)/u;
const SHELL_SMALL_PART_RE = re(
  String.raw`${SMALL_PART}|eng(?:e|es|u)(?!\p{L})|hinge\p{L}*|scharnier\p{L}*|emblem\p{L}*|sledzen\p{L}*|(?<!\p{L})lock\p{L}*|\p{L}*gasfeder\p{L}*|gas\s+springs?|amortizator\p{L}*|adapter\p{L}*|holder|isofix`,
);
/** Dzinēja dekoratīvais / apakšējais vāks (Motorabdeckung) nav virsbūves panelis. */
const ENGINE_COVER_NOT_BODY_RE =
  /motorabdeckung|motorraumabdeckung|unterfahrschutz|engine\s+(?:cover|undertray|under\s*tray)|(?:dzineja|motora)\s+(?:dekorativ\p{L}*\s+)?(?:parseg\p{L}*|vak\p{L}*)\s+(?:papildu\s+)?(?:nonems\p{L}*|demontaz\p{L}*)|dekorativ\p{L}*\s+(?:parseg|vak)\p{L}*|apaksej\p{L}*\s+aizsarg\p{L}*/u;

function bodyPartLine(sentence: string): boolean {
  if (!PART_NUMBER_RE.test(sentence)) return false;
  if (BMW_BODY_SHELL_NO_RE.test(sentence) && !SHELL_SMALL_PART_RE.test(sentence)) return true;
  // Rindā «Sensors, vējstikls (…)» galvenais vārds ir pirmais; «Vējstikls ar sensoru (…)» paliek stikls.
  const [head = "", ...tail] = sentence.split(/,\s*/u);
  if (tail.length > 0 && !stripBodyAncillaries(head).replace(/[^\p{L}]/gu, "")) return false;
  return PANEL_OR_GLASS_RE.test(stripBodyAncillaries(sentence, !hasDealerRepairAction(sentence)));
}

/** Virsbūves vai stikla remonts / nomaiņa / krāsošana vienā teikumā. */
export function sentenceNamesBodyRepair(sentence: string, skip?: (raw: string) => boolean): boolean {
  // Ātrais filtrs: bez virsbūves / krāsas vārda dārgākos šablonus nelaiž.
  if (!BODY_PART_RE.test(sentence) && !PAINT_WORK_RE.test(sentence) && !BMW_BODY_SHELL_NO_RE.test(sentence)) return false;
  if (ENGINE_COVER_NOT_BODY_RE.test(sentence)) return false;
  if (bodyPartLine(sentence)) return true;
  if (sentence.split(/[,;/|]+/u).some((p) => !skip?.(p) && isBodyPaintPiece(p))) return true;
  return sentenceNamesRepairOf(sentence, { hasPart: (p) => BODY_PART_RE.test(p), strip: stripBodyAncillaries, skip });
}

/** «Virsbūves remonts», «Karosseriearbeiten» - vispārīgs virsbūves remonts (ne mazgāšana, krāsošana vai detaļas maiņa). */
export function sentenceNamesGeneralBodyRepair(sentence: string, skip?: (raw: string) => boolean): boolean {
  if (!GENERIC_BODY_RE.test(sentence)) return false;
  return sentenceNamesRepairOf(sentence, {
    hasPart: (p) => GENERIC_BODY_RE.test(p),
    strip: stripBodyAncillaries,
    skip,
    action: FIX_ACTION_RE,
  });
}

export function mentionsBodyOrPaint(folded: string): boolean {
  return BODY_PART_RE.test(stripBodyAncillaries(folded)) || PAINT_ACTION_RE.test(folded);
}
/** Teikumā nosaukts tikai stikls, neviens cits virsbūves panelis. */
export function mentionsOnlyGlass(folded: string): boolean {
  const s = stripBodyAncillaries(folded);
  return GLASS_PART_RE.test(s) && !PANEL_PART_RE.test(s) && !GENERIC_BODY_RE.test(s);
}

/** Akmens skaida / čipa pārbaude vai remonts nav stikla nomaiņa. */
const GLASS_CHIP_RE =
  /steinschlag|stone\s+chip|chip\s+(?:repair|check|inspect)|glass\s+chip|stenskott|sterreparatie|stikla\s+(?:skabarg|skaid)|akmens\s+(?:triecien|skemb)|скол/u;
/** Skaidas remonts ir stikla remonts (sasaistei), bet ne Lielais darbs, ja pats stikls nav mainīts vai krāsots panelis. */
export function isGlassChipOnly(sentence: string): boolean {
  if (!GLASS_CHIP_RE.test(sentence)) return false;
  return !sentenceNamesRepairOf(sentence, {
    hasPart: (p) => PANEL_OR_GLASS_RE.test(p),
    strip: stripBodyAncillaries,
    action: REPLACE_OR_PAINT_RE,
  });
}
